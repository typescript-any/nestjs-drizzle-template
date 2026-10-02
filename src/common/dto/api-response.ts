import type { PaginationInput } from './paginated';

/** Standard success envelope for a single value or object. */
export interface ApiResponse<T> {
  success: true;
  data: T;
}

/** Standard success envelope for a paginated list (fields at top level). */
export interface PaginatedApiResponse<T> {
  success: true;
  data: T[];
  totalNumber: number;
  pageNumber: number;
  rowsPerPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/** A single field-level validation problem (from Zod). */
export interface ValidationIssue {
  path: string;
  message: string;
}

/** Standard error envelope, emitted by AllExceptionsFilter. */
export interface ApiErrorResponse {
  success: false;
  error: {
    statusCode: number;
    message: string | string[];
    /** Present only for validation failures: the per-field issues. */
    details?: ValidationIssue[];
  };
}

/** Builds the flattened paginated envelope, computing derived fields. */
export function toPaginatedResponse<T>(
  items: T[],
  pagination: PaginationInput,
): PaginatedApiResponse<T> {
  const { totalNumber, pageNumber, rowsPerPage } = pagination;
  const totalPages = rowsPerPage > 0 ? Math.ceil(totalNumber / rowsPerPage) : 0;
  return {
    success: true,
    data: items,
    totalNumber,
    pageNumber,
    rowsPerPage,
    totalPages,
    hasNextPage: pageNumber < totalPages,
    hasPreviousPage: pageNumber > 1 && totalPages > 0,
  };
}
