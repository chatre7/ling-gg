const Message = require('../../domain/entities/Message');

class SaveMessageUseCase {
  constructor(messageRepository, lineApiClient, fileStorage) {
    this.messageRepository = messageRepository;
    this.lineApiClient = lineApiClient;
    this.fileStorage = fileStorage;
  }

  async execute(lineEvent) {
    const { message, source, timestamp } = lineEvent;
    const { groupId, userId } = source;

    const [profileResult, groupResult] = await Promise.allSettled([
      this.lineApiClient.getGroupMemberProfile(groupId, userId),
      this.lineApiClient.getGroupSummary(groupId),
    ]);

    const displayName = profileResult.status === 'fulfilled'
      ? profileResult.value.displayName : userId;
    const groupName = groupResult.status === 'fulfilled'
      ? groupResult.value.groupName : groupId;

    let text = null;
    let filePath = null;
    const replyMetadata = {};
    if (message.quotedMessageId) replyMetadata.quotedMessageId = message.quotedMessageId;
    if (message.quoteToken) replyMetadata.quoteToken = message.quoteToken;
    let metadata = { ...replyMetadata };

    if (message.type === 'text') {
      text = message.text;
    } else if (['image', 'video', 'audio', 'file'].includes(message.type)) {
      try {
        const buffer = await this.lineApiClient.downloadMessageContent(message.id);
        filePath = await this.fileStorage.save(buffer, groupId, message.id, message.type);
      } catch (_) { /* filePath stays null */ }
      if (message.type === 'file') {
        metadata = { ...replyMetadata, fileName: message.fileName, fileSize: message.fileSize };
      }
    } else if (message.type === 'sticker') {
      metadata = { ...replyMetadata, packageId: message.packageId, stickerId: message.stickerId };
      try {
        const buffer = await this.lineApiClient.downloadStickerContent(message.stickerId);
        filePath = await this.fileStorage.save(buffer, groupId, message.id, message.type);
      } catch (_) { /* filePath stays null */ }
    } else if (message.type === 'location') {
      metadata = {
        ...replyMetadata,
        title: message.title,
        address: message.address,
        latitude: message.latitude,
        longitude: message.longitude,
      };
    }

    const msg = new Message({
      messageId: message.id,
      groupId,
      groupName,
      userId,
      displayName,
      type: message.type,
      text,
      filePath,
      metadata,
      timestamp: new Date(timestamp),
    });

    await this.messageRepository.save(msg);
    return msg;
  }
}

module.exports = SaveMessageUseCase;
