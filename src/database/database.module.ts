import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import databaseConfig from '@app/config/database.config';
import * as schema from './schema';
import { DB } from './db.decorator';

/** DI token for the underlying pg Pool (used only here, for graceful shutdown). */
const PG_POOL = Symbol('PG_POOL');

/**
 * Owns the database connection as a first-class provider.
 *
 * The driver is isolated to THIS file: to target serverless/edge, swap the
 * `pg` Pool for `@neondatabase/serverless` and hand it to `drizzle()`.
 * Nothing downstream changes.
 */
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [databaseConfig.KEY],
      useFactory: (config: ConfigType<typeof databaseConfig>) =>
        new Pool({ connectionString: config.url, max: config.poolMax }),
    },
    {
      provide: DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool) =>
        drizzle(pool, {
          schema,
          logger: process.env.NODE_ENV === 'development',
        }),
    },
  ],
  exports: [DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
