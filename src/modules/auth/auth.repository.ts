import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { InjectDb, type DrizzleDB } from '@app/database';
import {
  roles,
  permissions,
  rolePermissions,
  userRoles,
  refreshTokens,
  type RefreshToken,
} from './auth.schema';

export interface UserAuthz {
  roles: string[];
  permissions: string[];
}

/** All Drizzle queries for authentication + RBAC live here. */
@Injectable()
export class AuthRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}

  /** Resolves a user's role names and the flattened set of their permissions. */
  async getUserAuthz(userId: string): Promise<UserAuthz> {
    const roleRows = await this.db
      .select({ id: roles.id, name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    if (roleRows.length === 0) {
      return { roles: [], permissions: [] };
    }

    const permRows = await this.db
      .selectDistinct({ name: permissions.name })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        inArray(
          rolePermissions.roleId,
          roleRows.map((r) => r.id),
        ),
      );

    return {
      roles: roleRows.map((r) => r.name),
      permissions: permRows.map((p) => p.name),
    };
  }

  /** Assigns a role (by name) to a user. No-op if already assigned or unknown. */
  async assignRoleByName(userId: string, roleName: string): Promise<boolean> {
    const [role] = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.name, roleName));
    if (!role) {
      return false;
    }
    await this.db
      .insert(userRoles)
      .values({ userId, roleId: role.id })
      .onConflictDoNothing();
    return true;
  }

  // --- refresh tokens ---

  async createRefreshToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.db
      .insert(refreshTokens)
      .values({ userId, tokenHash, expiresAt });
  }

  /** A refresh token row that is unexpired and not revoked, by its hash. */
  async findActiveRefreshToken(
    tokenHash: string,
  ): Promise<RefreshToken | null> {
    const [row] = await this.db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
        ),
      );
    return row ?? null;
  }

  async revokeRefreshToken(id: string, revokedAt: Date): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt })
      .where(eq(refreshTokens.id, id));
  }

  async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt })
      .where(
        and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)),
      );
  }
}
