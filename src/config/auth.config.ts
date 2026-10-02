import { registerAs } from '@nestjs/config';

/**
 * Auth/JWT config. Secrets are validated as required at boot (see env.validation)
 * so the app never starts with a weak or missing signing key.
 */
export default registerAs('auth', () => ({
  accessSecret: process.env.JWT_ACCESS_SECRET as string,
  refreshSecret: process.env.JWT_REFRESH_SECRET as string,
  /** e.g. '15m' — short-lived so stale roles/permissions self-correct quickly. */
  accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  /** e.g. '7d' — refresh tokens are stored hashed and rotated on every use. */
  refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
}));
