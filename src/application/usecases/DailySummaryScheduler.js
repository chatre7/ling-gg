class DailySummaryScheduler {
  constructor({ runner, enabled = false, time = '09:30', preset = 'standup', prompt = '', intervalMs = 60000, logger = console } = {}) {
    this.runner = runner;
    this.enabled = enabled === true || enabled === 'true' || enabled === '1';
    this.time = time;
    this.preset = preset;
    this.prompt = prompt;
    this.intervalMs = intervalMs;
    this.logger = logger;
    this.timer = null;
    this.lastRunKey = null;
  }

  shouldRun(now = new Date()) {
    if (!this.enabled) return false;
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const today = now.toISOString().slice(0, 10);
    const key = `${today}T${this.time}`;
    return `${hh}:${mm}` === this.time && this.lastRunKey !== key;
  }

  markRun(now = new Date()) {
    const today = now.toISOString().slice(0, 10);
    this.lastRunKey = `${today}T${this.time}`;
  }

  targetDate(now = new Date()) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  async tick(now = new Date()) {
    if (!this.shouldRun(now)) return null;
    this.markRun(now);
    const date = this.targetDate(now);
    this.logger.info(`Running scheduled daily summary for ${date}`);
    return this.runner.runDaily({ date, preset: this.preset, prompt: this.prompt });
  }

  start() {
    if (!this.enabled) {
      this.logger.info('Daily summary scheduler disabled');
      return null;
    }
    this.timer = setInterval(() => {
      this.tick().catch(err => this.logger.error('Scheduled daily summary failed:', err));
    }, this.intervalMs);
    this.logger.info(`Daily summary scheduler enabled at ${this.time}`);
    return this.timer;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = DailySummaryScheduler;
