const { Client } = require('@line/bot-sdk');

class LineApiClient {
  constructor(channelAccessToken) {
    this.client = new Client({ channelAccessToken });
  }

  async getGroupMemberProfile(groupId, userId) {
    return this.client.getGroupMemberProfile(groupId, userId);
  }

  async getGroupSummary(groupId) {
    return this.client.getGroupSummary(groupId);
  }

  async downloadMessageContent(messageId) {
    const stream = await this.client.getMessageContent(messageId);
    return new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  async downloadStickerContent(stickerId) {
    const url = `https://stickershop.line-scdn.net/stickershop/v1/sticker/${encodeURIComponent(stickerId)}/iPhone/sticker.png`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Sticker download failed: ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }
}

module.exports = LineApiClient;
