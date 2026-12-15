import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { RbacService } from './rbac.service';

export class PermissionToggleDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  code: string;

  @IsBoolean()
  granted: boolean;
}

export class UpdateRolePermissionsDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionToggleDto)
  updates: PermissionToggleDto[];
}

export class CreateInstitutionPlatformDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  slug: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;
}

export class UpdateInstitutionStatusDto {
  @IsBoolean()
  isActive: boolean;
}

export class PlatformAssignRoleDto {
  @IsUUID()
  userId: string;

  @IsEnum(RoleName)
  role: RoleName;

  @IsOptional()
  @IsUUID()
  institutionId?: string;
}

@ApiTags('RBAC & Permissions')
@ApiBearerAuth()
@Controller('rbac')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  /**
   * Returns current authenticated user's roles, scope, and effective permissions.
   */
  @Get('me')
  async getMyPermissions(@CurrentUser() user: AuthUser) {
    const effective = await this.rbacService.getEffectivePermissionsForUser(user);
    return {
      userId: user.id,
      institutionId: user.institutionId,
      roles: user.roles,
      permissions: Array.from(effective).sort(),
    };
  }

  /**
   * Returns the centralized permission catalog grouped across all 13 categories.
   */
  @Get('catalog')
  @RequirePermissions('permissions.manage')
  async getCatalog() {
    return this.rbacService.getPermissionCatalog();
  }

  /**
   * Returns default vs institution-effective permission matrix for all roles.
   */
  @Get('roles')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('permissions.manage')
  async getRoleMatrix(
    @CurrentUser() user: AuthUser,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.rbacService.getRolePermissionsMatrix(user, institutionId);
  }

  /**
   * Customizes permissions for a specific role inside the authorized institution.
   */
  @Patch('roles/:roleCode/permissions')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('permissions.manage')
  async updateRolePermissions(
    @CurrentUser() user: AuthUser,
    @Param('roleCode') roleCode: string,
    @Body() dto: UpdateRolePermissionsDto,
    @Req() req: Request,
  ) {
    return this.rbacService.updateInstitutionRolePermissions(
      user,
      roleCode,
      dto.updates,
      dto.institutionId,
      req.ip,
    );
  }

  /**
   * Resets a role's institution-specific overrides back to platform defaults.
   */
  @Post('roles/:roleCode/permissions/reset')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('permissions.manage')
  async resetRolePermissions(
    @CurrentUser() user: AuthUser,
    @Param('roleCode') roleCode: string,
    @Query('institutionId') institutionId: string | undefined,
    @Req() req: Request,
  ) {
    return this.rbacService.resetInstitutionRolePermissions(
      user,
      roleCode,
      institutionId,
      req.ip,
    );
  }

  /**
   * Platform Super Admin: list all schools/institutions across the platform.
   */
  @Get('platform/institutions')
  @Roles(RoleName.PLATFORM_SUPER_ADMIN)
  @RequirePermissions('institutions.create')
  async listAllInstitutions() {
    return this.rbacService.listAllInstitutions();
  }

  /**
   * Platform Super Admin: create/provision a new institution.
   */
  @Post('platform/institutions')
  @Roles(RoleName.PLATFORM_SUPER_ADMIN)
  @RequirePermissions('institutions.create')
  async createInstitution(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInstitutionPlatformDto,
    @Req() req: Request,
  ) {
    return this.rbacService.createInstitutionAsSuperAdmin(user, dto, req.ip);
  }

  /**
   * Platform Super Admin: enable or suspend an institution.
   */
  @Patch('platform/institutions/:id/status')
  @Roles(RoleName.PLATFORM_SUPER_ADMIN)
  @RequirePermissions('institutions.create')
  async updateInstitutionStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) institutionId: string,
    @Body() dto: UpdateInstitutionStatusDto,
    @Req() req: Request,
  ) {
    return this.rbacService.updateInstitutionStatusAsSuperAdmin(
      user,
      institutionId,
      dto.isActive,
      req.ip,
    );
  }

  /**
   * Assigns a role securely (School Admin within own institution, Platform Super Admin across institutions).
   */
  @Post('roles/assign')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('users.roles.assign')
  async assignRole(
    @CurrentUser() user: AuthUser,
    @Body() dto: PlatformAssignRoleDto,
    @Req() req: Request,
  ) {
    return this.rbacService.assignUserRoleSecure(
      user,
      dto.userId,
      dto.role,
      dto.institutionId,
      req.ip,
    );
  }

  /**
   * Revokes a role securely and terminates stale active sessions.
   */
  @Delete('roles/revoke')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('users.roles.assign')
  async revokeRole(
    @CurrentUser() user: AuthUser,
    @Body() dto: PlatformAssignRoleDto,
    @Req() req: Request,
  ) {
    return this.rbacService.revokeUserRoleSecure(
      user,
      dto.userId,
      dto.role,
      dto.institutionId,
      req.ip,
    );
  }
}
