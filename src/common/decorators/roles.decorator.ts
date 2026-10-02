import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Requires the authenticated user to hold at least ONE of the given roles.
 * Enforced by `RolesGuard`. Example: `@Roles('admin')`.
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
