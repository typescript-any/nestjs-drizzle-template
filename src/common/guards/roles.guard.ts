import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ROLES_KEY } from '@app/common/decorators/roles.decorator';
import type { AuthUser } from '@app/modules/auth/auth.types';

/**
 * Allows the request if the user holds AT LEAST ONE of the roles declared with
 * `@Roles(...)`. Runs after JwtAuthGuard, so `request.user` is populated.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const held = user?.roles ?? [];
    if (required.some((role) => held.includes(role))) {
      return true;
    }
    throw new ForbiddenException('Insufficient role');
  }
}
