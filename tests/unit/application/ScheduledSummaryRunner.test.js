const ScheduledSummaryRunner = require('../../../src/application/usecases/ScheduledSummaryRunner');

describe('ScheduledSummaryRunner', () => {
  test('summarizes each group for a target date and saves history', async () => {
    const getMessagesUseCase = {
      getGroups: jest.fn().mockResolvedValue([
        { groupId: 'g1', groupName: 'Team A' },
        { groupId: 'g2', groupName: 'Team B' },
      ]),
      execute: jest.fn()
        .mockResolvedValueOnce([{ messageId: 'm1', text: 'done api' }])
        .mockResolvedValueOnce([]),
    };
    const chatSummarizer = {
      summarize: jest.fn().mockResolvedValue('standup summary'),
    };
    const summaryRepository = { save: jest.fn() };
    const runner = new ScheduledSummaryRunner({ getMessagesUseCase, chatSummarizer, summaryRepository });

    const result = await runner.runDaily({ date: '2026-05-08', preset: 'standup', prompt: 'daily prompt' });

    expect(getMessagesUseCase.execute).toHaveBeenCalledWith({
      groupId: 'g1', startDate: '2026-05-08', endDate: '2026-05-08', limit: 10000, offset: 0,
    });
    expect(chatSummarizer.summarize).toHaveBeenCalledWith(
      [{ messageId: 'm1', text: 'done api' }],
      { preset: 'standup', prompt: 'daily prompt', scheduled: true }
    );
    expect(summaryRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      groupId: 'g1',
      groupName: 'Team A',
      summary: 'standup summary',
      preset: 'standup',
      prompt: 'daily prompt',
      source: 'scheduled',
      messageCount: 1,
      startDate: new Date('2026-05-08T00:00:00.000Z'),
      endDate: new Date('2026-05-09T00:00:00.000Z'),
    }));
    expect(result).toEqual({ processed: 1, skipped: 1, date: '2026-05-08' });
  });
});
