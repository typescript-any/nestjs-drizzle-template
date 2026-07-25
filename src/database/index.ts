/**
 * Public surface of the database layer.
 *
 * Import from `@app/database` — never reach into individual files.
 * Migrations (`./migrations`) and the schema barrel (`./schema`, used by
 * drizzle-kit) are intentionally not re-exported here.
 */
export * from './database.module';
export * from './db.decorator';
export * from './types';
export * from './db-errors';
