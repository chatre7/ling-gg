const Message = require('../../../src/domain/entities/Message');

const base = {
  messageId: 'msg1',
  groupId: 'group1',
  groupName: 'Test Group',
  userId: 'user1',
  displayName: 'Alice',
  type: 'text',
  text: 'hello',
  timestamp: new Date('2024-01-01T10:00:00Z'),
};

describe('Message', () => {
  test('constructs with all fields', () => {
    const msg = new Message(base);
    expect(msg.messageId).toBe('msg1');
    expect(msg.type).toBe('text');
    expect(msg.text).toBe('hello');
    expect(msg.filePath).toBeNull();
    expect(msg.metadata).toEqual({});
    expect(msg.createdAt).toBeInstanceOf(Date);
  });

  test('converts numeric timestamp to Date', () => {
    const msg = new Message({ ...base, timestamp: 1704067200000 });
    expect(msg.timestamp).toBeInstanceOf(Date);
    expect(msg.timestamp.getFullYear()).toBe(2024);
  });

  test('falls back groupName to groupId when omitted', () => {
    const msg = new Message({ ...base, groupName: undefined });
    expect(msg.groupName).toBe('group1');
  });

  test('falls back displayName to userId when omitted', () => {
    const msg = new Message({ ...base, displayName: undefined });
    expect(msg.displayName).toBe('user1');
  });

  test('isMedia() returns true for image, video, audio, file', () => {
    for (const type of ['image', 'video', 'audio', 'file']) {
      expect(new Message({ ...base, type }).isMedia()).toBe(true);
    }
  });

  test('isMedia() returns false for text, sticker, location', () => {
    for (const type of ['text', 'sticker', 'location']) {
      expect(new Message({ ...base, type }).isMedia()).toBe(false);
    }
  });
});
