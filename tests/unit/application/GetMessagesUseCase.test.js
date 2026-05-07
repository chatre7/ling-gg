const GetMessagesUseCase = require('../../../src/application/usecases/GetMessagesUseCase');

describe('GetMessagesUseCase', () => {
  let repo, usecase;

  beforeEach(() => {
    repo = {
      findByGroup: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findGroups: jest.fn().mockResolvedValue([]),
    };
    usecase = new GetMessagesUseCase(repo);
  });

  test('passes groupId and filters to repository', async () => {
    await usecase.execute({ groupId: 'g1', date: '2024-01-01', type: 'text', limit: 10, offset: 5 });
    expect(repo.findByGroup).toHaveBeenCalledWith('g1', {
      date: '2024-01-01', type: 'text', limit: 10, offset: 5,
    });
  });

  test('defaults limit=50 and offset=0 when omitted', async () => {
    await usecase.execute({ groupId: 'g1' });
    expect(repo.findByGroup).toHaveBeenCalledWith('g1', {
      date: undefined, type: undefined, limit: 50, offset: 0,
    });
  });

  test('findById delegates to repository', async () => {
    repo.findById.mockResolvedValue({ messageId: 'msg1' });
    const result = await usecase.findById('msg1');
    expect(repo.findById).toHaveBeenCalledWith('msg1');
    expect(result).toEqual({ messageId: 'msg1' });
  });

  test('getGroups delegates to repository', async () => {
    repo.findGroups.mockResolvedValue([{ groupId: 'g1', groupName: 'Team' }]);
    const result = await usecase.getGroups();
    expect(result).toEqual([{ groupId: 'g1', groupName: 'Team' }]);
  });
});
