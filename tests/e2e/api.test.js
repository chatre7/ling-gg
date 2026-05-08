const request = require('supertest');
const path = require('path');
const fs = require('fs');
const os = require('os');
const createApp = require('../../src/presentation/http/app');

describe('API routes', () => {
  let app, saveMessageUseCase, getMessagesUseCase, chatSummarizer, summaryRepository;

  beforeEach(() => {
    process.env.LINE_CHANNEL_SECRET = 'test-secret';
    saveMessageUseCase = { execute: jest.fn() };
    getMessagesUseCase = {
      execute: jest.fn().mockResolvedValue([{ messageId: 'm1', type: 'text', text: 'hi' }]),
      findById: jest.fn(),
      getGroups: jest.fn().mockResolvedValue([{ groupId: 'g1', groupName: 'Team' }]),
      deleteMessages: jest.fn().mockResolvedValue({ deletedCount: 2 }),
    };
    chatSummarizer = {
      summarize: jest.fn().mockResolvedValue('สรุปจาก Gemini'),
    };
    summaryRepository = {
      save: jest.fn().mockResolvedValue({ id: 's1' }),
      find: jest.fn().mockResolvedValue([{ id: 's1', summary: 'saved summary' }]),
    };
    app = createApp(saveMessageUseCase, getMessagesUseCase, chatSummarizer, summaryRepository);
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

  test('GET /api/export returns messages as JSON attachment with date filter', async () => {
    const res = await request(app)
      .get('/api/export?groupId=g1&date=2024-01-01')
      .expect(200);
    expect(res.headers['content-disposition']).toContain('line-export-2024-01-01.json');
    expect(res.body).toEqual([{ messageId: 'm1', type: 'text', text: 'hi' }]);
    expect(getMessagesUseCase.execute).toHaveBeenCalledWith({
      groupId: 'g1', date: '2024-01-01', type: undefined, limit: 10000, offset: 0,
    });
  });

  test('POST /api/summary summarizes filtered messages with custom prompt and date range', async () => {
    const res = await request(app)
      .post('/api/summary?groupId=g1&startDate=2024-01-01&endDate=2024-01-07&type=text')
      .send({ prompt: 'สรุปสั้น ๆ', preset: 'standup' })
      .expect(200);
    expect(getMessagesUseCase.execute).toHaveBeenCalledWith({
      groupId: 'g1', date: undefined, startDate: '2024-01-01', endDate: '2024-01-07', type: 'text', limit: 10000, offset: 0,
    });
    expect(chatSummarizer.summarize).toHaveBeenCalledWith(
      [{ messageId: 'm1', type: 'text', text: 'hi' }],
      expect.objectContaining({ prompt: 'สรุปสั้น ๆ', preset: 'standup' })
    );
    expect(res.body).toEqual({ summary: 'สรุปจาก Gemini', messageCount: 1, preset: 'standup', summaryId: 's1' });
    expect(summaryRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      summary: 'สรุปจาก Gemini',
      groupId: 'g1',
      preset: 'standup',
      prompt: 'สรุปสั้น ๆ',
      source: 'manual',
      messageCount: 1,
    }));
  });

  test('GET /api/summaries returns saved summary history', async () => {
    const res = await request(app).get('/api/summaries?groupId=g1&limit=20').expect(200);
    expect(summaryRepository.find).toHaveBeenCalledWith({ groupId: 'g1', limit: 20, offset: 0 });
    expect(res.body).toEqual([{ id: 's1', summary: 'saved summary' }]);
  });

  test('POST /api/summary returns 503 when summarizer is unavailable', async () => {
    app = createApp(saveMessageUseCase, getMessagesUseCase, null);
    const res = await request(app).post('/api/summary').expect(503);
    expect(res.body.error).toContain('Summary service is not configured');
  });

  test('DELETE /api/messages deletes filtered messages', async () => {
    const res = await request(app)
      .delete('/api/messages?groupId=g1&date=2024-01-01&type=text')
      .expect(200);
    expect(res.body).toEqual({ deletedCount: 2 });
    expect(getMessagesUseCase.deleteMessages).toHaveBeenCalledWith({
      groupId: 'g1', date: '2024-01-01', type: 'text',
    });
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
