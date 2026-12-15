import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { IntegrationsService, ConfigureIntegrationDto } from './integrations.service';

@ApiTags('Integrations & Calendar')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}

  @RequirePermissions('institutions.view')
  @Get('integrations')
  list(@CurrentUser() user: AuthUser) {
    return this.service.listIntegrations(user.institutionId);
  }

  @RequirePermissions('institutions.settings.manage')
  @Post('integrations')
  configure(@CurrentUser() user: AuthUser, @Body() dto: ConfigureIntegrationDto) {
    return this.service.configureIntegration(user, dto);
  }

  @RequirePermissions('academics.view')
  @Get('calendar/events')
  getCalendar(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.service.getCalendarEvents(user, from, to, courseId);
  }

  @RequirePermissions('reports.export')
  @Get('classes/:courseId/export')
  exportCourse(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.exportCoursePackage(courseId, user);
  }
}
