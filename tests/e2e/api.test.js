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
