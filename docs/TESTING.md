# Testing

Two layers: fast **unit tests** (mocked, no DB) and **integration tests** (real Postgres via Testcontainers).

```bash
pnpm test                  # unit — *.spec.ts under src/, deps mocked
pnpm test:integration      # integration — test/*.integration-spec.ts, needs Docker
```

## Unit tests

Live next to the code as `*.spec.ts` (`jest.config.js`, `rootDir: src`). Mock collaborators via `Test.createTestingModule` `providers` with `useValue`. Reference: [`users.service.spec.ts`](../src/modules/users/users.service.spec.ts), [`files.service.spec.ts`](../src/modules/files/files.service.spec.ts), [`auth.service.spec.ts`](../src/modules/auth/auth.service.spec.ts).

Service spec pattern:

```ts
import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { WidgetsService } from './widgets.service';
import { WidgetsRepository } from './widgets.repository';

describe('WidgetsService', () => {
  let service: WidgetsService;
  const repo = { create: jest.fn(), findById: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        WidgetsService,
        { provide: WidgetsRepository, useValue: repo },
      ],
    }).compile();
    service = moduleRef.get(WidgetsService);
  });

  it('throws NotFound when missing', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

Test the **service** (domain logic) with a mocked repository. Repositories are better covered by integration tests against a real DB.

### Gotcha: `@nestjs/jwt` is ESM-only

Any spec that loads `@nestjs/jwt` (directly or transitively) must stub it — the CommonJS Jest runtime can't evaluate its ESM entry:

```ts
jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { JwtService } from '@nestjs/jwt';
```

See `auth.service.spec.ts`. You still inject a fake `JwtService` via `useValue`; the stub class just serves as the DI token.

## Integration tests

Live in `test/*.integration-spec.ts` (`test/jest-integration.json`). They boot the **real app** against an **ephemeral Postgres** started by Testcontainers, run the shipped migrations, and exercise end-to-end behavior. Reference: [`test/users.integration-spec.ts`](../test/users.integration-spec.ts).

Requires a running Docker daemon. Shape:

```ts
const container = await new PostgreSqlContainer('postgres:16-alpine').start();
process.env.DATABASE_URL = container.getConnectionUri();
// ... build the Nest app, migrate, then assert against real queries
const db = app.get<DrizzleDB>(DB);
await migrate(db, {
  migrationsFolder: resolve(process.cwd(), 'src/database/migrations'),
});
```

Use integration tests for transaction behavior, constraint handling (e.g. unique-violation → `ConflictException`), and RBAC/auth flows that need real rows.

## What CI runs

The `verify` job runs `lint`, `tsc --noEmit`, `test`, `build`. A separate `integration` job runs `test:integration` (Docker is available on GitHub runners). See [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) and [CONTRIBUTING.md](CONTRIBUTING.md).

## Coverage expectations

- New service logic → a unit spec.
- New repository behavior / constraints / transactions → an integration spec.
- Keep the quality gate green: `pnpm exec tsc --noEmit && pnpm lint && pnpm test && pnpm build`.
