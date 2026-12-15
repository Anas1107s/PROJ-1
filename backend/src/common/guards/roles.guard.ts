import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../decorators/current-user.decorator';

/**
 * Server-side RBAC Guard (Deny-by-default when @Roles is specified).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;
    if (!user || !user.roles) {
      throw new ForbiddenException('Access denied: missing role context');
    }

    const isPlatformSuperAdmin = user.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    const hasRole = requiredRoles.some((role) => {
      if (user.roles.includes(role)) {
        return true;
      }
      // Platform Super Admin inherits School Administrator route access,
      // whereas ADMIN never inherits PLATFORM_SUPER_ADMIN routes.
      if (role === RoleName.ADMIN && isPlatformSuperAdmin) {
        return true;
      }
      return false;
    });
    if (!hasRole) {
      throw new ForbiddenException('Access denied: insufficient privileges');
    }
    return true;
  }
}
