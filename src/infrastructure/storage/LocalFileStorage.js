const path = require('path');
const fs = require('fs');

const EXT = { image: 'jpg', video: 'mp4', audio: 'm4a', file: 'bin', sticker: 'png' };

class LocalFileStorage {
  constructor(uploadDir) {
    this.uploadDir = uploadDir;
  }

  async save(buffer, groupId, messageId, messageType) {
    const date = new Date().toISOString().slice(0, 10);
    const ext = EXT[messageType] || 'bin';
    const dir = path.join(this.uploadDir, groupId, date);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${messageId}.${ext}`);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }
}

module.exports = LocalFileStorage;
