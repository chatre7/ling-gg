const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  messageId:   { type: String, unique: true, required: true },
  groupId:     { type: String, required: true, index: true },
  groupName:   String,
  userId:      { type: String, required: true },
  displayName: String,
  type: {
    type: String,
    enum: ['text', 'image', 'file', 'sticker', 'location', 'audio', 'video'],
    required: true,
  },
  text:      String,
  filePath:  String,
  metadata:  { type: Object, default: {} },
  timestamp: { type: Date, required: true, index: true },
  createdAt: { type: Date, default: Date.now },
});

MessageSchema.index({ groupId: 1, timestamp: -1 });

module.exports = mongoose.model('Message', MessageSchema);
