import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Example param decorator: pulls the authenticated user off the request.
 * `@Get() me(@CurrentUser() user: AuthUser) {}`
 * (Populated by your auth guard once you wire authentication.)
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { user?: unknown }>();
    return request.user;
  },
);
