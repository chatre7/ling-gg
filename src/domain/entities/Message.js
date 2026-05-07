class Message {
  constructor({ messageId, groupId, groupName, userId, displayName,
                type, text, filePath, metadata, timestamp }) {
    this.messageId = messageId;
    this.groupId = groupId;
    this.groupName = groupName ?? groupId;
    this.userId = userId;
    this.displayName = displayName ?? userId;
    this.type = type;
    this.text = text ?? null;
    this.filePath = filePath ?? null;
    this.metadata = metadata ?? {};
    this.timestamp = timestamp instanceof Date ? timestamp : new Date(timestamp);
    this.createdAt = new Date();
  }

  isMedia() {
    return ['image', 'video', 'audio', 'file'].includes(this.type);
  }
}

module.exports = Message;
