/**
 * Marker returned by services/repositories for paginated results.
 *
 * The global `TransformResponseInterceptor` detects it via `instanceof` and
 * flattens it into the standard paginated envelope. Anything that is NOT a
 * `Paginated` instance is wrapped as `{ success: true, data }`.
 *
 * Usage:
 *   return new Paginated(rows, { totalNumber, pageNumber, rowsPerPage });
 */
export interface PaginationInput {
  /** Total rows matching the query, across all pages. */
  totalNumber: number;
  /** 1-based current page. */
  pageNumber: number;
  /** Page size requested. */
  rowsPerPage: number;
}

export class Paginated<T> {
  constructor(
    public readonly items: T[],
    public readonly pagination: PaginationInput,
  ) {}
}
