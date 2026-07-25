/**
 * Driver-agnostic helpers for classifying database errors.
 *
 * Callers ask *what kind* of failure happened (`isUniqueViolation(...)`) and
 * never see driver-specific codes. The Postgres SQLSTATE codes below are an
 * implementation detail — swap the driver and only this file changes; consuming
 * code stays the same.
 * PG codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
 */

/** Internal to this file — never exported. */
const PG_CODE = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  NOT_NULL_VIOLATION: '23502',
} as const;

function hasCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === code
  );
}

/** A row violated a unique constraint. */
export function isUniqueViolation(error: unknown): boolean {
  return hasCode(error, PG_CODE.UNIQUE_VIOLATION);
}

/** A row referenced a missing foreign key. */
export function isForeignKeyViolation(error: unknown): boolean {
  return hasCode(error, PG_CODE.FOREIGN_KEY_VIOLATION);
}

/** A required (non-null) column was missing. */
export function isNotNullViolation(error: unknown): boolean {
  return hasCode(error, PG_CODE.NOT_NULL_VIOLATION);
}
