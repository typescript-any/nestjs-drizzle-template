import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
} from 'drizzle-orm/pg-core';

/**
 * Metadata for every object stored in S3-compatible storage. The bytes live in
 * the bucket; this row is the queryable record (who/what/when, the storage key,
 * and an integrity checksum).
 *
 * `uploadedBy` is a loose reference to a user id (no hard FK) to keep the files
 * module decoupled from the users module's schema. The auth module populates it.
 */
export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: varchar('key', { length: 1024 }).notNull().unique(),
  bucket: varchar('bucket', { length: 255 }).notNull(),
  originalName: varchar('original_name', { length: 512 }).notNull(),
  mimeType: varchar('mime_type', { length: 255 }).notNull(),
  size: integer('size').notNull(),
  /** SHA-256 hex of the uploaded bytes — detects corruption / duplicates. */
  checksum: varchar('checksum', { length: 64 }).notNull(),
  uploadedBy: uuid('uploaded_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type FileRecord = typeof files.$inferSelect;
