const mongoose = require('mongoose');
const MongoMessageRepository = require('../../src/infrastructure/database/mongodb/MongoMessageRepository');
const Message = require('../../src/domain/entities/Message');

const TEST_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/line-logger-test';

const build = (overrides = {}) => new Message({
  messageId: 'msg1',
  groupId: 'group1',
  groupName: 'Test Group',
  userId: 'user1',
  displayName: 'Alice',
  type: 'text',
  text: 'hello',
  timestamp: new Date('2024-01-01T10:00:00Z'),
  ...overrides,
});

describe('MongoMessageRepository', () => {
  let repo;

  beforeAll(async () => {
    await mongoose.connect(TEST_URI);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await mongoose.connection.collection('messages').deleteMany({});
    repo = new MongoMessageRepository();
  });

  test('save() stores and findById() retrieves message', async () => {
    await repo.save(build());
    const found = await repo.findById('msg1');
    expect(found.messageId).toBe('msg1');
    expect(found.text).toBe('hello');
    expect(found).toBeInstanceOf(Message);
  });

  test('save() is idempotent — duplicate messageId does not throw', async () => {
    await repo.save(build());
    await expect(repo.save(build())).resolves.not.toThrow();
  });

  test('findById() returns null for unknown messageId', async () => {
    expect(await repo.findById('unknown')).toBeNull();
  });

  test('findByGroup() filters by groupId', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1' }));
    await repo.save(build({ messageId: 'm2', groupId: 'g2' }));
    const results = await repo.findByGroup('g1', { limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].groupId).toBe('g1');
  });

  test('findByGroup() returns all groups when groupId is omitted', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1', timestamp: new Date('2024-01-01T10:00:00Z') }));
    await repo.save(build({ messageId: 'm2', groupId: 'g2', timestamp: new Date('2024-01-02T10:00:00Z') }));
    const results = await repo.findByGroup(undefined, { limit: 50, offset: 0 });
    expect(results).toHaveLength(2);
    expect(results.map(r => r.messageId)).toEqual(['m2', 'm1']);
  });

  test('findByGroup() filters by type', async () => {
    await repo.save(build({ messageId: 'm1', type: 'text' }));
    await repo.save(build({ messageId: 'm2', type: 'image' }));
    const results = await repo.findByGroup('group1', { type: 'text', limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].type).toBe('text');
  });

  test('findByGroup() filters by date', async () => {
    await repo.save(build({ messageId: 'm1', timestamp: new Date('2024-01-01T10:00:00Z') }));
    await repo.save(build({ messageId: 'm2', timestamp: new Date('2024-01-02T10:00:00Z') }));
    const results = await repo.findByGroup('group1', { date: '2024-01-01', limit: 50, offset: 0 });
    expect(results).toHaveLength(1);
    expect(results[0].messageId).toBe('m1');
  });

  test('findByGroup() paginates with limit and offset', async () => {
    for (let i = 1; i <= 5; i++) {
      await repo.save(build({ messageId: `m${i}`, timestamp: new Date(`2024-01-0${i}T10:00:00Z`) }));
    }
    const results = await repo.findByGroup('group1', { limit: 2, offset: 1 });
    expect(results).toHaveLength(2);
  });

  test('findGroups() returns distinct groups', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1', groupName: 'Group A' }));
    await repo.save(build({ messageId: 'm2', groupId: 'g1', groupName: 'Group A' }));
    await repo.save(build({ messageId: 'm3', groupId: 'g2', groupName: 'Group B' }));
    const groups = await repo.findGroups();
    expect(groups).toHaveLength(2);
    expect(groups.map(g => g.groupId).sort()).toEqual(['g1', 'g2']);
  });

  test('deleteByFilter() deletes only matching date/type/group messages', async () => {
    await repo.save(build({ messageId: 'm1', groupId: 'g1', type: 'text', timestamp: new Date('2024-01-01T10:00:00Z') }));
    await repo.save(build({ messageId: 'm2', groupId: 'g1', type: 'image', timestamp: new Date('2024-01-01T11:00:00Z') }));
    await repo.save(build({ messageId: 'm3', groupId: 'g2', type: 'text', timestamp: new Date('2024-01-01T12:00:00Z') }));
    const result = await repo.deleteByFilter({ groupId: 'g1', date: '2024-01-01', type: 'text' });
    expect(result.deletedCount).toBe(1);
    const remaining = await repo.findByGroup(undefined, { limit: 50, offset: 0 });
    expect(remaining.map(m => m.messageId).sort()).toEqual(['m2', 'm3']);
  });
});
