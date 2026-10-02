import { resolve } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { sql } from 'drizzle-orm';
import { AppModule } from '@app/app.module';
import { DB, type DrizzleDB } from '@app/database';
import { UsersService } from '@app/modules/users/users.service';

/**
 * Boots the real app against an ephemeral Postgres, runs the shipped
 * migrations, and verifies transactional behaviour end to end. Needs Docker.
 * Run: npm run test:integration
 */
describe('Users (integration)', () => {
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: DrizzleDB;
  let service: UsersService;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env.DATABASE_URL = container.getConnectionUri();
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    db = app.get<DrizzleDB>(DB);
    await migrate(db, {
      migrationsFolder: resolve(process.cwd(), 'src/database/migrations'),
    });

    service = app.get(UsersService);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  it('creates a user and its profile atomically', async () => {
    const user = await service.create({
      email: 'alice@example.com',
      name: 'Alice',
      password: 'password123',
      bio: 'Engineer',
    });

    const profiles = await db.execute(
      sql`select * from user_profiles where user_id = ${user.id}`,
    );
    expect(profiles.rows).toHaveLength(1);
  });

  it('rejects a duplicate email with a conflict', async () => {
    await service.create({
      email: 'bob@example.com',
      name: 'Bob',
      password: 'password123',
    });
    await expect(
      service.create({
        email: 'bob@example.com',
        name: 'Bob II',
        password: 'password123',
      }),
    ).rejects.toThrow();

    const rows = await db.execute(
      sql`select count(*)::int as count from users where email = 'bob@example.com'`,
    );
    expect((rows.rows[0] as { count: number }).count).toBe(1);
  });
});
