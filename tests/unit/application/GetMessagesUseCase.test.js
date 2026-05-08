const GetMessagesUseCase = require('../../../src/application/usecases/GetMessagesUseCase');

describe('GetMessagesUseCase', () => {
  let repo, usecase;

  beforeEach(() => {
    repo = {
      findByGroup: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findGroups: jest.fn().mockResolvedValue([]),
      deleteByFilter: jest.fn().mockResolvedValue({ deletedCount: 0 }),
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

  test('enriches messages with quotedMessage preview when quotedMessageId exists', async () => {
    repo.findByGroup.mockResolvedValue([
      {
        messageId: 'reply1',
        type: 'text',
        text: 'ตอบกลับ',
        metadata: { quotedMessageId: 'orig1' },
      },
    ]);
    const timestamp = new Date('2024-01-01T00:00:00Z');
    repo.findById.mockResolvedValue({
      messageId: 'orig1',
      displayName: 'Alice',
      type: 'text',
      text: 'ข้อความต้นทาง',
      filePath: null,
      metadata: {},
      timestamp,
    });

    const result = await usecase.execute({ limit: 10 });

    expect(repo.findById).toHaveBeenCalledWith('orig1');
    expect(result[0].metadata.quotedMessage).toEqual({
      messageId: 'orig1',
      displayName: 'Alice',
      type: 'text',
      text: 'ข้อความต้นทาง',
      filePath: null,
      metadata: {},
      timestamp,
    });
  });

  test('keeps quotedMessageId when quoted message is missing', async () => {
    repo.findByGroup.mockResolvedValue([
      { messageId: 'reply1', type: 'text', text: 'ตอบกลับ', metadata: { quotedMessageId: 'missing' } },
    ]);
    repo.findById.mockResolvedValue(null);

    const result = await usecase.execute({ limit: 10 });

    expect(result[0].metadata).toEqual({ quotedMessageId: 'missing' });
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

  test('deleteMessages delegates filters to repository', async () => {
    repo.deleteByFilter.mockResolvedValue({ deletedCount: 2 });
    const result = await usecase.deleteMessages({ groupId: 'g1', date: '2024-01-01', type: 'text' });
    expect(repo.deleteByFilter).toHaveBeenCalledWith({ groupId: 'g1', date: '2024-01-01', type: 'text' });
    expect(result).toEqual({ deletedCount: 2 });
  });
});
