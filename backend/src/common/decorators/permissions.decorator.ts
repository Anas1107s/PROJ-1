import { applyDecorators, SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'rbac_permissions';
export const PERMISSIONS_MODE_KEY = 'rbac_permissions_mode';

export type PermissionMatchMode = 'ALL' | 'ANY';

/**
 * Requires ALL listed permissions under the user's role(s) and institution scope.
 * Enforced by PermissionsGuard using default-deny semantics.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * Requires AT LEAST ONE of the listed permissions (useful for shared endpoints
 * where e.g. either self-progress or class-level reporting permission suffices).
 */
export const RequireAnyPermission = (...permissions: string[]) =>
  applyDecorators(
    SetMetadata(PERMISSIONS_KEY, permissions),
    SetMetadata(PERMISSIONS_MODE_KEY, 'ANY' as PermissionMatchMode),
  );
