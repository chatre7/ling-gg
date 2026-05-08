const DailySummaryScheduler = require('../../../src/application/usecases/DailySummaryScheduler');

describe('DailySummaryScheduler', () => {
  test('runs once at configured time and uses previous day as target date', async () => {
    const runner = { runDaily: jest.fn().mockResolvedValue({ processed: 1 }) };
    const scheduler = new DailySummaryScheduler({
      runner,
      enabled: true,
      time: '09:30',
      preset: 'standup',
      prompt: 'daily prompt',
      logger: { info: jest.fn(), error: jest.fn() },
    });

    await scheduler.tick(new Date(2026, 4, 9, 9, 29, 0));
    expect(runner.runDaily).not.toHaveBeenCalled();

    await scheduler.tick(new Date(2026, 4, 9, 9, 30, 0));
    await scheduler.tick(new Date(2026, 4, 9, 9, 30, 30));

    expect(runner.runDaily).toHaveBeenCalledTimes(1);
    expect(runner.runDaily).toHaveBeenCalledWith({
      date: '2026-05-08',
      preset: 'standup',
      prompt: 'daily prompt',
    });
  });

  test('does not run when disabled', async () => {
    const runner = { runDaily: jest.fn() };
    const scheduler = new DailySummaryScheduler({ runner, enabled: false, time: '09:30' });
    await scheduler.tick(new Date(2026, 4, 9, 9, 30, 0));
    expect(runner.runDaily).not.toHaveBeenCalled();
  });
});
