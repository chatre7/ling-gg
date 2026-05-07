const MessageModel = require('./MessageSchema');
const Message = require('../../../domain/entities/Message');

class MongoMessageRepository {
  async save(message) {
    await MessageModel.findOneAndUpdate(
      { messageId: message.messageId },
      {
        messageId:   message.messageId,
        groupId:     message.groupId,
        groupName:   message.groupName,
        userId:      message.userId,
        displayName: message.displayName,
        type:        message.type,
        text:        message.text,
        filePath:    message.filePath,
        metadata:    message.metadata,
        timestamp:   message.timestamp,
        createdAt:   message.createdAt,
      },
      { upsert: true, new: true }
    );
  }

  async findById(messageId) {
    const doc = await MessageModel.findOne({ messageId }).lean();
    if (!doc) return null;
    return new Message(doc);
  }

  async findByGroup(groupId, { date, type, limit = 50, offset = 0 } = {}) {
    const query = { groupId };
    if (type) query.type = type;
    if (date) {
      const start = new Date(date);
      const end = new Date(date);
      end.setDate(end.getDate() + 1);
      query.timestamp = { $gte: start, $lt: end };
    }
    const docs = await MessageModel.find(query)
      .sort({ timestamp: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
    return docs.map(doc => new Message(doc));
  }

  async findGroups() {
    return MessageModel.aggregate([
      { $group: { _id: '$groupId', groupName: { $last: '$groupName' } } },
      { $project: { _id: 0, groupId: '$_id', groupName: 1 } },
      { $sort: { groupName: 1 } },
    ]);
  }
}

module.exports = MongoMessageRepository;
