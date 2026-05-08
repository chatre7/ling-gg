class ScheduledSummaryRunner {
  constructor({ getMessagesUseCase, chatSummarizer, summaryRepository, logger = console } = {}) {
    this.getMessagesUseCase = getMessagesUseCase;
    this.chatSummarizer = chatSummarizer;
    this.summaryRepository = summaryRepository;
    this.logger = logger;
  }

  previousLocalDate(now = new Date()) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  dateRange(date) {
    const startDate = new Date(`${date}T00:00:00.000Z`);
    const endDate = new Date(startDate);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    return { startDate, endDate };
  }

  async runDaily({ date = this.previousLocalDate(), preset = 'standup', prompt = '' } = {}) {
    if (!this.getMessagesUseCase || !this.chatSummarizer || !this.summaryRepository) {
      throw new Error('Scheduled summary dependencies are not configured');
    }

    const groups = await this.getMessagesUseCase.getGroups();
    const { startDate, endDate } = this.dateRange(date);
    let processed = 0;
    let skipped = 0;

    for (const group of groups) {
      const messages = await this.getMessagesUseCase.execute({
        groupId: group.groupId,
        startDate: date,
        endDate: date,
        limit: 10000,
        offset: 0,
      });

      if (!messages.length) {
        skipped += 1;
        continue;
      }

      const summary = await this.chatSummarizer.summarize(messages, {
        preset,
        prompt,
        scheduled: true,
      });

      await this.summaryRepository.save({
        groupId: group.groupId,
        groupName: group.groupName,
        summary,
        preset,
        prompt,
        source: 'scheduled',
        messageCount: messages.length,
        startDate,
        endDate,
        createdAt: new Date(),
      });
      processed += 1;
    }

    return { processed, skipped, date };
  }
}

module.exports = ScheduledSummaryRunner;
