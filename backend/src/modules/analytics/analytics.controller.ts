import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  RequirePermissions,
  RequireAnyPermission,
} from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly service: AnalyticsService) {}

  @RequireAnyPermission('reports.view', 'reports.class.view', 'parent.progress.view')
  @Get('student/:uid')
  studentAnalytics(@Param('uid') uid: string, @CurrentUser() user: AuthUser) {
    const target = uid === 'me' ? user.id : uid;
    return this.service.getStudentAnalytics(target, user);
  }

  @RequirePermissions('reports.class.view')
  @Get('class/:cid')
  classAnalytics(@Param('cid') cid: string, @CurrentUser() user: AuthUser) {
    return this.service.getClassAnalytics(cid, user);
  }

  @Get('institution/:iid')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('reports.institution.view')
  institutionAnalytics(@Param('iid') iid: string, @CurrentUser() user: AuthUser) {
    const targetInst = iid === 'current' ? user.institutionId : iid;
    return this.service.getInstitutionAnalytics(targetInst, user);
  }
}
