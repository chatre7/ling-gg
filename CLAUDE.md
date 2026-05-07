# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Run unit + e2e tests (no external deps required)
npm test

# Run a single test file
npx jest tests/unit/domain/Message.test.js --forceExit

# Run integration tests (requires MongoDB on port 27018)
docker compose -f docker-compose.test.yml up -d
npm run test:integration

# Dev server with auto-restart
npm run dev

# Full stack (requires .env with credentials)
docker compose up --build -d
docker compose logs -f app
docker compose logs cloudflared   # find the HTTPS tunnel URL
```

## Architecture

Clean Architecture with strict dependency direction: Domain ← Application ← Infrastructure ← Presentation. Inner layers have zero imports from outer layers.

```
src/
  domain/          — Message entity (pure JS), IMessageRepository interface
  application/     — SaveMessageUseCase, GetMessagesUseCase (depend only on domain)
  infrastructure/  — MongoMessageRepository, LineApiClient, LocalFileStorage
  presentation/    — Express routes, lineSignature middleware, index.html dashboard
index.js           — Composition root: wires all dependencies together
```

**Dependency injection:** All presentation and infrastructure classes are factory functions or constructors that take use cases / repositories as parameters. `createApp(saveUseCase, getUseCase)` and `createWebhookRouter(saveUseCase)` / `createApiRouter(getUseCase)` follow this pattern. This is what makes Supertest E2E tests work without a real database or LINE API.

**Webhook flow:** LINE POSTs to `/webhook` → `lineSignature` middleware validates `X-Line-Signature` (HMAC-SHA256 of `req.rawBody`) → route responds `200` immediately → fire-and-forgets `SaveMessageUseCase.execute(event)` per message event. Only `source.type === 'group'` events are processed; 1-on-1 and room events are skipped.

**Media files:** `SaveMessageUseCase` calls `LineApiClient.downloadMessageContent()` → `LocalFileStorage.save()` which writes to `uploads/{groupId}/{YYYY-MM-DD}/{messageId}.{ext}`. If download fails, `filePath` is stored as `null` in MongoDB (message is still saved).

**Idempotent saves:** `MongoMessageRepository.save()` uses `findOneAndUpdate` with `upsert: true` on `messageId`, so LINE webhook retries are safe.

## Key Constraints

- `lineSignature` middleware requires `express.json({ verify: (req, res, buf) => { req.rawBody = buf; } })` — the raw body buffer must be preserved for HMAC validation. This is set up in `app.js`.
- Integration tests (`tests/integration/`) need a real MongoDB on port 27018. Start it with `docker compose -f docker-compose.test.yml up -d` before running.
- `npm test` only runs `tests/unit` and `tests/e2e` — no external deps needed.
- The `@line/bot-sdk` version is v9 (not v8 as originally planned) — API is compatible.
