import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { InstitutionStatus } from '../../database/entities/institution.entity';
import { SuperAdminService } from './super-admin.service';
import {
  CreatePlatformInstitutionDto,
  CreateSuperAdminAccountDto,
  InstitutionActionReasonDto,
  ProvisionInstitutionAdminDto,
  UpdatePlatformInstitutionDto,
  UpdatePlatformSettingsDto,
} from './dto/super-admin.dto';

@ApiTags('Platform Super Admin')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(RoleName.PLATFORM_SUPER_ADMIN)
@Controller('super-admin')
export class SuperAdminController {
  constructor(private readonly service: SuperAdminService) {}

  @Get('dashboard')
  @RequirePermissions('platform.dashboard.view')
  getDashboard() {
    return this.service.getDashboard();
  }

  @Get('institutions')
  @RequirePermissions('institutions.create')
  listInstitutions(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('plan') plan?: string,
  ) {
    return this.service.listInstitutions({ search, status, plan });
  }

  @Post('institutions')
  @RequirePermissions('institutions.create')
  createInstitution(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreatePlatformInstitutionDto,
    @Req() req: Request,
  ) {
    return this.service.createInstitution(actor, dto, req.ip);
  }

  @Get('institutions/:id')
  @RequirePermissions('institutions.create')
  getInstitutionDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInstitutionDetail(id);
  }

  @Patch('institutions/:id')
  @RequirePermissions('institutions.create')
  updateInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlatformInstitutionDto,
    @Req() req: Request,
  ) {
    return this.service.updateInstitution(actor, id, dto, req.ip);
  }

  @Post('institutions/:id/approve')
  @RequirePermissions('institutions.create')
  approveInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.service.transitionInstitutionStatus(
      actor,
      id,
      InstitutionStatus.ACTIVE,
      'SUPER_ADMIN_INSTITUTION_APPROVED',
      undefined,
      req.ip,
    );
  }

  @Post('institutions/:id/reject')
  @RequirePermissions('institutions.create')
  rejectInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstitutionActionReasonDto,
    @Req() req: Request,
  ) {
    return this.service.transitionInstitutionStatus(
      actor,
      id,
      InstitutionStatus.REJECTED,
      'SUPER_ADMIN_INSTITUTION_REJECTED',
      dto?.reason,
      req.ip,
    );
  }

  @Patch('institutions/:id/activate')
  @RequirePermissions('institutions.create')
  activateInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.service.transitionInstitutionStatus(
      actor,
      id,
      InstitutionStatus.ACTIVE,
      'SUPER_ADMIN_INSTITUTION_ACTIVATED',
      undefined,
      req.ip,
    );
  }

  @Patch('institutions/:id/suspend')
  @RequirePermissions('institutions.create')
  suspendInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstitutionActionReasonDto,
    @Req() req: Request,
  ) {
    return this.service.transitionInstitutionStatus(
      actor,
      id,
      InstitutionStatus.SUSPENDED,
      'SUPER_ADMIN_INSTITUTION_SUSPENDED',
      dto?.reason,
      req.ip,
    );
  }

  @Patch('institutions/:id/deactivate')
  @RequirePermissions('institutions.create')
  deactivateInstitution(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstitutionActionReasonDto,
    @Req() req: Request,
  ) {
    return this.service.transitionInstitutionStatus(
      actor,
      id,
      InstitutionStatus.DEACTIVATED,
      'SUPER_ADMIN_INSTITUTION_DEACTIVATED',
      dto?.reason,
      req.ip,
    );
  }

  @Post('institutions/:id/admins')
  @RequirePermissions('platform.users.manage')
  provisionAdmin(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProvisionInstitutionAdminDto,
    @Req() req: Request,
  ) {
    return this.service.provisionInstitutionAdmin(actor, id, dto, req.ip);
  }

  @Delete('institutions/:id/admins/:userId')
  @RequirePermissions('platform.users.manage')
  revokeAdmin(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: Request,
  ) {
    return this.service.revokeInstitutionAdmin(actor, id, userId, req.ip);
  }

  @Get('users')
  @RequirePermissions('platform.users.manage')
  listUsers(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.service.listPlatformUsers({ search, role, status, institutionId });
  }

  @Post('users/super-admins')
  @RequirePermissions('platform.users.manage')
  createSuperAdmin(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreateSuperAdminAccountDto,
    @Req() req: Request,
  ) {
    return this.service.createSuperAdminAccount(actor, dto, req.ip);
  }

  @Patch('users/:id/suspend')
  @RequirePermissions('platform.users.manage')
  suspendUser(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.service.setUserActiveStatus(actor, id, false, req.ip);
  }

  @Patch('users/:id/activate')
  @RequirePermissions('platform.users.manage')
  activateUser(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.service.setUserActiveStatus(actor, id, true, req.ip);
  }

  @Get('security-issues')
  @RequirePermissions('platform.users.manage')
  getSecurityIssues() {
    return this.service.getSecurityIssues();
  }

  @Get('settings')
  @RequirePermissions('platform.settings.manage')
  getSettings() {
    return this.service.getPlatformSettings();
  }

  @Patch('settings')
  @RequirePermissions('platform.settings.manage')
  updateSettings(
    @CurrentUser() actor: AuthUser,
    @Body() dto: UpdatePlatformSettingsDto,
    @Req() req: Request,
  ) {
    return this.service.updatePlatformSettings(actor, dto, req.ip);
  }

  @Get('audit-logs')
  @RequirePermissions('platform.audit.view')
  listAuditLogs(
    @Query('eventType') eventType?: string,
    @Query('institutionId') institutionId?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.listPlatformAuditLogs({
      eventType,
      institutionId,
      search,
      limit: limit ? Number(limit) : 60,
      offset: offset ? Number(offset) : 0,
    });
  }
}
