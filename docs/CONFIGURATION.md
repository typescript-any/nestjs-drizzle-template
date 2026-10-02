# Configuration

All configuration comes from environment variables, validated **once at boot** by a Zod schema in [`config/env.validation.ts`](../src/config/env.validation.ts). **If any value is missing or invalid, the app refuses to start** and prints the offending keys. Typed, namespaced access is provided via `registerAs` in [`config/`](../src/config) (`app`, `database`, `storage`, `auth`).

Copy `.env.example` → `.env` to start. Add a var in **both** `.env.example` and `env.validation.ts`.

## App

| Var               | Type                                     | Default                         | Req | Purpose                                                                              |
| ----------------- | ---------------------------------------- | ------------------------------- | --- | ------------------------------------------------------------------------------------ |
| `NODE_ENV`        | `development\|test\|production`          | `development`                   | no  | Runtime mode.                                                                        |
| `PORT`            | number (1–65535)                         | `3000`                          | no  | HTTP port.                                                                           |
| `LOG_LEVEL`       | `fatal\|error\|warn\|info\|debug\|trace` | `info`                          | no  | pino log level.                                                                      |
| `SWAGGER_ENABLED` | `true\|false`                            | _(on in non-prod, off in prod)_ | no  | Force Swagger UI at `/docs` on or off. Unset = enabled unless `NODE_ENV=production`. |

## Database

| Var                 | Type        | Default | Req     | Purpose                     |
| ------------------- | ----------- | ------- | ------- | --------------------------- |
| `DATABASE_URL`      | string      | —       | **yes** | Postgres connection string. |
| `DATABASE_POOL_MAX` | number (≥1) | `10`    | no      | `pg` Pool max connections.  |

## Object storage (S3-compatible)

| Var                         | Type             | Default            | Req     | Purpose                                                |
| --------------------------- | ---------------- | ------------------ | ------- | ------------------------------------------------------ |
| `STORAGE_ENDPOINT`          | URL              | _(unset)_          | no      | Custom endpoint for MinIO/R2. **Unset = real AWS S3.** |
| `STORAGE_REGION`            | string           | `us-east-1`        | no      | S3 region.                                             |
| `STORAGE_BUCKET`            | string           | —                  | **yes** | Bucket name.                                           |
| `STORAGE_ACCESS_KEY_ID`     | string           | —                  | **yes** | Access key.                                            |
| `STORAGE_SECRET_ACCESS_KEY` | string           | —                  | **yes** | Secret key.                                            |
| `STORAGE_FORCE_PATH_STYLE`  | `true\|false`    | `false`            | no      | `true` for MinIO; `false` for AWS S3 / R2.             |
| `STORAGE_PRESIGN_EXPIRES`   | number (sec, ≥1) | `900`              | no      | Presigned download URL lifetime.                       |
| `STORAGE_MAX_UPLOAD_BYTES`  | number (≥1)      | `10485760` (10 MB) | no      | Max upload size.                                       |

See [STORAGE.md](STORAGE.md) for per-backend values.

## Auth / JWT

| Var                  | Type                        | Default | Req     | Purpose                   |
| -------------------- | --------------------------- | ------- | ------- | ------------------------- |
| `JWT_ACCESS_SECRET`  | string (≥32)                | —       | **yes** | Access-token signing key. |
| `JWT_REFRESH_SECRET` | string (≥32)                | —       | **yes** | Refresh-token secret.     |
| `JWT_ACCESS_TTL`     | duration (`15m`,`1h`,`900`) | `15m`   | no      | Access-token lifetime.    |
| `JWT_REFRESH_TTL`    | duration                    | `7d`    | no      | Refresh-token lifetime.   |

> **Generate real secrets:** `openssl rand -hex 32`. The schema rejects secrets shorter than 32 chars. Durations accept a plain number (seconds) or a `s`/`m`/`h`/`d` suffix.

## CORS & rate limiting

| Var                | Type            | Default                 | Req | Purpose                                                   |
| ------------------ | --------------- | ----------------------- | --- | --------------------------------------------------------- |
| `CORS_ORIGINS`     | string          | _(unset = reflect any)_ | no  | Comma-separated allowlist, or `*` / unset for any origin. |
| `CORS_CREDENTIALS` | `true\|false`   | `false`                 | no  | Allow credentialed CORS requests.                         |
| `THROTTLE_TTL`     | number (ms, ≥1) | `60000`                 | no  | Rate-limit window.                                        |
| `THROTTLE_LIMIT`   | number (≥1)     | `100`                   | no  | Max requests per window per IP.                           |

## Seed (not validated at boot — used by `pnpm db:seed`)

| Var              | Default             | Purpose                                                 |
| ---------------- | ------------------- | ------------------------------------------------------- |
| `ADMIN_EMAIL`    | `admin@example.com` | Seeded admin email.                                     |
| `ADMIN_PASSWORD` | `admin12345`        | Seeded admin password. **Change before non-local use.** |

## How it's wired

- `config/env.validation.ts` — the Zod schema + `validate()` passed to `ConfigModule.forRoot`. Fail-fast at boot.
- `config/app.config.ts`, `database.config.ts`, `storage.config.ts`, `auth.config.ts` — `registerAs` namespaces consumed via `ConfigType<typeof xConfig>`.

> When injecting a config namespace into a **decorated** constructor, import its type with `import type { ConfigType }` (`isolatedModules` requirement — see [AGENTS.md](../AGENTS.md) §8).
