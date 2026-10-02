# AGENTS.md

Canonical guide for AI coding agents (and humans) working in this repository. Read this first. It tells you how the codebase is structured, the rules you must follow, the exact commands to run, and the recipe for extending it without breaking conventions.

> This is the single source of truth for agents. `CLAUDE.md` points here. Deeper topic docs live in [`docs/`](docs/). The human-facing overview is [`README.md`](README.md).

---

## 1. What this is

A production-shaped NestJS 11 **modular monolith**: Drizzle ORM on PostgreSQL, **Zod** as the only validator, **JWT auth + RBAC**, **S3-compatible file storage**, rate limiting, CORS, structured logging, health checks, Swagger, Docker, and CI.

| Layer           | Tech                                                               |
| --------------- | ------------------------------------------------------------------ |
| Framework       | NestJS 11                                                          |
| ORM / DB        | Drizzle ORM `0.45.x` + `drizzle-kit`, PostgreSQL, `pg` Pool        |
| Validation      | **Zod 4** via `nestjs-zod` 5 — DTOs _and_ env. No class-validator. |
| Auth            | `@nestjs/jwt` + `passport-jwt`, argon2id hashing                   |
| Storage         | `@aws-sdk/client-s3` (+ presigner) — AWS S3 / R2 / MinIO           |
| Rate limit      | `@nestjs/throttler`                                                |
| Logging         | `nestjs-pino`                                                      |
| Tests           | Jest (unit), Testcontainers (integration)                          |
| Package manager | **pnpm** (required — see gotchas)                                  |

---

## 2. Golden rules (do not violate)

1. **Layering is one-directional: controller → service → repository.** Controllers do HTTP only. Services hold domain logic and throw standard NestJS exceptions (`NotFoundException`, `ConflictException`, …). Repositories are the **only** place Drizzle queries and `db.transaction(...)` boundaries live. Never query the DB from a controller or service.
2. **Zod is the only validation library.** Every DTO is a Zod schema wrapped with `createZodDto`. Env is validated with Zod. Do not add `class-validator`/`class-transformer`.
3. **Each module owns its tables.** Define them in `modules/<name>/<name>.schema.ts` and re-export from `src/database/schema.ts` (the barrel drizzle-kit reads).
4. **Never leak secrets in responses.** `passwordHash` must never be selected into an API response — repositories project a public column set (`PublicUser`). Follow this pattern for any sensitive column.
5. **Routes are versioned.** Controllers use `@Controller({ path: '…', version: '1' })` → served at `/api/v1/…`. Health is `VERSION_NEUTRAL` at `/api/health`.
6. **Secured by default.** The global `JwtAuthGuard` protects every route unless marked `@Public()`. Add `@Roles(...)` / `@RequirePermissions(...)` for authorization.
7. **Isolated drivers.** The DB driver lives only in `database/database.module.ts`; the storage driver only in `storage/storage.service.ts`. Swap providers via config, not by touching callers.
8. **`isolatedModules` is on.** Any type used in a **decorated** signature (e.g. `ConfigType` in a constructor with `@Inject`) must be imported with `import type`. See gotchas.

---

## 3. Commands

```bash
# install (builds argon2 native addon — see gotchas)
pnpm install

# run
pnpm start:dev            # watch mode, http://localhost:3000/api/v1 (docs at /docs)
pnpm start:prod           # node dist/main.js

# database
pnpm db:up                # docker compose postgres only
pnpm db:generate          # diff schema -> reviewable SQL migration
pnpm db:migrate           # apply pending migrations
pnpm db:seed              # seed roles/permissions + default admin (idempotent)
pnpm db:studio            # drizzle studio

# quality gate (CI runs all of these — run before you call work done)
pnpm exec tsc --noEmit    # typecheck
pnpm lint                 # eslint --fix
pnpm test                 # unit tests (mocked, no DB)
pnpm test:integration     # testcontainers Postgres (needs Docker)
pnpm build                # nest build

# docker
docker compose up -d      # postgres + minio + bucket-init + app
```

**Definition of done for any change:** `tsc --noEmit`, `lint`, `test`, and `build` all pass. Add/adjust tests for new logic.

---

## 4. Directory map

```
src/
├── main.ts                    Bootstrap: ZodValidationPipe, CORS, helmet, URI versioning, Swagger, exception filter
├── app.module.ts              Wires config, throttler, logging, DB, storage, features; mounts RequestIdMiddleware
├── config/
│   ├── app.config.ts          registerAs('app')      — port, prefix, cors, throttle
│   ├── database.config.ts     registerAs('database') — url, pool size
│   ├── storage.config.ts      registerAs('storage')  — S3 endpoint/bucket/creds/limits
│   ├── auth.config.ts         registerAs('auth')     — JWT secrets + TTLs
│   └── env.validation.ts      Zod env schema — the app refuses to boot on bad env
├── database/                  Infra only: Drizzle provider + pg Pool, error helpers, schema barrel, migrations
├── storage/                   StorageService (the ONLY S3 driver) + global StorageModule
├── common/
│   ├── decorators/            @Public, @CurrentUser, @RawResponse, @Roles, @RequirePermissions
│   ├── guards/                JwtAuthGuard, RolesGuard, PermissionsGuard (+ ApiKeyGuard example)
│   ├── interceptors/          TransformResponseInterceptor (global envelope), LoggingInterceptor (example)
│   ├── filters/               AllExceptionsFilter (one error envelope, Zod field details)
│   ├── pipes/ middleware/      TrimStringsPipe (example), RequestIdMiddleware (global)
│   └── security/              password.ts — argon2id hash/verify (shared, no DI)
├── logging/  health/          pino config; Terminus + Drizzle health indicator
└── modules/
    ├── auth/                  register/login/refresh/logout/me, RBAC tables, JWT strategy, guards wiring
    ├── users/                 admin user management (reference feature module)
    └── files/                 upload / presigned download / delete
scripts/seed.ts                idempotent RBAC + default-admin seed (pnpm db:seed, run via tsx)
test/                          integration specs (testcontainers)
```

---

## 5. Request lifecycle

```
HTTP request
  → RequestIdMiddleware            (x-request-id)
  → JwtAuthGuard                   (authenticate; skipped if @Public)
  → RolesGuard                     (enforce @Roles — any-of)
  → PermissionsGuard               (enforce @RequirePermissions — all-of)
  → ThrottlerGuard                 (rate limit; @Throttle/@SkipThrottle overrides)
  → ZodValidationPipe              (validate + parse body/query/params from the DTO schema)
  → Controller                     (HTTP only)
  → Service                        (domain logic, throws standard exceptions)
  → Repository                     (Drizzle queries + transactions)
  ← TransformResponseInterceptor   (wrap in { success, data } / flatten Paginated)
  ← AllExceptionsFilter            (on throw: { success:false, error:{ statusCode, message, details? } })
```

---

## 6. Patterns you must follow

### Validation (DTO = Zod schema)

```ts
// modules/<name>/dto/create-thing.dto.ts
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createThingSchema = z.strictObject({
  // .strictObject rejects unknown keys
  name: z.string().min(1).max(200).meta({ example: 'Widget' }),
  count: z.coerce.number().int().min(0).optional(), // z.coerce for query/number inputs
});
export class CreateThingDto extends createZodDto(createThingSchema) {}
```

The global `ZodValidationPipe` validates automatically; `cleanupOpenApiDoc` (in `main.ts`) feeds the schema to Swagger. Validation failures return `{ success:false, error:{ statusCode:400, message:'Validation failed', details:[{path,message}] } }`.

### Repository (only place Drizzle runs)

```ts
@Injectable()
export class ThingsRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}
  findAll() {
    return this.db.select(publicColumns).from(things);
  } // project columns; never select secrets
}
```

Map DB errors via `common`/`database` helpers (`isUniqueViolation`) → standard exceptions in the service.

### Protecting routes

```ts
@Controller({ path: 'things', version: '1' })
export class ThingsController {
  @Public() // no auth
  @Get('public')
  open() {}

  @Get() list() {} // requires a valid Bearer token (global guard)

  @Roles('admin') // any-of these roles
  @Post()
  create() {}

  @RequirePermissions('things:delete') // all-of these permissions
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser) {}
}
```

---

## 7. Recipe: add a feature module

Follow `modules/users` and `modules/files` exactly. See [docs/ADDING-A-MODULE.md](docs/ADDING-A-MODULE.md) for the full walkthrough. Short version:

1. `modules/<name>/<name>.schema.ts` — Drizzle tables. **Re-export from `src/database/schema.ts`.**
2. `modules/<name>/<name>.repository.ts` — all queries, `@InjectDb()`. Project columns; never select secrets.
3. `modules/<name>/<name>.service.ts` — domain logic, throw standard exceptions.
4. `modules/<name>/dto/*.dto.ts` — `createZodDto(z.strictObject({...}))`.
5. `modules/<name>/<name>.controller.ts` — `@Controller({ path, version: '1' })`, add `@Public/@Roles/@RequirePermissions` as needed.
6. `modules/<name>/<name>.module.ts` — wire controller/service/repository.
7. Register the module in `src/app.module.ts` `imports`.
8. `pnpm db:generate` → review the SQL → `pnpm db:migrate`.
9. Add a service spec (mock the repository). Run the quality gate.

---

## 8. Gotchas (these have bitten; don't relearn them)

- **argon2 native addon / pnpm.** `argon2` compiles a native binary. `package.json#pnpm.onlyBuiltDependencies` whitelists it so `pnpm install` runs the build. **If that build is skipped, the app segfaults on boot (exit 139) with no log.** In Docker we use `node:20-slim` + `python3 make g++` in the builder stages (alpine/musl has no prebuilt and fails to compile).
- **`@nestjs/jwt` v12 is ESM-only.** It runs fine at runtime (Node 20.19+ `require(ESM)`), but under the CommonJS Jest runtime any spec that imports it must stub it: `jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }))`. See `modules/auth/auth.service.spec.ts`.
- **`isolatedModules` + `emitDecoratorMetadata`.** A type referenced in a **decorated** signature (e.g. `@Inject(cfg.KEY) private c: ConfigType<typeof cfg>`) must be imported with `import type { ConfigType }`, or `tsc` errors TS1272.
- **API versioning.** Routes live at `/api/v1/...`, not `/api/...`. `app.enableVersioning` is on with `defaultVersion: '1'`. Health is version-neutral (`/api/health`).
- **Env is validated at boot.** Missing/invalid env (e.g. JWT secret < 32 chars, missing `STORAGE_BUCKET`) makes the app refuse to start. Update `.env.example` **and** `config/env.validation.ts` together when adding a var.
- **Response envelope.** Everything is wrapped in `{ success, data }`. When writing a client or test, read `response.data`. Opt a handler out with `@RawResponse()` (used by health).
- **`prepare: husky || true`.** The guard lets `pnpm install --prod` (no husky) succeed in Docker/CI.
- **The `pnpm` lockfile is authoritative.** Use pnpm, not npm/yarn. The Dockerfile and CI assume it.

---

## 9. Security notes for agents

- Password hashing is argon2id, centralized in `common/security/password.ts`. Don't hand-roll hashing.
- Access tokens embed `roles` + `permissions` (stateless guard checks). The staleness window = access-token TTL (default 15m). Revocation is via short TTL + refresh rotation + `/auth/logout`. If you need instant revocation, resolve permissions from the DB per request in the guards (documented opt-in; costs a query/request). See [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md).
- Refresh tokens are stored **hashed** (sha256), rotated on every use, revocable. Never log or return a raw refresh token except in the auth response body.
- Never echo secrets, credentials, or PII into logs, responses, or docs.
- JWT secrets must be ≥32 chars; generate real ones with `openssl rand -hex 32` for anything beyond local dev.

---

## 10. Topic docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — boundaries, layering, lifecycle, envelope
- [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) — JWT, RBAC, guards, flows, adding permissions
- [docs/STORAGE.md](docs/STORAGE.md) — S3/R2/MinIO, files module, presigned URLs
- [docs/CONFIGURATION.md](docs/CONFIGURATION.md) — every env var, validation
- [docs/ADDING-A-MODULE.md](docs/ADDING-A-MODULE.md) — step-by-step module recipe
- [docs/TESTING.md](docs/TESTING.md) — unit + integration conventions
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — workflow, commits, hooks, CI
