/**
 * Central re-export of every module's schema.
 *
 * Each module OWNS its own tables (defined in `modules/<name>/<name>.schema.ts`).
 * This barrel exists only so drizzle-kit and the `DrizzleDB` type can see the
 * full schema in one place. Add a module's schema export here when you create it.
 */
export * from '@app/modules/users/users.schema';
export * from '@app/modules/files/files.schema';
export * from '@app/modules/auth/auth.schema';
