const { spawn: defaultSpawn } = require('child_process');

class GeminiChatSummarizer {
  constructor({ spawn = defaultSpawn, command = process.env.GEMINI_COMMAND || 'gemini', timeoutMs = 120000 } = {}) {
    this.spawn = spawn;
    this.command = command;
    this.timeoutMs = timeoutMs;
  }

  async summarize(messages, { prompt } = {}) {
    const finalPrompt = prompt || [
      'อ่านข้อความ LINE chat JSON จาก stdin แล้วสรุปเป็นภาษาไทยแบบกระชับ',
      'ให้แยก: จำนวนข้อความตาม type, ใครพูดอะไร, reply/quote context, media/sticker, action items ถ้ามี',
    ].join('\n');
    const input = JSON.stringify(messages);
    return new Promise((resolve, reject) => {
      const child = this.spawn(this.command, ['--skip-trust', '-p', finalPrompt], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: process.env,
      });
      let stdout = '';
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGTERM');
        reject(new Error(`Gemini summary timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);

      child.stdout.on('data', chunk => { stdout += chunk.toString(); });
      child.stderr.on('data', chunk => { stderr += chunk.toString(); });
      child.on('error', error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      });
      child.on('close', code => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          reject(new Error((stderr || `Gemini exited with code ${code}`).trim()));
          return;
        }
        resolve(stdout.trim());
      });
      child.stdin.end(input);
    });
  }
}

module.exports = GeminiChatSummarizer;
