import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { verifyPassword } from '@app/common/security/password';
import { isUniqueViolation } from '@app/database';
import { UsersService } from '@app/modules/users/users.service';
import authConfig from '@app/config/auth.config';
import { AuthRepository, type UserAuthz } from './auth.repository';
import type { JwtPayload } from './auth.types';
import type { PublicUser } from '@app/modules/users/users.schema';
import type { RegisterDto, LoginDto } from './dto/auth.dto';

export interface AuthTokens {
  tokenType: 'Bearer';
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface AuthResult extends AuthTokens {
  user: PublicUser;
}

/** Default role every self-registered user receives. Seeded by scripts/seed.ts. */
const DEFAULT_ROLE = 'user';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly authRepo: AuthRepository,
    private readonly jwt: JwtService,
    @Inject(authConfig.KEY)
    private readonly config: ConfigType<typeof authConfig>,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    let user: PublicUser;
    try {
      user = await this.users.create({ ...dto });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }
    await this.authRepo.assignRoleByName(user.id, DEFAULT_ROLE);
    const authz = await this.authRepo.getUserAuthz(user.id);
    const tokens = await this.issueTokens(user.id, user.email, authz);
    return { user, ...tokens };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.users.findByEmailForAuth(dto.email);
    // Verify even on a missing user would be ideal to avoid timing leaks, but
    // keep it simple here: a generic message avoids user enumeration.
    if (!user || !(await verifyPassword(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const authz = await this.authRepo.getUserAuthz(user.id);
    const tokens = await this.issueTokens(user.id, user.email, authz);
    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
    return { user: publicUser, ...tokens };
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const tokenHash = this.hashToken(refreshToken);
    const row = await this.authRepo.findActiveRefreshToken(tokenHash);
    if (!row || row.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    // Rotate: revoke the presented token before issuing a new pair.
    await this.authRepo.revokeRefreshToken(row.id, new Date());
    const user = await this.users.findOne(row.userId);
    const authz = await this.authRepo.getUserAuthz(user.id);
    return this.issueTokens(user.id, user.email, authz);
  }

  async logout(userId: string): Promise<{ success: true }> {
    await this.authRepo.revokeAllForUser(userId, new Date());
    return { success: true };
  }

  async getProfile(userId: string): Promise<PublicUser & UserAuthz> {
    const user = await this.users.findOne(userId);
    const authz = await this.authRepo.getUserAuthz(userId);
    return { ...user, ...authz };
  }

  async assignRole(
    userId: string,
    role: string,
  ): Promise<{ success: boolean }> {
    // Ensure the target user exists (throws NotFound otherwise).
    await this.users.findOne(userId);
    const assigned = await this.authRepo.assignRoleByName(userId, role);
    return { success: assigned };
  }

  // --- internals ---

  private async issueTokens(
    userId: string,
    email: string,
    authz: UserAuthz,
  ): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: userId,
      email,
      roles: authz.roles,
      permissions: authz.permissions,
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.accessSecret,
      // jsonwebtoken accepts the '15m'/'7d' string form at runtime; its TS type
      // is a narrow template literal, so widen through the config string.
      expiresIn: this.config.accessTtl as unknown as number,
    });

    const refreshToken = randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + parseDurationMs(this.config.refreshTtl),
    );
    await this.authRepo.createRefreshToken(
      userId,
      this.hashToken(refreshToken),
      expiresAt,
    );

    return {
      tokenType: 'Bearer',
      accessToken,
      refreshToken,
      expiresIn: this.config.accessTtl,
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

/** Parses '900' | '15m' | '24h' | '7d' into milliseconds. */
function parseDurationMs(ttl: string): number {
  const match = /^(\d+)([smhd]?)$/.exec(ttl.trim());
  if (!match) {
    throw new Error(`Invalid duration: ${ttl}`);
  }
  const value = parseInt(match[1], 10);
  const unitMs: Record<string, number> = {
    '': 1000,
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * unitMs[match[2]];
}
