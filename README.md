# NestJS + Drizzle ORM — Modular Monolith Template

A NestJS 11 backend template using **Drizzle ORM** (stable `0.45.x`) on **PostgreSQL**, built around standard NestJS conventions and clean module boundaries.

Verified against the pinned versions: `tsc --noEmit`, `nest build`, unit tests, and `drizzle-kit generate` all pass.

## Conventions this template follows

- **Vertical modules.** Every feature lives under `modules/<name>/` and owns its `controller`, `service`, `repository`, `schema`, and `dto`. A module is a bounded context — including its own database tables.
- **Standard validation.** DTOs use **class-validator / class-transformer** with the global `ValidationPipe` — the NestJS-standard approach. DTOs are hand-written and **decoupled from the DB schema**: your API contract and your storage layout evolve independently.
- **Standard errors.** Services throw standard NestJS `HttpException`s (`NotFoundException`, `ConflictException`, …); a single exception filter formats one consistent envelope.
- **Native transactions.** Transactions use Drizzle's own `db.transaction(cb)` — no extra transaction framework.
- **Namespaced config.** `config/` holds `registerAs` namespaces (`app`, `database`) plus boot-time env validation — not just an env file.
- **Reusable building blocks in `common/`.** One real example of each NestJS primitive: decorator, guard, interceptor, filter, pipe, middleware.

## Stack

| Concern | Choice |
| --- | --- |
| Framework | NestJS 11 |
| ORM | Drizzle ORM `0.45.x` + `drizzle-kit` |
| Driver | `pg` (node-postgres) `Pool` — universal for server / container / k8s |
| Validation | class-validator + class-transformer |
| Config | `@nestjs/config` (`registerAs`) + class-validator env validation |
| Logging | `nestjs-pino` |
| Health | `@nestjs/terminus` + custom Drizzle indicator |
| API docs | Swagger at `/docs` (non-production) |
| Testing | Jest (unit) + Testcontainers (integration) |

## Getting started

```bash
cp .env.example .env
npm install
docker compose up -d        # Postgres on :5432
npm run db:migrate          # apply the shipped initial migration
npm run start:dev           # http://localhost:3000/api   (docs at /docs)
```

```bash
curl -X POST http://localhost:3000/api/users \
  -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","name":"Alice","bio":"Engineer"}'
```

## Project structure

```
src/
├── main.ts                    Bootstrap: ValidationPipe, exception filter, logger, Swagger
├── app.module.ts              Wires config, logging, DB, health, features; mounts middleware
├── config/
│   ├── app.config.ts          registerAs('app')      — port, env, prefix
│   ├── database.config.ts     registerAs('database') — url, pool size
│   └── env.validation.ts      class-validator env schema (fails fast at boot)
├── database/                  Infrastructure only
│   ├── index.ts               Public surface — import from '@app/database'
│   ├── database.module.ts     DB provider (Drizzle) + pg Pool, graceful shutdown
│   ├── db.decorator.ts        DB token + @InjectDb() — the way to inject Drizzle
│   ├── db-errors.ts           Driver-agnostic error helpers (e.g. isUniqueViolation)
│   ├── types.ts               DrizzleDB — the typed handle
│   ├── schema.ts              Re-exports each module's schema (for drizzle-kit + the type)
│   └── migrations/            drizzle-kit output (.sql + meta); copied to dist on build
├── common/                    Reusable framework primitives
│   ├── decorators/            @CurrentUser(), @Public(), @RawResponse()
│   ├── dto/                   ApiResponse types + Paginated marker class
│   ├── guards/                ApiKeyGuard (example, honors @Public)
│   ├── interceptors/          TransformResponseInterceptor (global), LoggingInterceptor (example)
│   ├── filters/               AllExceptionsFilter (standard error envelope)
│   ├── pipes/                 TrimStringsPipe (example)
│   └── middleware/            RequestIdMiddleware (mounted globally)
├── logging/                   LoggingModule — pino config, kept out of AppModule
├── health/                    Terminus health check + Drizzle indicator
└── modules/
    └── users/                 Reference feature module
        ├── users.module.ts
        ├── users.controller.ts    HTTP only
        ├── users.service.ts       Domain logic, standard exceptions
        ├── users.repository.ts    Data access layer — all Drizzle queries + tx boundaries
        ├── users.schema.ts        This module's tables (users + user_profiles)
        └── dto/                   class-validator DTOs, decoupled from the schema
```

**The layering rule:** controller → service → repository. Controllers do HTTP, services hold domain logic and throw standard exceptions, repositories are the only place Drizzle queries (and transaction boundaries) live. That discipline is what makes a module cheanly extractable into a service later.

## Absolute imports

Import from anywhere in `src/` with the `@app/*` alias instead of brittle `../../` chains:

```ts
import { UsersService } from '@app/modules/users/users.service';
```

Configured via `paths` in `tsconfig.json`. `nest build` rewrites the alias to relative paths in `dist/` (no runtime resolver needed); Jest resolves it via `moduleNameMapper`.

## Response envelope

Every successful response is wrapped by the global `TransformResponseInterceptor`:

```jsonc
// single value / object
{ "success": true, "data": { } }

// paginated list — return `new Paginated(rows, { totalNumber, pageNumber, rowsPerPage })`
{
  "success": true,
  "data": [],
  "totalNumber": 110,
  "pageNumber": 1,
  "rowsPerPage": 20,
  "totalPages": 6,      // derived
  "hasNextPage": true,  // derived
  "hasPreviousPage": false
}
```

Errors come out of `AllExceptionsFilter` in a matching shape:

```json
{ "success": false, "error": { "statusCode": 404, "message": "User not found" } }
```

Opt a handler out (raw body) with `@RawResponse()` — used by the health check, whose shape monitoring probes parse directly.

## Migration workflow

Generate → review the SQL → apply:

```bash
npm run db:generate    # diff schema vs snapshot -> reviewable SQL file
npm run db:migrate     # apply pending migrations in order
npm run db:studio      # optional: browse data
```

`db:push` is included for **local iteration only** — it skips the SQL review and must not touch staging/production.

## Reference patterns worth reading

- **Transactions** — `users.repository.ts#createWithProfile` inserts the user and its profile inside one `db.transaction(...)`. Not every write needs one: `update`/`remove` are plain single-table operations.
- **Race-free uniqueness** — `users.service.ts#create` relies on the DB unique constraint and maps the Postgres `23505` error to `ConflictException`, instead of a check-then-insert that can race.
- **`common/` building blocks** — each file is a minimal, real example of its NestJS primitive. The guard, decorators, interceptor, and pipe are provided for you to apply where needed (not globally wired, so they don't affect the default request path); `RequestIdMiddleware` is mounted globally in `app.module.ts` to show middleware wiring.

## Testing

```bash
npm test                  # unit tests (repository mocked, no DB)
npm run test:integration  # boots the app against an ephemeral Postgres (needs Docker)
```

## Targeting serverless / edge later

The driver is isolated to `database.module.ts`. Swap the `pg` `Pool` for `@neondatabase/serverless` (and pool externally via PgBouncer / the provider's pooler) — repositories, services, and transactions are unchanged.

## Version note

Pinned to the Drizzle `0.45.x` stable line rather than the `1.0` release candidate, whose relational-query API and config shape are still changing. Revisit once v1 ships as `latest`; the change is localized to the schema and DB module.
