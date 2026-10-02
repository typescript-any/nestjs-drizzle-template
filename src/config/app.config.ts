import { registerAs } from '@nestjs/config';

/**
 * Parses CORS_ORIGINS into what `app.enableCors({ origin })` expects:
 *   unset or '*'  -> true  (reflect any origin)
 *   'a.com,b.com' -> ['a.com', 'b.com']
 */
function parseCorsOrigins(raw?: string): true | string[] {
  if (!raw || raw.trim() === '*') {
    return true;
  }
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

/**
 * Swagger is on by default everywhere EXCEPT production. Set SWAGGER_ENABLED
 * explicitly (true/false) to override — e.g. expose docs on staging, or keep
 * them off in a non-prod env.
 */
function resolveSwaggerEnabled(env: string): boolean {
  if (process.env.SWAGGER_ENABLED === 'true') return true;
  if (process.env.SWAGGER_ENABLED === 'false') return false;
  return env !== 'production';
}

export default registerAs('app', () => {
  const env = process.env.NODE_ENV ?? 'development';
  return {
    env,
    port: parseInt(process.env.PORT ?? '3000', 10),
    globalPrefix: 'api',
    swaggerEnabled: resolveSwaggerEnabled(env),
    cors: {
      origin: parseCorsOrigins(process.env.CORS_ORIGINS),
      credentials: process.env.CORS_CREDENTIALS === 'true',
    },
    throttle: {
      ttlMs: parseInt(process.env.THROTTLE_TTL ?? '60000', 10),
      limit: parseInt(process.env.THROTTLE_LIMIT ?? '100', 10),
    },
  };
});
