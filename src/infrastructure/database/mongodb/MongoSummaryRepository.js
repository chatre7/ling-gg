const SummaryModel = require('./SummarySchema');

class MongoSummaryRepository {
  toDto(doc) {
    if (!doc) return null;
    return {
      id: String(doc._id),
      groupId: doc.groupId,
      groupName: doc.groupName,
      summary: doc.summary,
      preset: doc.preset,
      prompt: doc.prompt,
      source: doc.source,
      messageCount: doc.messageCount,
      startDate: doc.startDate,
      endDate: doc.endDate,
      filters: doc.filters || {},
      createdAt: doc.createdAt,
    };
  }

  async save(summary) {
    const update = {
      ...summary,
      createdAt: summary.createdAt || new Date(),
    };
    const query = summary.source === 'scheduled'
      ? {
          groupId: summary.groupId,
          source: 'scheduled',
          preset: summary.preset,
          startDate: summary.startDate,
        }
      : { _id: summary.id || undefined };

    let doc;
    if (summary.source === 'scheduled') {
      doc = await SummaryModel.findOneAndUpdate(query, update, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    } else {
      doc = await SummaryModel.create(update);
      doc = doc.toObject();
    }
    return this.toDto(doc);
  }

  async find({ groupId, source, preset, limit = 50, offset = 0 } = {}) {
    const query = {};
    if (groupId) query.groupId = groupId;
    if (source) query.source = source;
    if (preset) query.preset = preset;
    const docs = await SummaryModel.find(query)
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
    return docs.map(doc => this.toDto(doc));
  }
}

module.exports = MongoSummaryRepository;
