import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Requires the authenticated user to hold ALL of the given permissions.
 * Enforced by `PermissionsGuard`. Example: `@RequirePermissions('files:delete')`.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
