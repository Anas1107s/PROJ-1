import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  PERMISSIONS_KEY,
  PERMISSIONS_MODE_KEY,
  PermissionMatchMode,
} from '../decorators/permissions.decorator';
import { AuthUser } from '../decorators/current-user.decorator';
import { RbacService } from '../../modules/rbac/rbac.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional()
    @Inject(forwardRef(() => RbacService))
    private readonly rbacService?: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const matchMode =
      this.reflector.getAllAndOverride<PermissionMatchMode>(PERMISSIONS_MODE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) || 'ALL';

    const request = context.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;

    if (!user || !user.id || !user.isActive || !Array.isArray(user.roles) || user.roles.length === 0) {
      throw new ForbiddenException('Access denied: missing or inactive authorization context');
    }

    if (!this.rbacService) {
      // Strict default-deny if centralized RBAC service is not wired
      throw new ForbiddenException('Access denied: centralized RBAC service unavailable');
    }

    const effective = await this.rbacService.assertUserHasPermissions(
      user,
      requiredPermissions,
      {
        mode: matchMode,
        ipAddress: request.ip,
        resourcePath: `${request.method} ${request.originalUrl || request.url}`,
      },
    );

    user.permissions = Array.from(effective);
    return true;
  }
}
