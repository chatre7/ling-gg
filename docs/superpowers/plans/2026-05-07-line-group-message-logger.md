# LINE Group Message Logger — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a LINE bot that captures all message types from LINE groups into MongoDB + local storage, with a Clean Architecture Express.js backend, Docker Compose deployment, full TDD coverage, and a web dashboard.

**Architecture:** Clean Architecture — Domain → Application → Infrastructure → Presentation. Each outer layer depends only on inner layers. Use cases are pure JS; infrastructure adapters implement domain interfaces. Dependency injection via factory functions for full testability.

**Tech Stack:** Node.js 20, Express.js 4, Mongoose 8, @line/bot-sdk 8, Jest 29, Supertest 7, Docker Compose

---

## File Map

```
line-gg/
├── src/
│   ├── domain/
│   │   ├── entities/Message.js
│   │   └── repositories/IMessageRepository.js
│   ├── application/
│   │   └── usecases/
│   │       ├── SaveMessageUseCase.js
│   │       └── GetMessagesUseCase.js
│   ├── infrastructure/
│   │   ├── database/
│   │   │   ├── mongodb/
│   │   │   │   ├── MessageSchema.js
│   │   │   │   └── MongoMessageRepository.js
│   │   │   └── connection.js
│   │   ├── line/
│   │   │   └── LineApiClient.js
│   │   └── storage/
│   │       └── LocalFileStorage.js
│   └── presentation/
│       ├── http/
│       │   ├── app.js
│       │   ├── middlewares/lineSignature.js
│       │   └── routes/
│       │       ├── webhook.js
│       │       └── api.js
│       └── public/
│           └── index.html
├── tests/
│   ├── unit/
│   │   ├── domain/Message.test.js
│   │   ├── application/
│   │   │   ├── SaveMessageUseCase.test.js
│   │   │   └── GetMessagesUseCase.test.js
│   │   └── infrastructure/LocalFileStorage.test.js
│   ├── integration/
│   │   └── MongoMessageRepository.test.js
│   └── e2e/
│       ├── webhook.test.js
│       └── api.test.js
├── index.js
├── jest.config.js
├── Dockerfile
├── docker-compose.yml
├── docker-compose.test.yml
├── .env.example
└── .gitignore
```

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `jest.config.js`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "line-gg",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": {
    "start": "node index.js",
    "dev": "node --watch index.js",
    "test": "jest tests/unit tests/e2e --forceExit",
    "test:unit": "jest tests/unit --forceExit",
    "test:integration": "jest tests/integration --forceExit",
    "test:e2e": "jest tests/e2e --forceExit",
    "test:all": "jest --forceExit"
  },
  "dependencies": {
    "@line/bot-sdk": "^8.8.0",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "mongoose": "^8.4.1"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "supertest": "^7.0.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, no errors

- [ ] **Step 3: Create jest.config.js**

```js
module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/tests/unit/**/*.test.js',
    '<rootDir>/tests/e2e/**/*.test.js',
  ],
};
```

- [ ] **Step 4: Create .env.example**

```env
LINE_CHANNEL_SECRET=your_channel_secret
LINE_CHANNEL_ACCESS_TOKEN=your_channel_access_token
MONGODB_URI=mongodb://mongo:27017/line-logger
MONGODB_TEST_URI=mongodb://localhost:27018/line-logger-test
UPLOAD_DIR=./uploads
PORT=3000
TUNNEL_TOKEN=your_cloudflare_tunnel_token
```

- [ ] **Step 5: Create .gitignore**

```
node_modules/
.env
uploads/
```

- [ ] **Step 6: Create all source directories**

Run (PowerShell):
```powershell
New-Item -ItemType Directory -Force -Path `
  src/domain/entities, src/domain/repositories, `
  src/application/usecases, `
  src/infrastructure/database/mongodb, src/infrastructure/line, src/infrastructure/storage, `
  src/presentation/http/middlewares, src/presentation/http/routes, src/presentation/public, `
  tests/unit/domain, tests/unit/application, tests/unit/infrastructure, `
  tests/integration, tests/e2e
```

- [ ] **Step 7: Commit**

```bash
git init
git add package.json package-lock.json jest.config.js .env.example .gitignore
git commit -m "chore: project scaffold with dependencies and jest config"
```

---

### Task 2: Domain — Message Entity (TDD)

**Files:**
- Create: `tests/unit/domain/Message.test.js`
- Create: `src/domain/entities/Message.js`

- [ ] **Step 1: Write the failing tests**

`tests/unit/domain/Message.test.js`:
```js
const Message = require('../../../src/domain/entities/Message');

const base = {
  messageId: 'msg1',
  groupId: 'group1',
  groupName: 'Test Group',
  userId: 'user1',
  displayName: 'Alice',
  type: 'text',
  text: 'hello',
  timestamp: new Date('2024-01-01T10:00:00Z'),
};

describe('Message', () => {
  test('constructs with all fields', () => {
    const msg = new Message(base);
    expect(msg.messageId).toBe('msg1');
    expect(msg.type).toBe('text');
    expect(msg.text).toBe('hello');
    expect(msg.filePath).toBeNull();
    expect(msg.metadata).toEqual({});
    expect(msg.createdAt).toBeInstanceOf(Date);
  });

  test('converts numeric timestamp to Date', () => {
    const msg = new Message({ ...base, timestamp: 1704067200000 });
    expect(msg.timestamp).toBeInstanceOf(Date);
    expect(msg.timestamp.getFullYear()).toBe(2024);
  });

  test('falls back groupName to groupId when omitted', () => {
    const msg = new Message({ ...base, groupName: undefined });
    expect(msg.groupName).toBe('group1');
  });

  test('falls back displayName to userId when omitted', () => {
    const msg = new Message({ ...base, displayName: undefined });
    expect(msg.displayName).toBe('user1');
  });

  test('isMedia() returns true for image, video, audio, file', () => {
    for (const type of ['image', 'video', 'audio', 'file']) {
      expect(new Message({ ...base, type }).isMedia()).toBe(true);
    }
  });

  test('isMedia() returns false for text, sticker, location', () => {
    for (const type of ['text', 'sticker', 'location']) {
      expect(new Message({ ...base, type }).isMedia()).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/unit/domain/Message.test.js`
Expected: FAIL — `Cannot find module '../../../src/domain/entities/Message'`

- [ ] **Step 3: Implement Message entity**

`src/domain/entities/Message.js`:
```js
class Message {
  constructor({ messageId, groupId, groupName, userId, displayName,
                type, text, filePath, metadata, timestamp }) {
    this.messageId = messageId;
    this.groupId = groupId;
    this.groupName = groupName ?? groupId;
    this.userId = userId;
    this.displayName = displayName ?? userId;
    this.type = type;
    this.text = text ?? null;
    this.filePath = filePath ?? null;
    this.metadata = metadata ?? {};
    this.timestamp = timestamp instanceof Date ? timestamp : new Date(timestamp);
    this.createdAt = new Date();
  }

  isMedia() {
    return ['image', 'video', 'audio', 'file'].includes(this.type);
  }
}

module.exports = Message;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/unit/domain/Message.test.js`
Expected: PASS — 6 tests

- [ ] **Step 5: Commit**

```bash
git add src/domain/entities/Message.js tests/unit/domain/Message.test.js
git commit -m "feat: Message domain entity with isMedia()"
```

---

### Task 3: Domain — IMessageRepository Interface

**Files:**
- Create: `src/domain/repositories/IMessageRepository.js`

- [ ] **Step 1: Create the interface**

`src/domain/repositories/IMessageRepository.js`:
```js
class IMessageRepository {
  async save(message) { throw new Error('Not implemented: save') }
  async findByGroup(groupId, filters) { throw new Error('Not implemented: findByGroup') }
  async findById(messageId) { throw new Error('Not implemented: findById') }
  async findGroups() { throw new Error('Not implemented: findGroups') }
}

module.exports = IMessageRepository;
```

- [ ] **Step 2: Commit**

```bash
git add src/domain/repositories/IMessageRepository.js
git commit -m "feat: IMessageRepository interface"
```

---

### Task 4: Application — SaveMessageUseCase (TDD)

**Files:**
- Create: `tests/unit/application/SaveMessageUseCase.test.js`
- Create: `src/application/usecases/SaveMessageUseCase.js`

- [ ] **Step 1: Write the failing tests**

`tests/unit/application/SaveMessageUseCase.test.js`:
```js
const SaveMessageUseCase = require('../../../src/application/usecases/SaveMessageUseCase');
const Message = require('../../../src/domain/entities/Message');

describe('SaveMessageUseCase', () => {
  let repo, lineApiClient, fileStorage, usecase;

  beforeEach(() => {
    repo = { save: jest.fn() };
    lineApiClient = {
      getGroupMemberProfile: jest.fn().mockResolvedValue({ displayName: 'Alice' }),
      getGroupSummary: jest.fn().mockResolvedValue({ groupName: 'Test Group' }),
      downloadMessageContent: jest.fn().mockResolvedValue(Buffer.from('data')),
    };
    fileStorage = {
      save: jest.fn().mockResolvedValue('/uploads/group1/2024-01-01/msg1.jpg'),
    };
    usecase = new SaveMessageUseCase(repo, lineApiClient, fileStorage);
  });

  const makeEvent = (msgOverrides = {}) => ({
    type: 'message',
    timestamp: 1704067200000,
    source: { type: 'group', groupId: 'group1', userId: 'user1' },
    message: { id: 'msg1', type: 'text', text: 'hello', ...msgOverrides },
  });

  test('saves text message to repository', async () => {
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'text', text: 'hello', filePath: null })
    );
  });

  test('uses displayName and groupName from LINE API', async () => {
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Alice', groupName: 'Test Group' })
    );
  });

  test('falls back to userId when profile fetch fails', async () => {
    lineApiClient.getGroupMemberProfile.mockRejectedValue(new Error('API error'));
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'user1' })
    );
  });

  test('falls back to groupId when group fetch fails', async () => {
    lineApiClient.getGroupSummary.mockRejectedValue(new Error('API error'));
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ groupName: 'group1' })
    );
  });

  test('downloads media and stores filePath', async () => {
    await usecase.execute(makeEvent({ id: 'msg1', type: 'image' }));
    expect(lineApiClient.downloadMessageContent).toHaveBeenCalledWith('msg1');
    expect(fileStorage.save).toHaveBeenCalledWith(
      expect.any(Buffer), 'group1', 'msg1', 'image'
    );
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ filePath: '/uploads/group1/2024-01-01/msg1.jpg' })
    );
  });

  test('sets filePath=null when media download fails', async () => {
    lineApiClient.downloadMessageContent.mockRejectedValue(new Error('network'));
    await usecase.execute(makeEvent({ id: 'msg1', type: 'image' }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ filePath: null })
    );
  });

  test('saves sticker metadata', async () => {
    await usecase.execute(makeEvent({ type: 'sticker', packageId: 'pkg1', stickerId: 'stk1' }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { packageId: 'pkg1', stickerId: 'stk1' } })
    );
  });

  test('saves location metadata', async () => {
    await usecase.execute(makeEvent({
      type: 'location',
      title: 'Home', address: '123 St',
      latitude: 13.75, longitude: 100.5,
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: { title: 'Home', address: '123 St', latitude: 13.75, longitude: 100.5 },
      })
    );
  });

  test('saves file metadata', async () => {
    await usecase.execute(makeEvent({
      type: 'file', fileName: 'report.pdf', fileSize: 1024,
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { fileName: 'report.pdf', fileSize: 1024 } })
    );
  });

  test('returns a Message instance', async () => {
    const result = await usecase.execute(makeEvent());
    expect(result).toBeInstanceOf(Message);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/unit/application/SaveMessageUseCase.test.js`
Expected: FAIL — `Cannot find module`

- [ ] **Step 3: Implement SaveMessageUseCase**

`src/application/usecases/SaveMessageUseCase.js`:
```js
const Message = require('../../domain/entities/Message');

class SaveMessageUseCase {
  constructor(messageRepository, lineApiClient, fileStorage) {
    this.messageRepository = messageRepository;
    this.lineApiClient = lineApiClient;
    this.fileStorage = fileStorage;
  }

  async execute(lineEvent) {
    const { message, source, timestamp } = lineEvent;
    const { groupId, userId } = source;

    const [profileResult, groupResult] = await Promise.allSettled([
      this.lineApiClient.getGroupMemberProfile(groupId, userId),
      this.lineApiClient.getGroupSummary(groupId),
    ]);

    const displayName = profileResult.status === 'fulfilled'
      ? profileResult.value.displayName : userId;
    const groupName = groupResult.status === 'fulfilled'
      ? groupResult.value.groupName : groupId;

    let text = null;
    let filePath = null;
    let metadata = {};

    if (message.type === 'text') {
      text = message.text;
    } else if (['image', 'video', 'audio', 'file'].includes(message.type)) {
      try {
        const buffer = await this.lineApiClient.downloadMessageContent(message.id);
        filePath = await this.fileStorage.save(buffer, groupId, message.id, message.type);
      } catch (_) { /* filePath stays null */ }
      if (message.type === 'file') {
        metadata = { fileName: message.fileName, fileSize: message.fileSize };
      }
    } else if (message.type === 'sticker') {
      metadata = { packageId: message.packageId, stickerId: message.stickerId };
    } else if (message.type === 'location') {
      metadata = {
        title: message.title,
        address: message.address,
        latitude: message.latitude,
        longitude: message.longitude,
      };
    }

    const msg = new Message({
      messageId: message.id,
      groupId,
      groupName,
      userId,
      displayName,
      type: message.type,
      text,
      filePath,
      metadata,
      timestamp: new Date(timestamp),
    });

    await this.messageRepository.save(msg);
    return msg;
  }
}

module.exports = SaveMessageUseCase;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/unit/application/SaveMessageUseCase.test.js`
Expected: PASS — 10 tests

- [ ] **Step 5: Commit**

```bash
git add src/application/usecases/SaveMessageUseCase.js tests/unit/application/SaveMessageUseCase.test.js
git commit -m "feat: SaveMessageUseCase handles all LINE message types"
```

---

### Task 5: Application — GetMessagesUseCase (TDD)

**Files:**
- Create: `tests/unit/application/GetMessagesUseCase.test.js`
- Create: `src/application/usecases/GetMessagesUseCase.js`

- [ ] **Step 1: Write the failing tests**

`tests/unit/application/GetMessagesUseCase.test.js`:
```js
const GetMessagesUseCase = require('../../../src/application/usecases/GetMessagesUseCase');

describe('GetMessagesUseCase', () => {
  let repo, usecase;

  beforeEach(() => {
    repo = {
      findByGroup: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findGroups: jest.fn().mockResolvedValue([]),
    };
    usecase = new GetMessagesUseCase(repo);
  });

  test('passes groupId and filters to repository', async () => {
    await usecase.execute({ groupId: 'g1', date: '2024-01-01', type: 'text', limit: 10, offset: 5 });
    expect(repo.findByGroup).toHaveBeenCalledWith('g1', {
      date: '2024-01-01', type: 'text', limit: 10, offset: 5,
    });
  });

  test('defaults limit=50 and offset=0 when omitted', async () => {
    await usecase.execute({ groupId: 'g1' });
    expect(repo.findByGroup).toHaveBeenCalledWith('g1', {
      date: undefined, type: undefined, limit: 50, offset: 0,
    });
  });

  test('findById delegates to repository', async () => {
    repo.findById.mockResolvedValue({ messageId: 'msg1' });
    const result = await usecase.findById('msg1');
    expect(repo.findById).toHaveBeenCalledWith('msg1');
    expect(result).toEqual({ messageId: 'msg1' });
  });

  test('getGroups delegates to repository', async () => {
    repo.findGroups.mockResolvedValue([{ groupId: 'g1', groupName: 'Team' }]);
    const result = await usecase.getGroups();
    expect(result).toEqual([{ groupId: 'g1', groupName: 'Team' }]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/unit/application/GetMessagesUseCase.test.js`
Expected: FAIL — `Cannot find module`

- [ ] **Step 3: Implement GetMessagesUseCase**

`src/application/usecases/GetMessagesUseCase.js`:
```js
class GetMessagesUseCase {
  constructor(messageRepository) {
    this.messageRepository = messageRepository;
  }

  async execute({ groupId, date, type, limit = 50, offset = 0 } = {}) {
    return this.messageRepository.findByGroup(groupId, { date, type, limit, offset });
  }

  async findById(messageId) {
    return this.messageRepository.findById(messageId);
  }

  async getGroups() {
    return this.messageRepository.findGroups();
  }
}

module.exports = GetMessagesUseCase;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/unit/application/GetMessagesUseCase.test.js`
Expected: PASS — 4 tests

- [ ] **Step 5: Commit**

```bash
git add src/application/usecases/GetMessagesUseCase.js tests/unit/application/GetMessagesUseCase.test.js
git commit -m "feat: GetMessagesUseCase with filter/pagination support"
```

---

### Task 6: Infrastructure — MongoDB Schema & Connection

**Files:**
- Create: `src/infrastructure/database/mongodb/MessageSchema.js`
- Create: `src/infrastructure/database/connection.js`

- [ ] **Step 1: Create MessageSchema.js**

`src/infrastructure/database/mongodb/MessageSchema.js`:
```js
const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  messageId:   { type: String, unique: true, required: true },
  groupId:     { type: String, required: true, index: true },
  groupName:   String,
  userId:      { type: String, required: true },
  displayName: String,
  type: {
    type: String,
    enum: ['text', 'image', 'file', 'sticker', 'location', 'audio', 'video'],
    required: true,
  },
  text:      String,
  filePath:  String,
  metadata:  { type: Object, default: {} },
  timestamp: { type: Date, required: true, index: true },
  createdAt: { type: Date, default: Date.now },
});

MessageSchema.index({ groupId: 1, timestamp: -1 });

module.exports = mongoose.model('Message', MessageSchema);
```

- [ ] **Step 2: Create connection.js**

`src/infrastructure/database/connection.js`:
```js
const mongoose = require('mongoose');

async function connectDB(uri) {
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}

module.exports = connectDB;
```

- [ ] **Step 3: Commit**

```bash
git add src/infrastructure/database/
git commit -m "feat: MongoDB schema and connection"
```

---

### Task 7: Infrastructure — MongoMessageRepository (TDD Integration)

**Files:**
- Create: `tests/integration/MongoMessageRepository.test.js`
- Create: `src/infrastructure/database/mongodb/MongoMessageRepository.js`

> Integration tests require MongoDB on port 27018. Start it first:
> `docker compose -f docker-compose.test.yml up -d`
> (docker-compose.test.yml is created in Task 15)

- [ ] **Step 1: Write the failing integration tests**

`tests/integration/MongoMessageRepository.test.js`:
```js
const mongoose = require('mongoose');
const MongoMessageRepository = require('../../src/infrastructure/database/mongodb/MongoMessageRepository');
const Message = require('../../src/domain/entities/Message');

const TEST_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/line-logger-test';

const build = (overrides = {}) => new Message({
  messageId: 'msg1',
  groupId: 'group1',
  groupName: 'Test Group',
  userId: 'user1',
  displayName: 'Alice',
  type: 'text',
  text: 'hello',
  timestamp: new Date('2024-01-01T10:00:00Z'),
  ...overrides,
});

describe('MongoMessageRepository', () => {
  let repo;

  beforeAll(async () => {
    await mongoose.connect(TEST_URI);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await mongoose.connection.collection('messages').deleteMany({});
    repo = new MongoMessageRepository();
  });

  test('save() stores and findById() retrieves message', async () => {
    await repo.save(build());
    const found = await repo.findById('msg1');
    expect(found.messageId).toBe('msg1');
    expect(found.text).toBe('hello');
    expect(found).toBeInstanceOf(Message);
  });

  test('save() is idempotent — duplicate messageId does not throw', async () => {
    await repo.save(build());
    await expect(repo.save(build())).resolves.not.toThrow();
  });

  test('findById() returns null for unknown messageId', async () => {
    expect(await repo.findById('unknown')).toBeNull();
  });

  test('findByGroup() filters by groupId', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1' }));
    await repo.save(build({ messageId: 'm2', groupId: 'g2' }));
    const results = await repo.findByGroup('g1', { limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].groupId).toBe('g1');
  });

  test('findByGroup() filters by type', async () => {
    await repo.save(build({ messageId: 'm1', type: 'text' }));
    await repo.save(build({ messageId: 'm2', type: 'image' }));
    const results = await repo.findByGroup('group1', { type: 'text', limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].type).toBe('text');
  });

  test('findByGroup() filters by date', async () => {
    await repo.save(build({ messageId: 'm1', timestamp: new Date('2024-01-01T10:00:00Z') }));
    await repo.save(build({ messageId: 'm2', timestamp: new Date('2024-01-02T10:00:00Z') }));
    const results = await repo.findByGroup('group1', { date: '2024-01-01', limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].messageId).toBe('m1');
  });

  test('findByGroup() paginates with limit and offset', async () => {
    for (let i = 1; i <= 5; i++) {
      await repo.save(build({ messageId: `m${i}`, timestamp: new Date(`2024-01-0${i}T10:00:00Z`) }));
    }
    const results = await repo.findByGroup('group1', { limit: 2, offset: 1 });
    expect(results).toHaveLength(2);
  });

  test('findGroups() returns distinct groups', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1', groupName: 'Group A' }));
    await repo.save(build({ messageId: 'm2', groupId: 'g1', groupName: 'Group A' }));
    await repo.save(build({ messageId: 'm3', groupId: 'g2', groupName: 'Group B' }));
    const groups = await repo.findGroups();
    expect(groups).toHaveLength(2);
    expect(groups.map(g => g.groupId).sort()).toEqual(['g1', 'g2']);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:integration -- tests/integration/MongoMessageRepository.test.js`
Expected: FAIL — `Cannot find module`

- [ ] **Step 3: Implement MongoMessageRepository**

`src/infrastructure/database/mongodb/MongoMessageRepository.js`:
```js
const MessageModel = require('./MessageSchema');
const Message = require('../../../domain/entities/Message');

class MongoMessageRepository {
  async save(message) {
    await MessageModel.findOneAndUpdate(
      { messageId: message.messageId },
      {
        messageId:   message.messageId,
        groupId:     message.groupId,
        groupName:   message.groupName,
        userId:      message.userId,
        displayName: message.displayName,
        type:        message.type,
        text:        message.text,
        filePath:    message.filePath,
        metadata:    message.metadata,
        timestamp:   message.timestamp,
        createdAt:   message.createdAt,
      },
      { upsert: true, new: true }
    );
  }

  async findById(messageId) {
    const doc = await MessageModel.findOne({ messageId }).lean();
    if (!doc) return null;
    return new Message(doc);
  }

  async findByGroup(groupId, { date, type, limit = 50, offset = 0 } = {}) {
    const query = { groupId };
    if (type) query.type = type;
    if (date) {
      const start = new Date(date);
      const end = new Date(date);
      end.setDate(end.getDate() + 1);
      query.timestamp = { $gte: start, $lt: end };
    }
    const docs = await MessageModel.find(query)
      .sort({ timestamp: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
    return docs.map(doc => new Message(doc));
  }

  async findGroups() {
    return MessageModel.aggregate([
      { $group: { _id: '$groupId', groupName: { $last: '$groupName' } } },
      { $project: { _id: 0, groupId: '$_id', groupName: 1 } },
      { $sort: { groupName: 1 } },
    ]);
  }
}

module.exports = MongoMessageRepository;
```

- [ ] **Step 4: Start test MongoDB then run integration tests**

Run: `docker compose -f docker-compose.test.yml up -d`
Wait 5 seconds, then: `npm run test:integration`
Expected: PASS — 8 tests

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/mongodb/MongoMessageRepository.js tests/integration/MongoMessageRepository.test.js
git commit -m "feat: MongoMessageRepository with filter, pagination, and group aggregation"
```

---

### Task 8: Infrastructure — LocalFileStorage (TDD)

**Files:**
- Create: `tests/unit/infrastructure/LocalFileStorage.test.js`
- Create: `src/infrastructure/storage/LocalFileStorage.js`

- [ ] **Step 1: Write the failing tests**

`tests/unit/infrastructure/LocalFileStorage.test.js`:
```js
const path = require('path');
const fs = require('fs');
const os = require('os');
const LocalFileStorage = require('../../../src/infrastructure/storage/LocalFileStorage');

describe('LocalFileStorage', () => {
  let tmpDir, storage;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'line-test-'));
    storage = new LocalFileStorage(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('saves buffer and returns the file path', async () => {
    const buffer = Buffer.from('image-data');
    const filePath = await storage.save(buffer, 'group1', 'msg1', 'image');
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.readFileSync(filePath)).toEqual(buffer);
  });

  test('path contains groupId and messageId', async () => {
    const filePath = await storage.save(Buffer.from('x'), 'mygroup', 'abc123', 'image');
    expect(filePath).toContain('mygroup');
    expect(filePath).toContain('abc123');
  });

  test('creates nested directories that do not yet exist', async () => {
    const filePath = await storage.save(Buffer.from('x'), 'new-group', 'msg2', 'video');
    expect(fs.existsSync(filePath)).toBe(true);
  });

  test('uses correct extension for each message type', async () => {
    const cases = [['image', 'jpg'], ['video', 'mp4'], ['audio', 'm4a'], ['file', 'bin']];
    for (const [type, ext] of cases) {
      const filePath = await storage.save(Buffer.from('x'), 'g', `msg-${type}`, type);
      expect(filePath).toMatch(new RegExp(`\\.${ext}$`));
    }
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit -- tests/unit/infrastructure/LocalFileStorage.test.js`
Expected: FAIL — `Cannot find module`

- [ ] **Step 3: Implement LocalFileStorage**

`src/infrastructure/storage/LocalFileStorage.js`:
```js
const path = require('path');
const fs = require('fs');

const EXT = { image: 'jpg', video: 'mp4', audio: 'm4a', file: 'bin' };

class LocalFileStorage {
  constructor(uploadDir) {
    this.uploadDir = uploadDir;
  }

  async save(buffer, groupId, messageId, messageType) {
    const date = new Date().toISOString().slice(0, 10);
    const ext = EXT[messageType] || 'bin';
    const dir = path.join(this.uploadDir, groupId, date);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${messageId}.${ext}`);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }
}

module.exports = LocalFileStorage;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:unit -- tests/unit/infrastructure/LocalFileStorage.test.js`
Expected: PASS — 4 tests

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/storage/LocalFileStorage.js tests/unit/infrastructure/LocalFileStorage.test.js
git commit -m "feat: LocalFileStorage saves media buffers to organised directory tree"
```

---

### Task 9: Infrastructure — LineApiClient

**Files:**
- Create: `src/infrastructure/line/LineApiClient.js`

No unit tests — this wraps the external LINE SDK. It is exercised via mocks in `SaveMessageUseCase.test.js`.

- [ ] **Step 1: Implement LineApiClient**

`src/infrastructure/line/LineApiClient.js`:
```js
const { Client } = require('@line/bot-sdk');

class LineApiClient {
  constructor(channelAccessToken) {
    this.client = new Client({ channelAccessToken });
  }

  async getGroupMemberProfile(groupId, userId) {
    return this.client.getGroupMemberProfile(groupId, userId);
  }

  async getGroupSummary(groupId) {
    return this.client.getGroupSummary(groupId);
  }

  async downloadMessageContent(messageId) {
    const stream = await this.client.getMessageContent(messageId);
    return new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }
}

module.exports = LineApiClient;
```

- [ ] **Step 2: Commit**

```bash
git add src/infrastructure/line/LineApiClient.js
git commit -m "feat: LineApiClient wraps @line/bot-sdk for profile and content download"
```

---

### Task 10: Presentation — lineSignature Middleware & Express App Factory

**Files:**
- Create: `src/presentation/http/middlewares/lineSignature.js`
- Create: `src/presentation/http/app.js`

- [ ] **Step 1: Implement lineSignature middleware**

`src/presentation/http/middlewares/lineSignature.js`:
```js
const { validateSignature } = require('@line/bot-sdk');

function lineSignature(req, res, next) {
  const signature = req.headers['x-line-signature'];
  if (!signature) return res.sendStatus(401);
  const valid = validateSignature(req.rawBody, process.env.LINE_CHANNEL_SECRET, signature);
  if (!valid) return res.sendStatus(401);
  next();
}

module.exports = lineSignature;
```

- [ ] **Step 2: Implement Express app factory**

`src/presentation/http/app.js`:
```js
const express = require('express');
const path = require('path');
const lineSignature = require('./middlewares/lineSignature');
const createWebhookRouter = require('./routes/webhook');
const createApiRouter = require('./routes/api');

function createApp(saveMessageUseCase, getMessagesUseCase) {
  const app = express();

  app.use(express.json({
    verify: (req, res, buf) => { req.rawBody = buf; },
  }));

  app.use('/webhook', lineSignature, createWebhookRouter(saveMessageUseCase));
  app.use('/api', createApiRouter(getMessagesUseCase));
  app.use(express.static(path.join(__dirname, '../public')));

  return app;
}

module.exports = createApp;
```

- [ ] **Step 3: Commit**

```bash
git add src/presentation/http/middlewares/lineSignature.js src/presentation/http/app.js
git commit -m "feat: Express app factory with LINE signature middleware"
```

---

### Task 11: Presentation — Webhook Route (TDD E2E)

**Files:**
- Create: `src/presentation/http/routes/webhook.js`
- Create: `tests/e2e/webhook.test.js`

- [ ] **Step 1: Write the failing e2e tests**

`tests/e2e/webhook.test.js`:
```js
const request = require('supertest');
const crypto = require('crypto');
const createApp = require('../../src/presentation/http/app');

const CHANNEL_SECRET = 'test-secret';

function sign(body) {
  return crypto.createHmac('sha256', CHANNEL_SECRET).update(body).digest('base64');
}

describe('POST /webhook', () => {
  let app, saveMessageUseCase, getMessagesUseCase;

  beforeEach(() => {
    process.env.LINE_CHANNEL_SECRET = CHANNEL_SECRET;
    saveMessageUseCase = { execute: jest.fn().mockResolvedValue({}) };
    getMessagesUseCase = { execute: jest.fn(), findById: jest.fn(), getGroups: jest.fn() };
    app = createApp(saveMessageUseCase, getMessagesUseCase);
  });

  test('returns 401 when X-Line-Signature is missing', async () => {
    await request(app).post('/webhook').send({ events: [] }).expect(401);
  });

  test('returns 401 for invalid signature', async () => {
    await request(app)
      .post('/webhook')
      .set('X-Line-Signature', 'invalidsig')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ events: [] }))
      .expect(401);
  });

  test('returns 200 immediately for valid signature', async () => {
    const body = JSON.stringify({ events: [] });
    await request(app)
      .post('/webhook')
      .set('X-Line-Signature', sign(body))
      .set('Content-Type', 'application/json')
      .send(body)
      .expect(200);
  });

  test('calls saveMessageUseCase for message events', async () => {
    const body = JSON.stringify({
      events: [{
        type: 'message',
        timestamp: 1704067200000,
        source: { type: 'group', groupId: 'g1', userId: 'u1' },
        message: { id: 'm1', type: 'text', text: 'hi' },
      }],
    });
    await request(app)
      .post('/webhook')
      .set('X-Line-Signature', sign(body))
      .set('Content-Type', 'application/json')
      .send(body)
      .expect(200);
    await new Promise(r => setTimeout(r, 20));
    expect(saveMessageUseCase.execute).toHaveBeenCalledTimes(1);
  });

  test('skips non-message events', async () => {
    const body = JSON.stringify({
      events: [{ type: 'join', timestamp: 1704067200000, source: { type: 'group', groupId: 'g1' } }],
    });
    await request(app)
      .post('/webhook')
      .set('X-Line-Signature', sign(body))
      .set('Content-Type', 'application/json')
      .send(body)
      .expect(200);
    await new Promise(r => setTimeout(r, 20));
    expect(saveMessageUseCase.execute).not.toHaveBeenCalled();
  });

  test('processes multiple message events in one call', async () => {
    const body = JSON.stringify({
      events: [
        { type: 'message', timestamp: 1704067200000, source: { type: 'group', groupId: 'g1', userId: 'u1' }, message: { id: 'm1', type: 'text', text: 'a' } },
        { type: 'message', timestamp: 1704067200001, source: { type: 'group', groupId: 'g1', userId: 'u1' }, message: { id: 'm2', type: 'text', text: 'b' } },
      ],
    });
    await request(app)
      .post('/webhook')
      .set('X-Line-Signature', sign(body))
      .set('Content-Type', 'application/json')
      .send(body)
      .expect(200);
    await new Promise(r => setTimeout(r, 20));
    expect(saveMessageUseCase.execute).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:e2e -- tests/e2e/webhook.test.js`
Expected: FAIL — `Cannot find module '../../src/presentation/http/routes/webhook'`

- [ ] **Step 3: Implement webhook route**

`src/presentation/http/routes/webhook.js`:
```js
const express = require('express');

function createWebhookRouter(saveMessageUseCase) {
  const router = express.Router();

  router.post('/', (req, res) => {
    res.sendStatus(200);
    const events = req.body.events || [];
    for (const event of events) {
      if (event.type !== 'message') continue;
      saveMessageUseCase.execute(event).catch(err =>
        console.error('SaveMessage error:', err.message)
      );
    }
  });

  return router;
}

module.exports = createWebhookRouter;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:e2e -- tests/e2e/webhook.test.js`
Expected: PASS — 6 tests

- [ ] **Step 5: Commit**

```bash
git add src/presentation/http/routes/webhook.js tests/e2e/webhook.test.js
git commit -m "feat: webhook route returns 200 immediately and processes events async"
```

---

### Task 12: Presentation — API Route (TDD E2E)

**Files:**
- Create: `src/presentation/http/routes/api.js`
- Create: `tests/e2e/api.test.js`

- [ ] **Step 1: Write the failing e2e tests**

`tests/e2e/api.test.js`:
```js
const request = require('supertest');
const path = require('path');
const fs = require('fs');
const os = require('os');
const createApp = require('../../src/presentation/http/app');

describe('API routes', () => {
  let app, saveMessageUseCase, getMessagesUseCase;

  beforeEach(() => {
    process.env.LINE_CHANNEL_SECRET = 'test-secret';
    saveMessageUseCase = { execute: jest.fn() };
    getMessagesUseCase = {
      execute: jest.fn().mockResolvedValue([{ messageId: 'm1', type: 'text', text: 'hi' }]),
      findById: jest.fn(),
      getGroups: jest.fn().mockResolvedValue([{ groupId: 'g1', groupName: 'Team' }]),
    };
    app = createApp(saveMessageUseCase, getMessagesUseCase);
  });

  test('GET /api/messages returns array', async () => {
    const res = await request(app).get('/api/messages?groupId=g1').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].messageId).toBe('m1');
    expect(getMessagesUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'g1' })
    );
  });

  test('GET /api/messages passes all filters', async () => {
    await request(app)
      .get('/api/messages?groupId=g1&date=2024-01-01&type=text&limit=10&offset=5')
      .expect(200);
    expect(getMessagesUseCase.execute).toHaveBeenCalledWith({
      groupId: 'g1', date: '2024-01-01', type: 'text', limit: 10, offset: 5,
    });
  });

  test('GET /api/groups returns groups array', async () => {
    const res = await request(app).get('/api/groups').expect(200);
    expect(res.body).toEqual([{ groupId: 'g1', groupName: 'Team' }]);
  });

  test('GET /api/files/:messageId returns 404 when filePath is null', async () => {
    getMessagesUseCase.findById.mockResolvedValue({ filePath: null });
    await request(app).get('/api/files/msg1').expect(404);
  });

  test('GET /api/files/:messageId returns 404 when message not found', async () => {
    getMessagesUseCase.findById.mockResolvedValue(null);
    await request(app).get('/api/files/msg1').expect(404);
  });

  test('GET /api/files/:messageId returns 404 when file missing from disk', async () => {
    getMessagesUseCase.findById.mockResolvedValue({ filePath: '/nonexistent/file.jpg' });
    await request(app).get('/api/files/msg1').expect(404);
  });

  test('GET /api/files/:messageId streams file when it exists', async () => {
    const tmpFile = path.join(os.tmpdir(), 'test-image.jpg');
    fs.writeFileSync(tmpFile, Buffer.from('image-data'));
    getMessagesUseCase.findById.mockResolvedValue({ filePath: tmpFile });
    const res = await request(app).get('/api/files/msg1').expect(200);
    expect(res.body).toBeTruthy();
    fs.unlinkSync(tmpFile);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:e2e -- tests/e2e/api.test.js`
Expected: FAIL — `Cannot find module '../../src/presentation/http/routes/api'`

- [ ] **Step 3: Implement api route**

`src/presentation/http/routes/api.js`:
```js
const express = require('express');
const path = require('path');
const fs = require('fs');

function createApiRouter(getMessagesUseCase) {
  const router = express.Router();

  router.get('/messages', async (req, res) => {
    try {
      const { groupId, date, type } = req.query;
      const limit = parseInt(req.query.limit) || 50;
      const offset = parseInt(req.query.offset) || 0;
      const messages = await getMessagesUseCase.execute({ groupId, date, type, limit, offset });
      res.json(messages);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/groups', async (req, res) => {
    try {
      res.json(await getMessagesUseCase.getGroups());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/files/:messageId', async (req, res) => {
    try {
      const message = await getMessagesUseCase.findById(req.params.messageId);
      if (!message || !message.filePath) return res.sendStatus(404);
      if (!fs.existsSync(message.filePath)) return res.sendStatus(404);
      res.sendFile(path.resolve(message.filePath));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = createApiRouter;
```

- [ ] **Step 4: Run the full test suite**

Run: `npm test`
Expected: PASS — all unit and e2e tests

- [ ] **Step 5: Commit**

```bash
git add src/presentation/http/routes/api.js tests/e2e/api.test.js
git commit -m "feat: API routes for messages, groups, and file streaming"
```

---

### Task 13: Web Dashboard

**Files:**
- Create: `src/presentation/public/index.html`

The dashboard uses `createElement` and `textContent` for all user-provided data to prevent XSS.

- [ ] **Step 1: Create the dashboard**

`src/presentation/public/index.html`:

```html
<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LINE Group Logger</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: sans-serif; background: #f5f5f5; color: #333; }
    header { background: #06c755; color: white; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center; }
    header h1 { font-size: 18px; }
    .filters { background: white; padding: 16px 24px; display: flex; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid #e0e0e0; }
    .filters select, .filters input { padding: 8px 12px; border: 1px solid #ccc; border-radius: 6px; font-size: 14px; }
    .filters button { padding: 8px 16px; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; }
    #btnFilter { background: #06c755; color: white; }
    #btnExport { background: #0057b7; color: white; }
    #messages { padding: 16px 24px; max-width: 900px; margin: 0 auto; }
    .msg { background: white; border-radius: 8px; padding: 12px 16px; margin-bottom: 8px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .msg-header { font-size: 12px; color: #888; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
    .sender { font-weight: 600; color: #333; }
    .msg-text { font-size: 15px; }
    .msg-meta { font-size: 13px; color: #555; font-style: italic; }
    .msg-img { max-width: 200px; max-height: 200px; cursor: pointer; border-radius: 4px; margin-top: 6px; display: block; }
    #loadMore { display: none; margin: 16px auto; padding: 10px 24px; background: #333; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; }
    #modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,.8); z-index: 100; justify-content: center; align-items: center; }
    #modal.open { display: flex; }
    #modal img { max-width: 90vw; max-height: 90vh; border-radius: 8px; }
    #modal-close { position: absolute; top: 16px; right: 24px; color: white; font-size: 28px; cursor: pointer; background: none; border: none; }
    .badge { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; }
  </style>
</head>
<body>

<header>
  <h1>LINE Group Logger</h1>
  <span id="status">Ready</span>
</header>

<div class="filters">
  <select id="groupSelect"></select>
  <input type="date" id="dateInput">
  <select id="typeSelect">
    <option value="">All Types</option>
    <option value="text">Text</option>
    <option value="image">Image</option>
    <option value="video">Video</option>
    <option value="audio">Audio</option>
    <option value="file">File</option>
    <option value="sticker">Sticker</option>
    <option value="location">Location</option>
  </select>
  <button id="btnFilter">Filter</button>
  <button id="btnExport">Export JSON</button>
</div>

<div id="messages"></div>
<button id="loadMore">Load More</button>

<div id="modal">
  <button id="modal-close" aria-label="Close">x</button>
  <div id="modal-content"></div>
</div>

<script>
  let offset = 0;
  const LIMIT = 50;
  let allLoaded = [];

  document.getElementById('btnFilter').addEventListener('click', resetAndLoad);
  document.getElementById('btnExport').addEventListener('click', exportJSON);
  document.getElementById('loadMore').addEventListener('click', loadMore);
  document.getElementById('modal-close').addEventListener('click', closeModal);

  async function fetchGroups() {
    const res = await fetch('/api/groups');
    const groups = await res.json();
    const sel = document.getElementById('groupSelect');
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'All Groups';
    sel.appendChild(allOpt);
    groups.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.groupId;
      opt.textContent = g.groupName || g.groupId;
      sel.appendChild(opt);
    });
  }

  function buildQuery(currentOffset) {
    const groupId = document.getElementById('groupSelect').value;
    const date = document.getElementById('dateInput').value;
    const type = document.getElementById('typeSelect').value;
    const params = new URLSearchParams({ limit: LIMIT, offset: currentOffset });
    if (groupId) params.set('groupId', groupId);
    if (date) params.set('date', date);
    if (type) params.set('type', type);
    return '/api/messages?' + params.toString();
  }

  async function loadMessages(append) {
    const res = await fetch(buildQuery(offset));
    const msgs = await res.json();
    if (!append) {
      allLoaded = msgs;
      document.getElementById('messages').textContent = '';
    } else {
      allLoaded = allLoaded.concat(msgs);
    }
    msgs.forEach(renderMessage);
    document.getElementById('loadMore').style.display = msgs.length === LIMIT ? 'block' : 'none';
  }

  function resetAndLoad() { offset = 0; loadMessages(false); }
  function loadMore() { offset += LIMIT; loadMessages(true); }

  function renderMessage(msg) {
    const container = document.getElementById('messages');
    const card = document.createElement('div');
    card.className = 'msg';

    const header = document.createElement('div');
    header.className = 'msg-header';

    const sender = document.createElement('span');
    sender.className = 'sender';
    sender.textContent = msg.displayName || msg.userId;

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = msg.type;

    const time = document.createElement('span');
    time.textContent = new Date(msg.timestamp).toLocaleString('th-TH');

    header.appendChild(sender);
    header.appendChild(badge);
    header.appendChild(time);
    card.appendChild(header);

    if (msg.type === 'text') {
      const p = document.createElement('p');
      p.className = 'msg-text';
      p.textContent = msg.text;
      card.appendChild(p);

    } else if (msg.type === 'image') {
      const img = document.createElement('img');
      img.className = 'msg-img';
      img.src = '/api/files/' + msg.messageId;
      img.alt = 'image';
      img.addEventListener('click', () => openImageModal(msg.messageId));
      card.appendChild(img);

    } else if (msg.type === 'video' || msg.type === 'audio') {
      const p = document.createElement('p');
      p.className = 'msg-meta';
      const icon = msg.type === 'video' ? 'Video' : 'Audio';
      p.textContent = icon + ' — ';
      const a = document.createElement('a');
      a.href = '/api/files/' + msg.messageId;
      a.target = '_blank';
      a.textContent = 'Open';
      p.appendChild(a);
      card.appendChild(p);

    } else if (msg.type === 'file') {
      const p = document.createElement('p');
      p.className = 'msg-meta';
      const name = (msg.metadata && msg.metadata.fileName) || 'file';
      p.textContent = 'File: ' + name + ' — ';
      const a = document.createElement('a');
      a.href = '/api/files/' + msg.messageId;
      a.target = '_blank';
      a.textContent = 'Download';
      p.appendChild(a);
      card.appendChild(p);

    } else if (msg.type === 'sticker') {
      const p = document.createElement('p');
      p.className = 'msg-meta';
      const sid = msg.metadata && msg.metadata.stickerId ? String(msg.metadata.stickerId) : '';
      p.textContent = 'Sticker #' + sid;
      card.appendChild(p);

    } else if (msg.type === 'location') {
      const m = msg.metadata || {};
      const p = document.createElement('p');
      p.className = 'msg-meta';
      const title = m.title ? String(m.title) : '';
      const addr = m.address ? String(m.address) : '';
      const lat = m.latitude != null ? String(m.latitude) : '';
      const lng = m.longitude != null ? String(m.longitude) : '';
      p.textContent = 'Location: ' + title + ' ' + addr + ' (' + lat + ', ' + lng + ')';
      card.appendChild(p);
    }

    container.appendChild(card);
  }

  function openImageModal(messageId) {
    const content = document.getElementById('modal-content');
    content.textContent = '';
    const img = document.createElement('img');
    img.src = '/api/files/' + messageId;
    img.alt = 'preview';
    content.appendChild(img);
    document.getElementById('modal').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modal').classList.remove('open');
    document.getElementById('modal-content').textContent = '';
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(allLoaded, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'line-export-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
  }

  fetchGroups().then(() => loadMessages(false));
</script>
</body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add src/presentation/public/index.html
git commit -m "feat: web dashboard with filters, preview modal, and JSON export"
```

---

### Task 14: Entry Point

**Files:**
- Create: `index.js`

- [ ] **Step 1: Create index.js**

`index.js`:
```js
require('dotenv').config();
const connectDB = require('./src/infrastructure/database/connection');
const MongoMessageRepository = require('./src/infrastructure/database/mongodb/MongoMessageRepository');
const LineApiClient = require('./src/infrastructure/line/LineApiClient');
const LocalFileStorage = require('./src/infrastructure/storage/LocalFileStorage');
const SaveMessageUseCase = require('./src/application/usecases/SaveMessageUseCase');
const GetMessagesUseCase = require('./src/application/usecases/GetMessagesUseCase');
const createApp = require('./src/presentation/http/app');

async function main() {
  await connectDB(process.env.MONGODB_URI);
  const repo = new MongoMessageRepository();
  const lineApiClient = new LineApiClient(process.env.LINE_CHANNEL_ACCESS_TOKEN);
  const fileStorage = new LocalFileStorage(process.env.UPLOAD_DIR || './uploads');
  const saveUseCase = new SaveMessageUseCase(repo, lineApiClient, fileStorage);
  const getUseCase = new GetMessagesUseCase(repo);
  const app = createApp(saveUseCase, getUseCase);
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('Server listening on port ' + port));
}

main().catch(err => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: Commit**

```bash
git add index.js
git commit -m "feat: entry point wires all dependencies and starts server"
```

---

### Task 15: Docker Setup

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `docker-compose.test.yml`

- [ ] **Step 1: Create Dockerfile**

`Dockerfile`:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src/ ./src/
COPY index.js ./
EXPOSE 3000
CMD ["node", "index.js"]
```

- [ ] **Step 2: Create docker-compose.yml**

`docker-compose.yml`:
```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    environment:
      - MONGODB_URI=mongodb://mongo:27017/line-logger
    volumes:
      - uploads:/app/uploads
    depends_on:
      mongo:
        condition: service_healthy
    restart: unless-stopped

  mongo:
    image: mongo:7
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run
    env_file: .env
    depends_on:
      - app
    restart: unless-stopped

volumes:
  uploads:
  mongo_data:
```

- [ ] **Step 3: Create docker-compose.test.yml**

`docker-compose.test.yml`:
```yaml
services:
  mongo-test:
    image: mongo:7
    ports:
      - "27018:27017"
```

- [ ] **Step 4: Build Docker image to verify Dockerfile**

Run: `docker build -t line-gg .`
Expected: Successfully built, no errors

- [ ] **Step 5: Run the full unit + e2e test suite**

Run: `npm test`
Expected: PASS — all tests

- [ ] **Step 6: Commit**

```bash
git add Dockerfile docker-compose.yml docker-compose.test.yml
git commit -m "feat: Docker and Docker Compose setup with cloudflared tunnel"
```

---

### Task 16: Smoke Test — Full Stack

Verifies the complete system end-to-end with real infrastructure.

**Prerequisites:**
1. Copy `.env.example` to `.env` and fill in `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `TUNNEL_TOKEN`
2. LINE Official Account created and added to a test LINE group

- [ ] **Step 1: Start the full stack**

Run: `docker compose up --build -d`
Expected: 3 containers running — `app`, `mongo`, `cloudflared`

- [ ] **Step 2: Get the public HTTPS URL**

Run: `docker compose logs cloudflared`
Expected: Log contains a public HTTPS URL like `https://xxxx.trycloudflare.com`

- [ ] **Step 3: Register the webhook URL in LINE Developers Console**

Go to: LINE Developers Console → your channel → Messaging API tab → Webhook URL
Set to: `https://<your-tunnel-url>/webhook`
Click "Verify" — expect: `{"message":"ok"}`

- [ ] **Step 4: Send test messages in the LINE group**

Send: a text message, an image, and a sticker.
Check: `docker compose logs app` — no errors

- [ ] **Step 5: Verify in the dashboard**

Open: `http://localhost:3000`
Expected:
- Groups dropdown shows the test group
- Messages appear with correct sender name, type, and content
- Image shows a thumbnail preview
- Clicking image opens preview modal

- [ ] **Step 6: Test JSON export**

Click "Export JSON" in the dashboard.
Expected: `.json` file downloads with logged messages, ready for AI analysis.

---

## Test Command Reference

```bash
# Unit + E2E (no external deps needed)
npm test

# Unit tests only
npm run test:unit

# Integration tests (requires: docker compose -f docker-compose.test.yml up -d)
npm run test:integration

# Full stack
docker compose up --build -d
docker compose logs -f app
```
