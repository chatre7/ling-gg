const mongoose = require('mongoose');

const SummarySchema = new mongoose.Schema({
  groupId: { type: String, index: true },
  groupName: String,
  summary: { type: String, required: true },
  preset: String,
  prompt: String,
  source: { type: String, enum: ['manual', 'scheduled'], default: 'manual', index: true },
  messageCount: { type: Number, default: 0 },
  startDate: { type: Date, index: true },
  endDate: Date,
  filters: { type: Object, default: {} },
  createdAt: { type: Date, default: Date.now, index: true },
});

SummarySchema.index({ groupId: 1, source: 1, startDate: -1, preset: 1 });

module.exports = mongoose.model('Summary', SummarySchema);
