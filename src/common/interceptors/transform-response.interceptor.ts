import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  ApiResponse,
  PaginatedApiResponse,
  toPaginatedResponse,
} from '@app/common/dto/api-response';
import { Paginated } from '@app/common/dto/paginated';
import { RAW_RESPONSE_KEY } from '@app/common/decorators/raw-response.decorator';

/**
 * Wraps every successful controller return value in the standard envelope.
 *
 * Passed through UNTOUCHED (no envelope):
 * - a handler marked `@RawResponse()` (e.g. health checks with a fixed contract),
 * - `StreamableFile` / `Buffer` responses (file downloads, raw binary),
 * - values already in envelope shape (an object with a `success` key).
 *
 * Otherwise:
 * - a `Paginated` instance is flattened into the paginated envelope
 *   (`success`, `data`, plus top-level pagination fields),
 * - anything else becomes `{ success: true, data }`.
 *
 * Errors never reach here — they are handled by `AllExceptionsFilter`.
 */
@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<
  T,
  T | ApiResponse<T> | PaginatedApiResponse<unknown>
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<T | ApiResponse<T> | PaginatedApiResponse<unknown>> {
    const isRaw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isRaw) {
      return next.handle();
    }

    return next.handle().pipe(
      map((value) => {
        if (
          value instanceof StreamableFile ||
          Buffer.isBuffer(value) ||
          (typeof value === 'object' && value !== null && 'success' in value)
        ) {
          return value;
        }
        return value instanceof Paginated
          ? toPaginatedResponse(value.items, value.pagination)
          : { success: true as const, data: value };
      }),
    );
  }
}
