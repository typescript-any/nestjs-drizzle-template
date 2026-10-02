# File Storage

One S3-compatible driver backs all object storage. Code: [`storage/storage.service.ts`](../src/storage/storage.service.ts) (the only file importing the AWS SDK) and the [`modules/files`](../src/modules/files) feature module.

## One driver, many backends

`StorageService` uses `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`. AWS S3, Cloudflare R2, Backblaze B2, and local MinIO all speak the S3 API — only **config** changes:

| Backend       | `STORAGE_ENDPOINT`                        | `STORAGE_FORCE_PATH_STYLE` |
| ------------- | ----------------------------------------- | -------------------------- |
| AWS S3        | _(unset)_                                 | `false`                    |
| Cloudflare R2 | `https://<acct>.r2.cloudflarestorage.com` | `false`                    |
| MinIO (local) | `http://localhost:9000`                   | `true`                     |

Credentials come from `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY`, bucket from `STORAGE_BUCKET`, region from `STORAGE_REGION`. See [CONFIGURATION.md](CONFIGURATION.md).

`StorageService` API: `put({ body, contentType, originalName, prefix? })`, `getDownloadUrl(key)` → `{ url, expiresInSeconds }`, `delete(key)`. The client is constructed once from config; nothing else in the app imports the SDK.

## The files module

`files` table (`modules/files/files.schema.ts`): `id`, `key`, `bucket`, `originalName`, `mimeType`, `size`, `checksum` (sha256), `uploadedBy`, `createdAt`.

Flow:

- **Upload** — `POST /api/v1/files` (multipart, field `file`). Buffered in memory (not disk) by Multer, capped at `STORAGE_MAX_UPLOAD_BYTES`. The service computes a sha256 checksum, streams the bytes to the bucket under an **opaque `uuid` key** (extension preserved), and records the metadata row.
- **Download** — `GET /api/v1/files/:id/download` returns a **presigned URL** (expires after `STORAGE_PRESIGN_EXPIRES` seconds) so the client fetches bytes **directly** from storage, not through the API.
- **Metadata / list / delete** — `GET /:id`, `GET /`, `DELETE /:id` (`DELETE` requires the `files:delete` permission; delete removes the object **and** the row).

Upload records the uploader via `@CurrentUser()` → `uploadedBy`.

The upload size cap is wired through `MulterModule.registerAsync` reading `storage.config` in `files.module.ts`.

## Local dev with MinIO

`docker compose up -d` starts MinIO plus a one-shot `minio-init` container that creates the `app-files` bucket. MinIO console: `http://localhost:9001` (`minioadmin` / `minioadmin`). The app points at `http://minio:9000` inside the compose network, `http://localhost:9000` from the host.

> **Presigned-URL note:** a presigned URL embeds the endpoint the app was configured with. If the app runs in a container pointing at `minio:9000`, that host isn't resolvable from your browser. For host-reachable download URLs in local dev, run the app on the host (or set `STORAGE_ENDPOINT` to a host-reachable address).

### If you can't pull the MinIO image

Some networks/registries block the `minio/*` images. Alternatives:

- Point at **real S3 or R2** — set `STORAGE_ENDPOINT` (unset for AWS), real credentials, `STORAGE_FORCE_PATH_STYLE=false`, and a real bucket.
- Use another S3-compatible image (e.g. LocalStack S3, Adobe S3Mock) — set `STORAGE_ENDPOINT`/`STORAGE_FORCE_PATH_STYLE` to match and create the bucket.

The application code is unchanged in every case — only env differs.

## Production checklist

- Real bucket + scoped IAM credentials (least privilege: get/put/delete on the one bucket).
- `STORAGE_FORCE_PATH_STYLE=false` for AWS S3 / R2.
- Tune `STORAGE_MAX_UPLOAD_BYTES` and `STORAGE_PRESIGN_EXPIRES` for your use case.
- Consider virus scanning / content-type allowlists before accepting uploads (not included — app-specific).

## See also

[CONFIGURATION.md](CONFIGURATION.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [ADDING-A-MODULE.md](ADDING-A-MODULE.md)
