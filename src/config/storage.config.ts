import { registerAs } from '@nestjs/config';

/**
 * S3-compatible object storage config.
 *
 * ONE driver, many backends — the same settings target AWS S3, Cloudflare R2,
 * Backblaze B2, or a local MinIO container. Only the values change:
 *   - local dev  -> MinIO  (endpoint=http://localhost:9000, forcePathStyle=true)
 *   - staging/prod -> S3 / R2 (endpoint from the provider, path style usually off)
 */
export default registerAs('storage', () => ({
  /** Custom endpoint for S3-compatible providers (MinIO/R2). Empty = real AWS S3. */
  endpoint: process.env.STORAGE_ENDPOINT || undefined,
  region: process.env.STORAGE_REGION ?? 'us-east-1',
  bucket: process.env.STORAGE_BUCKET as string,
  accessKeyId: process.env.STORAGE_ACCESS_KEY_ID as string,
  secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY as string,
  /** Required for MinIO and some S3-compatibles; keep off for real AWS S3. */
  forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === 'true',
  /** Seconds a presigned download URL stays valid. */
  presignExpiresSeconds: parseInt(
    process.env.STORAGE_PRESIGN_EXPIRES ?? '900',
    10,
  ),
  /** Max upload size in bytes enforced by the controller (default 10 MB). */
  maxUploadBytes: parseInt(
    process.env.STORAGE_MAX_UPLOAD_BYTES ?? '10485760',
    10,
  ),
}));
