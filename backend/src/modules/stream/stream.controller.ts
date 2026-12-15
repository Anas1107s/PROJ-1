import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  RequirePermissions,
  RequireAnyPermission,
} from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  StreamService,
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
  CreateCommentDto,
  ReportMessageDto,
} from './stream.service';

@ApiTags('Stream')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, CourseAccessGuard, PermissionsGuard)
@Controller('classes/:courseId/announcements')
export class StreamController {
  constructor(private readonly service: StreamService) {}

  @RequirePermissions('messages.view')
  @Get()
  list(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Query('filter') filter?: 'all' | 'announcements' | 'deadlines' | 'important' | 'pinned' | 'drafts',
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.listStream(
      courseId,
      user,
      filter,
      limit ? Number(limit) : 30,
      offset ? Number(offset) : 0,
    );
  }

  @RequirePermissions('messages.post')
  @Post()
  create(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.service.createAnnouncement(courseId, user, dto);
  }

  @RequireAnyPermission('messages.moderate', 'messages.edit.own')
  @Patch(':aid')
  update(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.service.updateAnnouncement(courseId, aid, user, dto);
  }

  @RequirePermissions('messages.moderate')
  @Post(':aid/pin')
  togglePin(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.togglePin(courseId, aid, user);
  }

  @RequireAnyPermission('messages.delete', 'messages.delete.own')
  @Delete(':aid')
  remove(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteAnnouncement(courseId, aid, user);
  }

  @RequirePermissions('messages.comment')
  @Post(':aid/comments')
  addComment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.service.addComment(courseId, aid, user, dto);
  }

  @RequirePermissions('messages.view')
  @Post(':aid/report')
  reportMessage(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReportMessageDto,
  ) {
    return this.service.reportAnnouncement(courseId, aid, user, dto);
  }
}
