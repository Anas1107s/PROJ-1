import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  GuardianService,
  LinkGuardianDto,
  RequestGuardianDto,
  GuardianConsentDto,
  GuardianDirectMessageDto,
} from './guardian.service';

@ApiTags('Guardian')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('guardian')
export class GuardianController {
  constructor(private readonly service: GuardianService) {}

  @RequirePermissions('parent.links.approve')
  @Post('relationships')
  link(@CurrentUser() user: AuthUser, @Body() dto: LinkGuardianDto) {
    return this.service.createOrApproveRelationship(user, dto);
  }

  @RequirePermissions('parent.links.request')
  @Post('request')
  requestLink(@CurrentUser() user: AuthUser, @Body() dto: RequestGuardianDto) {
    return this.service.requestLink(user, dto);
  }

  @RequirePermissions('parent.links.view')
  @Get('my-requests')
  listMyRequests(@CurrentUser() user: AuthUser) {
    return this.service.listMyRequests(user);
  }

  @RequirePermissions('parent.links.approve')
  @Post('relationships/:id/consent')
  respondConsent(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: GuardianConsentDto,
  ) {
    return this.service.respondConsent(id, user, dto.decision);
  }

  @RequirePermissions('parent.progress.view')
  @Get('progress-summary')
  getProgressSummary(@CurrentUser() user: AuthUser) {
    return this.service.getProgressSummaries(user);
  }

  @RequirePermissions('parent.progress.view')
  @Get('dashboard')
  getDashboard(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ) {
    return this.service.getGuardianDashboard(user, studentId);
  }

  @RequirePermissions('parent.progress.view')
  @Get('children/:studentId/overview')
  getChildOverview(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.service.getChildOverview(user, studentId);
  }

  @RequirePermissions('parent.reports.download')
  @Get('children/:studentId/report')
  downloadChildReport(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.service.downloadChildReport(user, studentId);
  }

  @RequirePermissions('parent.messages.teachers')
  @Post('direct-message')
  messageTeacher(
    @CurrentUser() user: AuthUser,
    @Body() dto: GuardianDirectMessageDto,
  ) {
    return this.service.sendTeacherMessage(user, dto);
  }
}
