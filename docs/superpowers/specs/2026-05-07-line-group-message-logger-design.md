# LINE Group Message Logger — Design Spec

**Date:** 2026-05-07  
**Status:** Approved

---

## Overview

A system that deploys a LINE Official Account bot into a LINE group to collect and store all chat messages for audit logging and later AI analysis. The backend is a monolith Express.js app following Clean Architecture principles, containerized with Docker Compose, exposed via Cloudflare Tunnel. Text is stored in MongoDB; media files on a mounted local volume. A web dashboard allows browsing collected messages. All business logic is covered by TDD with Jest.

---

## Clean Architecture Layers

```
┌──────────────────────────────────────────────┐
│  Presentation Layer                          │
│  Express routes, controllers, middleware     │
├──────────────────────────────────────────────┤
│  Application Layer                           │
│  Use cases (orchestrate domain + infra)      │
├──────────────────────────────────────────────┤
│  Domain Layer                                │
│  Entities, repository interfaces             │
├──────────────────────────────────────────────┤
│  Infrastructure Layer                        │
│  MongoDB, LINE API client, file storage      │
└──────────────────────────────────────────────┘
```

**Dependency Rule:** inner layers know nothing about outer layers. Domain has zero dependencies on Express, Mongoose, or LINE SDK.

---

## Project Structure

```
line-gg/
├── src/
│   ├── domain/
│   │   ├── entities/
│   │   │   └── Message.js               — pure JS class, no framework
│   │   └── repositories/
│   │       └── IMessageRepository.js    — interface contract
│   │
│   ├── application/
│   │   └── usecases/
│   │       ├── SaveMessageUseCase.js    — handles all message types
│   │       └── GetMessagesUseCase.js    — query with filters
│   │
│   ├── infrastructure/
│   │   ├── database/
│   │   │   ├── mongodb/
│   │   │   │   ├── MongoMessageRepository.js  — implements IMessageRepository
│   │   │   │   └── MessageSchema.js           — Mongoose schema
│   │   │   └── connection.js
│   │   ├── line/
│   │   │   └── LineContentDownloader.js       — LINE Content API client
│   │   └── storage/
│   │       └── LocalFileStorage.js
│   │
│   └── presentation/
│       ├── http/
│       │   ├── app.js
│       │   ├── middlewares/
│       │   │   └── lineSignature.js
│       │   └── routes/
│       │       ├── webhook.js
│       │       └── api.js
│       └── public/
│           └── index.html               — Web dashboard (HTML + Vanilla JS)
│
├── tests/
│   ├── unit/
│   │   ├── domain/
│   │   │   └── Message.test.js
│   │   └── application/
│   │       ├── SaveMessageUseCase.test.js
│   │       └── GetMessagesUseCase.test.js
│   ├── integration/
│   │   └── infrastructure/
│   │       └── MongoMessageRepository.test.js
│   └── e2e/
│       ├── webhook.test.js
│       └── api.test.js
│
├── uploads/                             (mounted Docker volume, gitignored)
├── docker-compose.yml
├── docker-compose.test.yml              — test environment with MongoDB in-memory
├── Dockerfile
├── .env
├── .env.example
├── .gitignore
└── package.json
```

---

## Docker & Docker Compose

**Dockerfile:**
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src/ ./src/
COPY public/ ./public/
EXPOSE 3000
CMD ["node", "src/presentation/http/app.js"]
```

**docker-compose.yml (production):**
```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - MONGODB_URI=mongodb://mongo:27017/line-logger
    env_file: .env
    volumes:
      - uploads:/app/uploads
    depends_on:
      mongo:
        condition: service_healthy

  mongo:
    image: mongo:7
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      retries: 5

  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run
    env_file: .env           # TUNNEL_TOKEN=xxx
    depends_on:
      - app

volumes:
  uploads:
  mongo_data:
```

**docker-compose.test.yml:**
```yaml
services:
  mongo-test:
    image: mongo:7
    ports:
      - "27018:27017"
```

---

## Data Model

**Domain Entity — Message.js:**
```js
class Message {
  constructor({ messageId, groupId, groupName, userId, displayName,
                type, text, filePath, metadata, timestamp }) { ... }
  isMedia() { return ['image','video','audio','file'].includes(this.type) }
}
```

**MongoDB Schema (Mongoose):**
```js
{
  messageId: { type: String, unique: true },
  groupId:   String,
  groupName: String,
  userId:    String,
  displayName: String,
  type:      { type: String, enum: ['text','image','file','sticker','location','audio','video'] },
  text:      String,
  filePath:  String,   // null if download failed or not applicable
  metadata:  Object,   // sticker: {packageId, stickerId} | location: {lat, lng, address} | file: {name, size}
  timestamp: Date,
  createdAt: { type: Date, default: Date.now }
}
```

---

## Data Flow

### Incoming webhook (LINE → server)

1. LINE Platform sends `POST /webhook`
2. `lineSignature` middleware validates `X-Line-Signature` → 401 if invalid
3. `webhook.js` iterates `events[]`, skips non-message events
4. **Immediately returns `200 OK`** (LINE requires response within 3 seconds)
5. Asynchronously (non-blocking):
   - `SaveMessageUseCase.execute(event)` is called
   - If media → `LineContentDownloader.download()` → `LocalFileStorage.save()`
   - `MongoMessageRepository.save(message)`; if download failed, `filePath=null`

### Dashboard queries (browser → server)

```
GET /api/messages?groupId=&date=&type=&limit=&offset=
← JSON array of Message documents

GET /api/files/:messageId
← file stream from uploads volume (404 if not found)
```

---

## TDD Strategy

**Framework:** Jest + Supertest

**Test pyramid:**

| Layer | Type | What is tested | Dependencies |
|---|---|---|---|
| Domain entities | Unit | Message class, business rules | None |
| Use cases | Unit | SaveMessageUseCase, GetMessagesUseCase | Mock IMessageRepository, mock downloader |
| Repositories | Integration | MongoMessageRepository | Real MongoDB (docker-compose.test.yml) |
| Routes | E2E | POST /webhook, GET /api/* | Supertest, mock LINE signature |

**TDD cycle per use case:**
1. Write failing test for the use case
2. Implement minimal code to pass
3. Refactor

**Example unit test (SaveMessageUseCase):**
```js
it('saves text message to repository', async () => {
  const repo = { save: jest.fn() }
  const usecase = new SaveMessageUseCase(repo, mockDownloader)
  await usecase.execute(textEvent)
  expect(repo.save).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'text', text: 'hello' })
  )
})

it('sets filePath=null when media download fails', async () => {
  mockDownloader.download.mockRejectedValue(new Error('network'))
  await usecase.execute(imageEvent)
  expect(repo.save).toHaveBeenCalledWith(
    expect.objectContaining({ filePath: null })
  )
})
```

**npm scripts:**
```json
{
  "test": "jest",
  "test:unit": "jest tests/unit",
  "test:integration": "docker compose -f docker-compose.test.yml up -d && jest tests/integration",
  "test:e2e": "jest tests/e2e",
  "test:watch": "jest --watch"
}
```

---

## Web Dashboard

Single-page interface (HTML + Vanilla JS, no framework).

**Features:**
- Filter by: group (dropdown), date (date picker), message type
- Display: sender display name, timestamp, message content
- Image/video → preview modal on click
- Paginated load ("Load more" button)
- Export filtered results as JSON (for AI analysis pipeline)

```
┌─────────────────────────────────────────────────┐
│  LINE Group Logger                    🟢 Live   │
├──────────────┬──────────────┬───────────────────┤
│ Group [▼]    │ Date [picker]│ Type [All ▼]      │
├─────────────────────────────────────────────────┤
│ 14:32  @Alice    text                           │
│        "ไปกินข้าวกันไหม"                        │
├─────────────────────────────────────────────────┤
│ 14:33  @Bob      image       [👁 preview]       │
├─────────────────────────────────────────────────┤
│ 14:35  @Alice    location                       │
│        📍 13.7563, 100.5018                     │
└─────────────────────────────────────────────────┘
          [Load more]          [Export JSON]
```

---

## Error Handling

| Scenario | Behavior |
|---|---|
| Invalid LINE signature | Return 401, do not process |
| MongoDB save fails | Log error, still return 200 (prevents LINE retry storm) |
| File download fails | Log error, save message with `filePath=null` |
| API query fails | Return 500 + JSON error |
| File not found on disk | Return 404 |

---

## Environment Variables

```env
LINE_CHANNEL_SECRET=xxx
LINE_CHANNEL_ACCESS_TOKEN=xxx
MONGODB_URI=mongodb://mongo:27017/line-logger
UPLOAD_DIR=/app/uploads
PORT=3000
TUNNEL_TOKEN=xxx       # Cloudflare Tunnel token
```

---

## Infrastructure

- **Docker Compose** manages app, MongoDB, and Cloudflare Tunnel as a single stack
- **Cloudflare Tunnel** (`cloudflared`) exposes `app:3000` as HTTPS — no port forwarding needed
- **Uploads volume** persists media files across container restarts
- **mongo_data volume** persists MongoDB data across container restarts

---

## Out of Scope

- Dashboard authentication (assumed internal use)
- Real-time push to dashboard (polling or manual refresh sufficient)
- AI summarization pipeline (dashboard exports JSON for this purpose)
- Horizontal scaling (single-node Docker Compose is sufficient)
