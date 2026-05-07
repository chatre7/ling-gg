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
}

module.exports = LineApiClient;
