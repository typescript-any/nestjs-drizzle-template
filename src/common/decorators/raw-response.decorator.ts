import { SetMetadata } from '@nestjs/common';

export const RAW_RESPONSE_KEY = 'rawResponse';

/**
 * Opt a handler out of the standard `{ success, data }` envelope.
 *
 * Use for endpoints whose body shape is dictated by an external contract —
 * e.g. `@nestjs/terminus` health checks, which monitoring probes parse directly.
 */
export const RawResponse = (): MethodDecorator =>
  SetMetadata(RAW_RESPONSE_KEY, true);
