class GetMessagesUseCase {
  constructor(messageRepository) {
    this.messageRepository = messageRepository;
  }

  async execute({ groupId, date, type, limit = 50, offset = 0 } = {}) {
    return this.messageRepository.findByGroup(groupId, { date, type, limit, offset });
  }

  async findById(messageId) {
    return this.messageRepository.findById(messageId);
  }

  async getGroups() {
    return this.messageRepository.findGroups();
  }
}

module.exports = GetMessagesUseCase;
