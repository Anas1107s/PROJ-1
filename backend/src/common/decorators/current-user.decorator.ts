import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleName } from '../../database/entities/user-role.entity';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  institutionId: string;
  roles: RoleName[];
  sessionId: string;
  isActive: boolean;
  permissions?: string[];
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;
    return data && user ? user[data] : user;
  },
);
