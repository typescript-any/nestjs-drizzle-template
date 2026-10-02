import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { FilesService } from './files.service';
import { FilesRepository } from './files.repository';
import { StorageService } from '@app/storage';

describe('FilesService', () => {
  let service: FilesService;
  const repo = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    remove: jest.fn(),
  };
  const storage = {
    put: jest.fn(),
    getDownloadUrl: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        FilesService,
        { provide: FilesRepository, useValue: repo },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = moduleRef.get(FilesService);
  });

  it('stores bytes then records metadata with a sha256 checksum', async () => {
    const buffer = Buffer.from('hello');
    const expected = createHash('sha256').update(buffer).digest('hex');
    storage.put.mockResolvedValue({ key: 'k/1.txt', bucket: 'b', size: 5 });
    repo.create.mockImplementation((row) => ({ id: 'f1', ...row }));

    const result = await service.upload({
      buffer,
      originalName: 'hello.txt',
      mimeType: 'text/plain',
    });

    expect(storage.put).toHaveBeenCalledWith({
      body: buffer,
      contentType: 'text/plain',
      originalName: 'hello.txt',
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'k/1.txt', checksum: expected, size: 5 }),
    );
    expect(result).toMatchObject({ id: 'f1' });
  });

  it('returns a presigned url for an existing file', async () => {
    repo.findById.mockResolvedValue({ id: 'f1', key: 'k/1.txt' });
    storage.getDownloadUrl.mockResolvedValue({
      url: 'https://signed',
      expiresInSeconds: 900,
    });

    await expect(service.getDownload('f1')).resolves.toMatchObject({
      url: 'https://signed',
      expiresInSeconds: 900,
    });
  });

  it('throws NotFound when downloading a missing file', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.getDownload('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('deletes from storage and the metadata row', async () => {
    repo.findById.mockResolvedValue({ id: 'f1', key: 'k/1.txt' });
    repo.remove.mockResolvedValue({ id: 'f1' });

    await expect(service.remove('f1')).resolves.toEqual({ id: 'f1' });
    expect(storage.delete).toHaveBeenCalledWith('k/1.txt');
    expect(repo.remove).toHaveBeenCalledWith('f1');
  });
});
