const MessageModel = require('./MessageSchema');
const Message = require('../../../domain/entities/Message');

class MongoMessageRepository {
  buildFilter({ groupId, date, startDate, endDate, type } = {}) {
    const query = {};
    if (groupId) query.groupId = groupId;
    if (type) query.type = type;
    if (startDate || endDate) {
      const range = {};
      if (startDate) range.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setDate(end.getDate() + 1);
        range.$lt = end;
      }
      query.timestamp = range;
    } else if (date) {
      const start = new Date(date);
      const end = new Date(date);
      end.setDate(end.getDate() + 1);
      query.timestamp = { $gte: start, $lt: end };
    }
    return query;
  }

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

  async findByGroup(groupId, { date, startDate, endDate, type, limit = 50, offset = 0 } = {}) {
    const query = this.buildFilter({ groupId, date, startDate, endDate, type });
    const docs = await MessageModel.find(query)
      .sort({ timestamp: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
    return docs.map(doc => new Message(doc));
  }

  async deleteByFilter({ groupId, date, type } = {}) {
    const query = this.buildFilter({ groupId, date, type });
    if (Object.keys(query).length === 0) {
      throw new Error('At least one filter is required to delete messages');
    }
    const result = await MessageModel.deleteMany(query);
    return { deletedCount: result.deletedCount };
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
