import { z } from 'zod';

/**
 * Validated at boot; the app refuses to start on a bad environment.
 *
 * Zod is the single validation library across the codebase (DTOs + env), so
 * there is one mental model and one dependency. `z.coerce` turns the string
 * values that come from `process.env` into numbers before validating.
 */
const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).default(10),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),

  // Swagger: unset = on in non-prod / off in prod; set to force either way.
  SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),

  // --- CORS + rate limiting ---
  CORS_ORIGINS: z.string().optional(),
  CORS_CREDENTIALS: z.enum(['true', 'false']).default('false'),
  THROTTLE_TTL: z.coerce.number().int().min(1).default(60000),
  THROTTLE_LIMIT: z.coerce.number().int().min(1).default(100),

  // --- Object storage (S3-compatible: AWS S3 / Cloudflare R2 / MinIO) ---
  STORAGE_ENDPOINT: z.string().url().optional(),
  STORAGE_REGION: z.string().default('us-east-1'),
  STORAGE_BUCKET: z.string().min(1),
  STORAGE_ACCESS_KEY_ID: z.string().min(1),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
  STORAGE_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
  STORAGE_PRESIGN_EXPIRES: z.coerce.number().int().min(1).default(900),
  STORAGE_MAX_UPLOAD_BYTES: z.coerce.number().int().min(1).default(10485760),

  // --- Auth / JWT (secrets required; min length guards against weak keys) ---
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
});

export type EnvironmentVariables = z.infer<typeof envSchema>;

export function validate(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
      )
      .join('\n');
    throw new Error(`Invalid environment:\n${issues}`);
  }
  return result.data;
}
