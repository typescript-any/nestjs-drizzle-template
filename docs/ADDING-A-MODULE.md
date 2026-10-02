# Adding a Feature Module

Step-by-step recipe to add a module the same way `users` and `files` are built. Copy their structure. An AI agent can follow this verbatim.

Say you're adding `widgets`.

## 1. Schema — `src/modules/widgets/widgets.schema.ts`

```ts
import { pgTable, uuid, varchar, timestamp } from 'drizzle-orm/pg-core';

export const widgets = pgTable('widgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 200 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Widget = typeof widgets.$inferSelect;
```

**Re-export from the barrel** so drizzle-kit and the typed handle see it — `src/database/schema.ts`:

```ts
export * from '@app/modules/widgets/widgets.schema';
```

If a column holds a secret, define a public projection type (`Omit<Widget, 'secret'>`) and have the repository select explicit columns — never return secrets.

## 2. Repository — `src/modules/widgets/widgets.repository.ts`

All Drizzle queries + transactions live here.

```ts
import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { InjectDb, type DrizzleDB } from '@app/database';
import { widgets, type Widget } from './widgets.schema';

@Injectable()
export class WidgetsRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}

  async create(input: { name: string }): Promise<Widget> {
    const [row] = await this.db.insert(widgets).values(input).returning();
    return row;
  }

  async findById(id: string): Promise<Widget | null> {
    const [row] = await this.db
      .select()
      .from(widgets)
      .where(eq(widgets.id, id));
    return row ?? null;
  }
}
```

## 3. Service — `src/modules/widgets/widgets.service.ts`

Domain logic; throw standard exceptions. Map DB errors via `@app/database` helpers.

```ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { WidgetsRepository } from './widgets.repository';
import type { CreateWidgetDto } from './dto/create-widget.dto';

@Injectable()
export class WidgetsService {
  constructor(private readonly widgets: WidgetsRepository) {}

  create(dto: CreateWidgetDto) {
    return this.widgets.create(dto);
  }

  async findOne(id: string) {
    const w = await this.widgets.findById(id);
    if (!w) throw new NotFoundException(`Widget ${id} not found`);
    return w;
  }
}
```

## 4. DTOs — `src/modules/widgets/dto/create-widget.dto.ts`

Zod + `createZodDto`. `.strictObject` rejects unknown keys.

```ts
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createWidgetSchema = z.strictObject({
  name: z.string().min(1).max(200).meta({ example: 'Sprocket' }),
});
export class CreateWidgetDto extends createZodDto(createWidgetSchema) {}
```

Use `z.coerce.number()` for numeric query/body inputs. Derive update DTOs with `.pick(...).partial()`.

## 5. Controller — `src/modules/widgets/widgets.controller.ts`

Versioned; add auth/RBAC decorators as needed.

```ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '@app/common/decorators/permissions.decorator';
import { WidgetsService } from './widgets.service';
import { CreateWidgetDto } from './dto/create-widget.dto';

@ApiTags('widgets')
@ApiBearerAuth() // requires Bearer token (global guard)
@Controller({ path: 'widgets', version: '1' }) // -> /api/v1/widgets
export class WidgetsController {
  constructor(private readonly widgets: WidgetsService) {}

  @Post()
  @RequirePermissions('widgets:write') // enforced by PermissionsGuard
  create(@Body() dto: CreateWidgetDto) {
    return this.widgets.create(dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.widgets.findOne(id);
  }
}
```

Mark public routes with `@Public()`. For a fixed-shape body (no envelope) use `@RawResponse()`.

## 6. Module — `src/modules/widgets/widgets.module.ts`

```ts
import { Module } from '@nestjs/common';
import { WidgetsController } from './widgets.controller';
import { WidgetsService } from './widgets.service';
import { WidgetsRepository } from './widgets.repository';

@Module({
  controllers: [WidgetsController],
  providers: [WidgetsService, WidgetsRepository],
  exports: [WidgetsService], // only if another module needs it
})
export class WidgetsModule {}
```

## 7. Register — `src/app.module.ts`

Add `WidgetsModule` to the `imports` array.

## 8. Migrate

```bash
pnpm db:generate     # review the generated SQL
pnpm db:migrate
```

If you added a new permission (`widgets:write`), add it to `scripts/seed.ts` (`PERMISSIONS` + `ROLE_GRANTS`) and run `pnpm db:seed`.

## 9. Test + gate

Add a service spec (mock the repository — see [TESTING.md](TESTING.md)), then:

```bash
pnpm exec tsc --noEmit && pnpm lint && pnpm test && pnpm build
```

## Gotchas (see [AGENTS.md](../AGENTS.md) §8)

- **`isolatedModules`:** types in **decorated** signatures (e.g. `@Inject(cfg.KEY) c: ConfigType<typeof cfg>`) must use `import type`.
- **Never return secrets** — project public columns in the repository.
- **New tables must be re-exported** from `src/database/schema.ts` or migrations/types won't see them.
- **Routes are `/api/v1/...`** — set `version: '1'` on the controller.
