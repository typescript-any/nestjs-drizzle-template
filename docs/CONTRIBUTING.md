# Contributing

## Prerequisites

- **pnpm** (required — the lockfile, Dockerfile, and CI assume it). Node 20.
- Docker (for the database, storage, and integration tests).

```bash
pnpm install          # also builds argon2's native addon (see below)
cp .env.example .env
docker compose up -d postgres minio minio-init
pnpm db:migrate && pnpm db:seed
pnpm start:dev
```

## Workflow

1. Branch off the default branch.
2. Make the smallest change that solves the problem. Match existing conventions ([AGENTS.md](../AGENTS.md) §2, §6).
3. Add/adjust tests ([TESTING.md](TESTING.md)).
4. Run the quality gate (below).
5. Commit with a Conventional Commit message. Open a PR (the template prompts the checklist).

## Quality gate (CI runs the same)

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
# integration (needs Docker):
pnpm test:integration
```

CI (`.github/workflows/ci.yml`) has three jobs: **verify** (lint/typecheck/test/build), **integration** (testcontainers), and **docker** (image builds).

## Commits & hooks

Conventional Commits, enforced by **commitlint**:

```
feat: add widgets module
fix: reject expired refresh tokens
docs: document storage backends
chore: bump drizzle-kit
```

Husky hooks (installed by `pnpm install` via the `prepare` script):

- **pre-commit** → `lint-staged` (eslint `--fix` + prettier on staged files).
- **commit-msg** → commitlint validates the message.

## Code style

- Prettier + ESLint (`eslint-config-prettier` disables format rules). Run `pnpm format` / `pnpm lint`.
- `.editorconfig` sets 2-space indent, LF, trimmed trailing whitespace.
- TypeScript strict + `isolatedModules`: use `import type` for types in decorated signatures.

## The argon2 build requirement

`argon2` has a native addon. `package.json#pnpm.onlyBuiltDependencies` whitelists it so `pnpm install` compiles it. **If skipped, the app segfaults on boot (exit 139, no log.)** When changing package managers or the Docker base image, ensure argon2's build runs — the Dockerfile uses `node:20-slim` + `python3 make g++` in the builder stages because alpine/musl has no prebuilt.

## Database changes

- Edit the module's `*.schema.ts`, re-export from `src/database/schema.ts`.
- `pnpm db:generate` → **review the SQL** → commit it → `pnpm db:migrate`.
- `db:push` is for local iteration only — never against staging/prod.
- New permissions → update `scripts/seed.ts` and run `pnpm db:seed`.

## See also

[AGENTS.md](../AGENTS.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [ADDING-A-MODULE.md](ADDING-A-MODULE.md) · [TESTING.md](TESTING.md)
