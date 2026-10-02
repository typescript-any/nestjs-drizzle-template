# NestJS + Drizzle ORM — Modular Monolith Template

A batteries-included NestJS 11 backend template: **Drizzle ORM** on **PostgreSQL**, **Zod** as the single validation library, **JWT auth with RBAC**, **S3-compatible file storage**, rate limiting, CORS, structured logging, health checks, Swagger, Docker, and CI — wired together around clean, vertical module boundaries.

Everything below is built-in and working out of the box. Clone it, point it at Postgres + an S3-compatible bucket, seed, and you have a secured API.

## What's included

| Concern           | Choice                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| Framework         | NestJS 11                                                                 |
| ORM               | Drizzle ORM `0.45.x` + `drizzle-kit`                                      |
| Driver            | `pg` (node-postgres) `Pool`                                               |
| **Validation**    | **Zod** (the only validator — DTOs _and_ env), via `nestjs-zod`           |
| **Auth**          | JWT access + refresh (rotating, revocable), argon2id hashing              |
| **Authorization** | RBAC: roles + permissions, `@Roles()` / `@RequirePermissions()` guards    |
| **File storage**  | S3-compatible (AWS S3 / Cloudflare R2 / MinIO), presigned downloads       |
| Rate limiting     | `@nestjs/throttler` (global + per-route overrides)                        |
| CORS              | Configurable via env                                                      |
| Config            | `@nestjs/config` (`registerAs`) + Zod env validation (fails fast at boot) |
| Logging           | `nestjs-pino`                                                             |
| Health            | `@nestjs/terminus` + custom Drizzle indicator                             |
| API docs          | Swagger at `/docs` (non-production), bearer auth                          |
| Testing           | Jest (unit) + Testcontainers (integration)                                |
| Tooling           | ESLint, Prettier, husky + lint-staged + commitlint, GitHub Actions CI     |

## Conventions this template follows

- **Vertical modules.** Every feature lives under `modules/<name>/` and owns its `controller`, `service`, `repository`, `schema`, and `dto`. A module is a bounded context — including its own database tables.
- **Zod everywhere.** DTOs are Zod schemas wrapped with `createZodDto`; the global `ZodValidationPipe` validates requests and Swagger documents them. Env is validated with Zod too. One validation mental model, one dependency.
- **Standard errors.** Services throw standard NestJS `HttpException`s; a single exception filter formats one consistent envelope (validation failures include per-field `details`).
- **Native transactions.** Transactions use Drizzle's own `db.transaction(cb)`.
- **Layering rule:** controller → service → repository. Controllers do HTTP, services hold domain logic + throw standard exceptions, repositories are the only place Drizzle queries (and transaction boundaries) live.
- **Isolated drivers.** The DB driver lives only in `database/database.module.ts`; the object-storage driver only in `storage/storage.service.ts`. Swap providers by changing config, not code.

## Getting started

```bash
cp .env.example .env
pnpm install                       # builds argon2's native addon (see pnpm note)
docker compose up -d postgres minio minio-init   # Postgres :5432, MinIO :9000 (console :9001)
pnpm db:migrate                    # apply shipped migrations
pnpm db:seed                       # seed roles, permissions, and a default admin
pnpm start:dev                     # http://localhost:3000/api/v1   (docs at /docs)
```

Register and log in:

```bash
# self-service registration (gets the default 'user' role)
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","name":"Alice","password":"correct-horse-battery"}'

# log in -> { accessToken, refreshToken, ... }
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","password":"correct-horse-battery"}'

# call a protected route
curl http://localhost:3000/api/v1/auth/me -H 'authorization: Bearer <accessToken>'
```

> **pnpm note:** `argon2` has a native addon. `package.json#pnpm.onlyBuiltDependencies` whitelists it so `pnpm install` compiles it automatically. Without that, the app segfaults on boot. If you switch package managers, ensure argon2's build script runs.

## API surface

| Method                | Path                                       | Auth                               |
| --------------------- | ------------------------------------------ | ---------------------------------- |
| POST                  | `/api/v1/auth/register`                    | public                             |
| POST                  | `/api/v1/auth/login`                       | public (rate-limited 5/min)        |
| POST                  | `/api/v1/auth/refresh`                     | public (valid refresh token)       |
| POST                  | `/api/v1/auth/logout`                      | bearer                             |
| GET                   | `/api/v1/auth/me`                          | bearer                             |
| POST                  | `/api/v1/auth/users/:id/roles`             | bearer + role `admin`              |
| GET/POST/PATCH/DELETE | `/api/v1/users…`                           | bearer + role `admin`              |
| POST                  | `/api/v1/files` (multipart `file`)         | bearer                             |
| GET                   | `/api/v1/files` · `/:id` · `/:id/download` | bearer                             |
| DELETE                | `/api/v1/files/:id`                        | bearer + permission `files:delete` |
| GET                   | `/api/health`                              | public (version-neutral)           |

## Authentication & authorization

- **Tokens.** Login/register return a short-lived **access JWT** (carries `sub`, `email`, `roles`, `permissions`) and a long-lived **refresh token**. Refresh tokens are stored **hashed** (sha256) and **rotated** on every `/auth/refresh` — the presented token is revoked and a new pair issued. `/auth/logout` revokes all of a user's refresh tokens.
- **Guards (global).** `JwtAuthGuard` authenticates every route except those marked `@Public()`. `RolesGuard` enforces `@Roles(...)` (any-of). `PermissionsGuard` enforces `@RequirePermissions(...)` (all-of). They run in that order.
- **RBAC model.** `roles` ⟷ `role_permissions` ⟷ `permissions`, and `users` ⟷ `user_roles` ⟷ `roles`. Seeded with `admin` (all permissions) and `user` (`files:read`, `files:write`).
- **Password hashing.** argon2id with OWASP-minimum parameters, centralized in `common/security/password.ts`.

**Security tradeoff (read this):** roles + permissions are embedded in the access token for stateless guard checks (no DB hit per request). The staleness window therefore equals the access-token TTL (default `15m`) — a revoked role keeps working until the access token expires. Mitigated by short access TTL + refresh rotation + logout revocation. If you need instant revocation, resolve permissions from the DB per request in the guards (documented opt-in — costs a query per request).

## File storage

One S3-compatible driver (`storage/storage.service.ts`) targets AWS S3, Cloudflare R2, Backblaze, or local MinIO — only config changes:

- **Local dev:** MinIO container (`STORAGE_ENDPOINT=http://localhost:9000`, `STORAGE_FORCE_PATH_STYLE=true`). `docker compose up` also runs a one-shot job that creates the bucket.
- **Staging/prod:** set the provider endpoint (or omit for real AWS S3), real credentials, `STORAGE_FORCE_PATH_STYLE=false`.

Uploads are buffered in memory (size-capped by `STORAGE_MAX_UPLOAD_BYTES`), streamed to the bucket under an opaque `uuid` key, and recorded in the `files` table with a sha256 checksum. Downloads return a **presigned URL** so clients fetch bytes directly from storage.

## Validation (Zod)

```ts
// modules/users/dto/create-user.dto.ts
export const createUserSchema = z.strictObject({
  email: z.email(),
  name: z.string().min(1).max(200),
  password: z.string().min(8).max(128),
  bio: z.string().max(2000).optional(),
});
export class CreateUserDto extends createZodDto(createUserSchema) {}
```

`z.strictObject` rejects unknown keys (the old `forbidNonWhitelisted`). The global `ZodValidationPipe` validates every DTO; `cleanupOpenApiDoc` wires the schemas into Swagger. Validation failures return field-level detail:

```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "message": "Validation failed",
    "details": [{ "path": "email", "message": "Invalid email address" }]
  }
}
```

## Response envelope

Every successful response is wrapped by the global `TransformResponseInterceptor`:

```jsonc
{ "success": true, "data": { } }                         // single value
{ "success": true, "data": [], "totalNumber": 110, ... } // Paginated marker -> flattened
```

Opt a handler out with `@RawResponse()` (used by the health check, whose shape monitoring probes parse directly).

## Project structure

```
src/
├── main.ts                    Bootstrap: Zod pipe, CORS, helmet, versioning, Swagger, exception filter
├── app.module.ts              Wires config, throttler, logging, DB, storage, features; mounts middleware
├── config/                    registerAs namespaces (app, database, storage, auth) + Zod env validation
├── database/                  DB driver (Drizzle) + pg Pool, error helpers, schema barrel, migrations
├── storage/                   S3-compatible StorageService (the only storage driver) + global module
├── common/                    Reusable primitives
│   ├── decorators/            @Public, @CurrentUser, @RawResponse, @Roles, @RequirePermissions
│   ├── guards/                JwtAuthGuard, RolesGuard, PermissionsGuard (+ ApiKeyGuard example)
│   ├── interceptors/filters/pipes/middleware/   envelope, error envelope, trim, request-id
│   └── security/              password.ts (argon2id hashing)
├── logging/ · health/         pino config; Terminus + Drizzle indicator
└── modules/
    ├── auth/                  register/login/refresh/logout/me + RBAC tables + JWT strategy
    ├── users/                 admin user management (reference feature module)
    └── files/                 upload / presigned download / delete
scripts/seed.ts                idempotent RBAC + default-admin seed (pnpm db:seed)
.github/workflows/ci.yml       verify (lint/typecheck/test/build) + integration + docker build
```

## Migration workflow

```bash
pnpm db:generate    # diff schema vs snapshot -> reviewable SQL
pnpm db:migrate     # apply pending migrations in order
pnpm db:seed        # roles, permissions, default admin (idempotent)
pnpm db:studio      # optional: browse data
```

`db:push` is for **local iteration only** — it skips SQL review and must not touch staging/production.

> The auth migration adds a `NOT NULL` `password_hash` to `users`. On a fresh database that's fine. If you already have user rows, add a backfill/default before applying.

## Absolute imports

`@app/*` maps to `src/*` (see `tsconfig.json` `paths`). `nest build` rewrites it in `dist/`; Jest resolves it via `moduleNameMapper`; the seed script resolves it via `tsx`.

## Testing

```bash
pnpm test                  # unit tests (deps mocked, no DB)
pnpm test:integration      # boots the app against an ephemeral Postgres (needs Docker)
```

The full file-upload and login→token→RBAC flows are exercised by booting against real Postgres + MinIO. Unit tests cover service logic (users, files, auth) with mocks.

## Configuration

All env vars are validated at boot (`config/env.validation.ts`); the app refuses to start on a bad environment. See `.env.example` for the full list — database, storage (S3/MinIO), JWT secrets + TTLs, CORS, and rate-limit settings. **Generate real JWT secrets** (`openssl rand -hex 32`) for anything beyond local dev.

## Targeting serverless / edge later

The driver is isolated to `database.module.ts`. Swap the `pg` `Pool` for `@neondatabase/serverless` (and pool externally via PgBouncer / the provider's pooler) — repositories, services, and transactions are unchanged.

## Version note

Pinned to the Drizzle `0.45.x` stable line rather than the `1.0` release candidate. Validation uses Zod 4 via `nestjs-zod` 5. Revisit Drizzle v1 once it ships as `latest`; the change is localized to the schema and DB module.

## For AI agents

This repo is documented AI-first. Agents should read [`AGENTS.md`](AGENTS.md) (canonical rules, commands, module recipe, gotchas) before making changes; [`CLAUDE.md`](CLAUDE.md) points there. Deeper topic docs live in [`docs/`](docs/).

## License

MIT — see [`LICENSE`](LICENSE).
