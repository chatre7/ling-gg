const MongoMessageRepository = require('../../../src/infrastructure/database/mongodb/MongoMessageRepository');

describe('MongoMessageRepository.buildFilter', () => {
  test('uses explicit startDate/endDate date range when provided', () => {
    const repo = new MongoMessageRepository();
    const filter = repo.buildFilter({ groupId: 'g1', type: 'text', startDate: '2026-05-01', endDate: '2026-05-08' });

    expect(filter.groupId).toBe('g1');
    expect(filter.type).toBe('text');
    expect(filter.timestamp.$gte.toISOString()).toBe('2026-05-01T00:00:00.000Z');
    expect(filter.timestamp.$lt.toISOString()).toBe('2026-05-09T00:00:00.000Z');
  });

  test('keeps single date filter behavior', () => {
    const repo = new MongoMessageRepository();
    const filter = repo.buildFilter({ date: '2026-05-08' });

    expect(filter.timestamp.$gte.toISOString()).toBe('2026-05-08T00:00:00.000Z');
    expect(filter.timestamp.$lt.toISOString()).toBe('2026-05-09T00:00:00.000Z');
  });
});
