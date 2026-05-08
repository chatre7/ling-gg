class GetMessagesUseCase {
  constructor(messageRepository) {
    this.messageRepository = messageRepository;
  }

  async execute({ groupId, date, startDate, endDate, type, limit = 50, offset = 0 } = {}) {
    const messages = await this.messageRepository.findByGroup(groupId, { date, startDate, endDate, type, limit, offset });
    return this.enrichQuotedMessages(messages);
  }

  async enrichQuotedMessages(messages) {
    return Promise.all(messages.map(async message => {
      const quotedMessageId = message.metadata && message.metadata.quotedMessageId;
      if (!quotedMessageId) return message;
      const quoted = await this.messageRepository.findById(quotedMessageId);
      if (!quoted) return message;
      const metadata = {
        ...(message.metadata || {}),
        quotedMessage: this.toPreview(quoted),
      };
      return { ...message, metadata };
    }));
  }

  toPreview(message) {
    return {
      messageId: message.messageId,
      displayName: message.displayName,
      type: message.type,
      text: message.text,
      filePath: message.filePath,
      metadata: message.metadata || {},
      timestamp: message.timestamp,
    };
  }

  async findById(messageId) {
    return this.messageRepository.findById(messageId);
  }

  async getGroups() {
    return this.messageRepository.findGroups();
  }

  async deleteMessages({ groupId, date, type } = {}) {
    return this.messageRepository.deleteByFilter({ groupId, date, type });
  }
}

module.exports = GetMessagesUseCase;
