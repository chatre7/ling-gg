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
