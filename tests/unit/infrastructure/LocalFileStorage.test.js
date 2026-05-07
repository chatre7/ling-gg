const path = require('path');
const fs = require('fs');
const os = require('os');
const LocalFileStorage = require('../../../src/infrastructure/storage/LocalFileStorage');

describe('LocalFileStorage', () => {
  let tmpDir, storage;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'line-test-'));
    storage = new LocalFileStorage(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('saves buffer and returns the file path', async () => {
    const buffer = Buffer.from('image-data');
    const filePath = await storage.save(buffer, 'group1', 'msg1', 'image');
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.readFileSync(filePath)).toEqual(buffer);
  });

  test('path contains groupId and messageId', async () => {
    const filePath = await storage.save(Buffer.from('x'), 'mygroup', 'abc123', 'image');
    expect(filePath).toContain('mygroup');
    expect(filePath).toContain('abc123');
  });

  test('creates nested directories that do not yet exist', async () => {
    const filePath = await storage.save(Buffer.from('x'), 'new-group', 'msg2', 'video');
    expect(fs.existsSync(filePath)).toBe(true);
  });

  test('uses correct extension for each message type', async () => {
    const cases = [['image', 'jpg'], ['video', 'mp4'], ['audio', 'm4a'], ['file', 'bin']];
    for (const [type, ext] of cases) {
      const filePath = await storage.save(Buffer.from('x'), 'g', `msg-${type}`, type);
      expect(filePath).toMatch(new RegExp(`\\.${ext}$`));
    }
  });
});
