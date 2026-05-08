const GeminiChatSummarizer = require('../../../src/infrastructure/ai/GeminiChatSummarizer');

describe('GeminiChatSummarizer', () => {
  test('passes prompt and JSON messages to gemini command via stdin', async () => {
    let captured = {};
    const child = {
      stdin: { end: jest.fn(input => { captured.input = input; }) },
      stdout: { on: jest.fn((event, cb) => { if (event === 'data') cb('สรุปแล้ว\n'); }) },
      stderr: { on: jest.fn() },
      on: jest.fn((event, cb) => { if (event === 'close') cb(0); }),
      kill: jest.fn(),
    };
    const spawn = jest.fn(() => child);
    const summarizer = new GeminiChatSummarizer({ spawn, command: 'gemini' });
    const result = await summarizer.summarize([{ messageId: 'm1', text: 'hello' }], { prompt: 'สรุปไทย' });

    expect(spawn).toHaveBeenCalledWith(
      'gemini',
      ['--skip-trust', '-p', expect.stringContaining('สรุปไทย')],
      expect.objectContaining({ stdio: ['pipe', 'pipe', 'pipe'] })
    );
    expect(captured.input).toContain('"messageId":"m1"');
    expect(result).toBe('สรุปแล้ว');
  });

  test('rejects when gemini command fails', async () => {
    const child = {
      stdin: { end: jest.fn() },
      stdout: { on: jest.fn() },
      stderr: { on: jest.fn((event, cb) => { if (event === 'data') cb('boom'); }) },
      on: jest.fn((event, cb) => { if (event === 'close') cb(1); }),
      kill: jest.fn(),
    };
    const spawn = jest.fn(() => child);
    const summarizer = new GeminiChatSummarizer({ spawn, command: 'gemini' });
    await expect(summarizer.summarize([{ text: 'hi' }])).rejects.toThrow('boom');
  });
});
