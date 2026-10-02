import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersRepository } from './users.repository';

describe('UsersService', () => {
  let service: UsersService;
  const repo = {
    createWithProfile: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [UsersService, { provide: UsersRepository, useValue: repo }],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('creates a user', async () => {
    repo.createWithProfile.mockResolvedValue({ id: 'u1', email: 'a@b.com' });
    await expect(
      service.create({ email: 'a@b.com', name: 'A', password: 'password123' }),
    ).resolves.toMatchObject({ id: 'u1' });
  });

  it('maps a unique violation to ConflictException', async () => {
    repo.createWithProfile.mockRejectedValue({ code: '23505' });
    await expect(
      service.create({ email: 'a@b.com', name: 'A', password: 'password123' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws NotFound when the user is missing', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
