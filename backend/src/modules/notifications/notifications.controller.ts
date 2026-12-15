import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  NotificationsService,
  RegisterFcmTokenDto,
  UpdateNotificationSettingDto,
} from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @RequirePermissions('notifications.view')
  @Get('notifications')
  list(
    @CurrentUser() user: AuthUser,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.listForUser(
      user.id,
      unreadOnly === 'true',
      limit ? Number(limit) : 50,
      offset ? Number(offset) : 0,
    );
  }

  @RequirePermissions('notifications.view')
  @Patch('notifications/:id/read')
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markRead(user.id, id, true);
  }

  @RequirePermissions('notifications.view')
  @Post('notifications/read-all')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.service.markAllRead(user.id);
  }

  @RequirePermissions('notifications.settings.manage')
  @Get('notification-settings')
  getSettings(@CurrentUser() user: AuthUser) {
    return this.service.getSettings(user.id);
  }

  @RequirePermissions('notifications.settings.manage')
  @Patch('notification-settings')
  updateSetting(@CurrentUser() user: AuthUser, @Body() dto: UpdateNotificationSettingDto) {
    return this.service.upsertSetting(user.id, dto);
  }

  @RequirePermissions('notifications.view')
  @Post('fcm/register-token')
  registerToken(@CurrentUser() user: AuthUser, @Body() dto: RegisterFcmTokenDto) {
    return this.service.registerFcmToken(user.id, dto);
  }

  @RequirePermissions('notifications.view')
  @Get('notifications/email-status')
  getEmailStatus() {
    return this.service.getEmailStatus();
  }

  @RequirePermissions('notifications.broadcast')
  @Post('notifications/test-email')
  async testEmail(@CurrentUser() user: AuthUser) {
    const sent = await this.service.sendEmail(
      user.email,
      'SMTP Test Notification',
      `Hello ${user.displayName},\n\nYour SmartClass SMTP email transport is working properly.`,
    );
    return { sent, recipient: user.email, ...this.service.getEmailStatus() };
  }
}
