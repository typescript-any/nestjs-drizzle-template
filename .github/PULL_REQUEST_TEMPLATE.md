<!-- Keep PRs focused and small. See AGENTS.md and docs/CONTRIBUTING.md. -->

## What & why

<!-- One or two lines: what this changes and the reason. -->

## Changes

<!-- Bullet the notable changes. Reference files/modules. -->

-

## Checklist

- [ ] Follows the layering rule (controller → service → repository)
- [ ] DTOs/env use Zod (`createZodDto` / `env.validation.ts`); no secrets returned in responses
- [ ] New tables re-exported from `src/database/schema.ts` + migration generated (`pnpm db:generate`)
- [ ] Quality gate passes: `pnpm exec tsc --noEmit && pnpm lint && pnpm test && pnpm build`
- [ ] Tests added/updated for new logic
- [ ] `.env.example` updated if env changed
- [ ] Conventional Commit title (e.g. `feat: …`, `fix: …`)
