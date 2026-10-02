# CLAUDE.md

**Read [`AGENTS.md`](AGENTS.md) first — it is the canonical guide for working in this repository.** This file exists so Claude Code loads the same rules; it intentionally does not duplicate them.

Everything you need — architecture, the golden rules, commands, the module recipe, and the gotchas — is in [`AGENTS.md`](AGENTS.md), with deeper topic docs in [`docs/`](docs/).

## Quick pointers for Claude Code

- **Before coding:** read `AGENTS.md` §2 (golden rules) and §6 (patterns). Match existing code — see `modules/users` and `modules/files` as the reference modules.
- **Before saying done:** run the quality gate — `pnpm exec tsc --noEmit && pnpm lint && pnpm test && pnpm build`. CI runs the same.
- **Adding a module:** follow `AGENTS.md` §7 / [`docs/ADDING-A-MODULE.md`](docs/ADDING-A-MODULE.md). Re-export new tables from `src/database/schema.ts`, then `pnpm db:generate`.
- **High-risk areas (be careful):**
  - Auth/RBAC — `modules/auth/`, `common/guards/`, `common/security/password.ts`. Don't weaken the stateless-token tradeoff without updating the docs.
  - Never select or return `passwordHash` (or any secret) — repositories project a public column set.
  - Env changes go in **both** `.env.example` and `config/env.validation.ts`.
- **Gotchas that will waste your time if unknown** (full list in `AGENTS.md` §8):
  - `argon2` needs its native build (`pnpm.onlyBuiltDependencies`) or the app segfaults on boot.
  - `@nestjs/jwt` v12 is ESM-only — stub it in Jest specs.
  - `isolatedModules` requires `import type` for types used in decorated signatures.
  - Routes are at `/api/v1/...`; responses are wrapped in `{ success, data }`.

## Conventions this repo already encodes

- Package manager is **pnpm**. Conventional Commits enforced by commitlint (husky `commit-msg`); `pre-commit` runs lint-staged.
- Validation is **Zod only** (`nestjs-zod`), for DTOs and env.
- Layering: controller → service → repository (repositories are the only place Drizzle runs).
