import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
// @nestjs/jwt v12 is ESM-only; under the CommonJS Jest runtime we stub it so the
// real module (and its ESM `jsonwebtoken` import) is never evaluated. We inject a
// fake JwtService anyway, so the stub class just serves as the DI token.
jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AuthRepository } from './auth.repository';
import { UsersService } from '@app/modules/users/users.service';
import authConfig from '@app/config/auth.config';
import { hashPassword } from '@app/common/security/password';

describe('AuthService', () => {
  let service: AuthService;
  const users = {
    create: jest.fn(),
    findByEmailForAuth: jest.fn(),
    findOne: jest.fn(),
  };
  const authRepo = {
    assignRoleByName: jest.fn(),
    getUserAuthz: jest.fn(),
    createRefreshToken: jest.fn(),
    findActiveRefreshToken: jest.fn(),
    revokeRefreshToken: jest.fn(),
    revokeAllForUser: jest.fn(),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('access.jwt.token') };

  beforeEach(async () => {
    jest.clearAllMocks();
    authRepo.getUserAuthz.mockResolvedValue({
      roles: ['user'],
      permissions: [],
    });
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: AuthRepository, useValue: authRepo },
        { provide: JwtService, useValue: jwt },
        {
          provide: authConfig.KEY,
          useValue: {
            accessSecret: 'x'.repeat(32),
            refreshSecret: 'y'.repeat(32),
            accessTtl: '15m',
            refreshTtl: '7d',
          },
        },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  it('rejects login with wrong password and never leaks which part failed', async () => {
    users.findByEmailForAuth.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      passwordHash: await hashPassword('right-password'),
    });
    await expect(
      service.login({ email: 'a@b.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects login for an unknown user', async () => {
    users.findByEmailForAuth.mockResolvedValue(null);
    await expect(
      service.login({ email: 'ghost@b.com', password: 'whatever' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('issues tokens on valid login and omits the password hash', async () => {
    users.findByEmailForAuth.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'A',
      passwordHash: await hashPassword('right-password'),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const result = await service.login({
      email: 'a@b.com',
      password: 'right-password',
    });
    expect(result.accessToken).toBe('access.jwt.token');
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(result.tokenType).toBe('Bearer');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(authRepo.createRefreshToken).toHaveBeenCalled();
  });

  it('rotates on refresh: revokes the presented token, issues a new pair', async () => {
    authRepo.findActiveRefreshToken.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      expiresAt: new Date(Date.now() + 60_000),
    });
    users.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com' });

    const result = await service.refresh('raw-refresh-token');

    expect(authRepo.revokeRefreshToken).toHaveBeenCalledWith(
      'rt1',
      expect.any(Date),
    );
    expect(authRepo.createRefreshToken).toHaveBeenCalled();
    expect(result.accessToken).toBe('access.jwt.token');
  });

  it('rejects an expired refresh token', async () => {
    authRepo.findActiveRefreshToken.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(service.refresh('stale')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an unknown refresh token', async () => {
    authRepo.findActiveRefreshToken.mockResolvedValue(null);
    await expect(service.refresh('nope')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
