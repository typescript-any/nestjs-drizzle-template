import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PERMISSIONS_KEY } from '@app/common/decorators/permissions.decorator';
import type { AuthUser } from '@app/modules/auth/auth.types';

/**
 * Allows the request only if the user holds ALL permissions declared with
 * `@RequirePermissions(...)`. Runs after JwtAuthGuard.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const held = new Set(user?.permissions ?? []);
    if (required.every((perm) => held.has(perm))) {
      return true;
    }
    throw new ForbiddenException('Insufficient permissions');
  }
}
