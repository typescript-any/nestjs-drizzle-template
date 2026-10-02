# Architecture

How the pieces fit and why the boundaries exist. See [`AGENTS.md`](../AGENTS.md) for the rules; this explains the design.

## Modular monolith

One deployable, many bounded contexts. Each feature is a **vertical module** under `src/modules/<name>/` that owns its full stack: `controller`, `service`, `repository`, `schema` (its DB tables), and `dto`. A module is self-contained enough to be extracted into its own service later without rewrites — that's the point of the discipline.

Reference modules: [`modules/users`](../src/modules/users) and [`modules/files`](../src/modules/files). Copy their shape.

## The layering rule (non-negotiable)

```
controller  →  service  →  repository
   HTTP      domain logic   Drizzle only
```

- **Controller** — HTTP concerns only: routing, status, (de)serialization via DTOs. No business logic, no DB.
- **Service** — domain logic. Throws standard NestJS exceptions (`NotFoundException`, `ConflictException`, …). Never touches Drizzle directly.
- **Repository** — the **only** place Drizzle queries and `db.transaction(...)` boundaries live. Projects safe columns (never selects secrets like `passwordHash`).

Why: it keeps HTTP, policy, and persistence independently testable and swappable, and it's what makes a module cleanly extractable.

## Request lifecycle

```
HTTP request
  → RequestIdMiddleware            attach x-request-id (echoed on response)
  → JwtAuthGuard                   authenticate Bearer token (skipped if @Public)
  → RolesGuard                     enforce @Roles(...)  — any-of
  → PermissionsGuard               enforce @RequirePermissions(...) — all-of
  → ThrottlerGuard                 rate limit (per-IP; @Throttle/@SkipThrottle override)
  → ZodValidationPipe              validate + parse body/query/params from the DTO's Zod schema
  → Controller → Service → Repository
  ← TransformResponseInterceptor   wrap return in { success, data } (or flatten Paginated)
  ← AllExceptionsFilter            on throw → { success:false, error:{ statusCode, message, details? } }
```

Guards are registered globally as `APP_GUARD` (auth + RBAC in `modules/auth/auth.module.ts`, throttler in `app.module.ts`). The pipe, response interceptor, and filter are wired in `main.ts` / `app.module.ts`.

## Isolated drivers

Two infrastructure concerns are deliberately confined to a single file each, so swapping providers is a config change, not a refactor:

- **Database** — `src/database/database.module.ts` owns the Drizzle instance + `pg` Pool (and graceful shutdown). To target serverless, swap the `pg` Pool for `@neondatabase/serverless` here; repositories/services are untouched.
- **Object storage** — `src/storage/storage.service.ts` is the only code that imports the AWS S3 SDK. AWS S3 / Cloudflare R2 / MinIO differ only by config.

Driver-agnostic DB error classification lives in `src/database/db-errors.ts` (`isUniqueViolation`, …) so services map failures to exceptions without seeing SQLSTATE codes.

## Response envelope

Every success is wrapped by `TransformResponseInterceptor`:

```jsonc
{ "success": true, "data": { /* value */ } }                       // single
{ "success": true, "data": [], "totalNumber": 110, "pageNumber": 1,
  "rowsPerPage": 20, "totalPages": 6, "hasNextPage": true, … }      // Paginated marker -> flattened
```

Return `new Paginated(rows, { totalNumber, pageNumber, rowsPerPage })` from a service to get the paginated shape. Opt a handler out entirely with `@RawResponse()` (used by the health check, whose shape monitoring probes parse directly).

Errors come out of `AllExceptionsFilter` in a matching shape; Zod validation failures include `details: [{ path, message }]`.

**Client/test note:** read `response.data`, not the root — the envelope wraps everything except `@RawResponse()` handlers.

## Config

`@nestjs/config` with `registerAs` namespaces: `app`, `database`, `storage`, `auth` (see `src/config/`). Env is validated once at boot by a Zod schema (`config/env.validation.ts`) — **the app refuses to start on bad env**. See [CONFIGURATION.md](CONFIGURATION.md).

## API versioning

URI versioning is on (`app.enableVersioning`, `defaultVersion: '1'`). Feature controllers declare `@Controller({ path: '…', version: '1' })` → served at `/api/v1/…`. The health controller is `VERSION_NEUTRAL` → `/api/health` (stable path for probes).

## Directory map

```
src/
├── main.ts                    Bootstrap: ZodValidationPipe, CORS, helmet, versioning, Swagger, exception filter
├── app.module.ts              Wires config, throttler, logging, DB, storage, features; mounts middleware
├── config/                    app/database/storage/auth namespaces + Zod env validation
├── database/                  Drizzle provider + pg Pool, db-errors, schema barrel, migrations/
├── storage/                   StorageService (only S3 driver) + global StorageModule
├── common/                    decorators, guards, interceptors, filters, pipes, middleware, security/
├── logging/  health/          pino config; Terminus + Drizzle indicator
└── modules/                   auth/, users/, files/  (vertical feature modules)
scripts/seed.ts                idempotent RBAC + default-admin seed
test/                          integration specs (testcontainers)
```

## See also

- [AUTHENTICATION.md](AUTHENTICATION.md) · [STORAGE.md](STORAGE.md) · [CONFIGURATION.md](CONFIGURATION.md)
- [ADDING-A-MODULE.md](ADDING-A-MODULE.md) · [TESTING.md](TESTING.md) · [CONTRIBUTING.md](CONTRIBUTING.md)
