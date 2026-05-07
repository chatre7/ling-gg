class IMessageRepository {
  async save(message) { throw new Error('Not implemented: save') }
  async findByGroup(groupId, filters) { throw new Error('Not implemented: findByGroup') }
  async findById(messageId) { throw new Error('Not implemented: findById') }
  async findGroups() { throw new Error('Not implemented: findGroups') }
}

module.exports = IMessageRepository;
