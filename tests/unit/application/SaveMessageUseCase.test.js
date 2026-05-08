const SaveMessageUseCase = require('../../../src/application/usecases/SaveMessageUseCase');
const Message = require('../../../src/domain/entities/Message');

describe('SaveMessageUseCase', () => {
  let repo, lineApiClient, fileStorage, usecase;

  beforeEach(() => {
    repo = { save: jest.fn() };
    lineApiClient = {
      getGroupMemberProfile: jest.fn().mockResolvedValue({ displayName: 'Alice' }),
      getGroupSummary: jest.fn().mockResolvedValue({ groupName: 'Test Group' }),
      downloadMessageContent: jest.fn().mockResolvedValue(Buffer.from('data')),
      downloadStickerContent: jest.fn().mockResolvedValue(Buffer.from('sticker-png')),
    };
    fileStorage = {
      save: jest.fn().mockResolvedValue('/uploads/group1/2024-01-01/msg1.jpg'),
    };
    usecase = new SaveMessageUseCase(repo, lineApiClient, fileStorage);
  });

  const makeEvent = (msgOverrides = {}) => ({
    type: 'message',
    timestamp: 1704067200000,
    source: { type: 'group', groupId: 'group1', userId: 'user1' },
    message: { id: 'msg1', type: 'text', text: 'hello', ...msgOverrides },
  });

  test('saves text message to repository', async () => {
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'text', text: 'hello', filePath: null })
    );
  });

  test('stores LINE quote/reply metadata for text messages', async () => {
    await usecase.execute(makeEvent({
      quotedMessageId: 'original-message-id',
      quoteToken: 'quote-token-123',
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'text',
        metadata: {
          quotedMessageId: 'original-message-id',
          quoteToken: 'quote-token-123',
        },
      })
    );
  });

  test('uses displayName and groupName from LINE API', async () => {
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Alice', groupName: 'Test Group' })
    );
  });

  test('falls back to userId when profile fetch fails', async () => {
    lineApiClient.getGroupMemberProfile.mockRejectedValue(new Error('API error'));
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'user1' })
    );
  });

  test('falls back to groupId when group fetch fails', async () => {
    lineApiClient.getGroupSummary.mockRejectedValue(new Error('API error'));
    await usecase.execute(makeEvent());
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ groupName: 'group1' })
    );
  });

  test('downloads media and stores filePath', async () => {
    await usecase.execute(makeEvent({ id: 'msg1', type: 'image' }));
    expect(lineApiClient.downloadMessageContent).toHaveBeenCalledWith('msg1');
    expect(fileStorage.save).toHaveBeenCalledWith(
      expect.any(Buffer), 'group1', 'msg1', 'image'
    );
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ filePath: '/uploads/group1/2024-01-01/msg1.jpg' })
    );
  });

  test('sets filePath=null when media download fails', async () => {
    lineApiClient.downloadMessageContent.mockRejectedValue(new Error('network'));
    await usecase.execute(makeEvent({ id: 'msg1', type: 'image' }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ filePath: null })
    );
  });

  test('saves sticker metadata', async () => {
    await usecase.execute(makeEvent({
      type: 'sticker', packageId: 'pkg1', stickerId: 'stk1', quotedMessageId: 'msg0', quoteToken: 'qt0',
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: {
        packageId: 'pkg1', stickerId: 'stk1', quotedMessageId: 'msg0', quoteToken: 'qt0',
      } })
    );
  });

  test('downloads sticker image and stores local filePath', async () => {
    fileStorage.save.mockResolvedValue('/uploads/group1/2024-01-01/msg1.png');
    await usecase.execute(makeEvent({ type: 'sticker', packageId: '11537', stickerId: '52002739' }));
    expect(lineApiClient.downloadStickerContent).toHaveBeenCalledWith('52002739');
    expect(fileStorage.save).toHaveBeenCalledWith(
      Buffer.from('sticker-png'), 'group1', 'msg1', 'sticker'
    );
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'sticker',
        filePath: '/uploads/group1/2024-01-01/msg1.png',
        metadata: { packageId: '11537', stickerId: '52002739' },
      })
    );
  });

  test('keeps sticker metadata when sticker download fails', async () => {
    lineApiClient.downloadStickerContent.mockRejectedValue(new Error('cdn'));
    await usecase.execute(makeEvent({ type: 'sticker', packageId: '11537', stickerId: '52002739' }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'sticker',
        filePath: null,
        metadata: { packageId: '11537', stickerId: '52002739' },
      })
    );
  });

  test('saves location metadata', async () => {
    await usecase.execute(makeEvent({
      type: 'location',
      title: 'Home', address: '123 St',
      latitude: 13.75, longitude: 100.5,
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: { title: 'Home', address: '123 St', latitude: 13.75, longitude: 100.5 },
      })
    );
  });

  test('saves file metadata', async () => {
    await usecase.execute(makeEvent({
      type: 'file', fileName: 'report.pdf', fileSize: 1024,
    }));
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { fileName: 'report.pdf', fileSize: 1024 } })
    );
  });

  test('returns a Message instance', async () => {
    const result = await usecase.execute(makeEvent());
    expect(result).toBeInstanceOf(Message);
  });
});
