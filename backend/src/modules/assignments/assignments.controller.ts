import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { AssignmentType } from '../../database/entities/assignment.entity';
import { AssignmentsService } from './assignments.service';
import {
  BookmarkDto,
  CreateAssignmentDto,
  CreateTopicDto,
  GrantExtensionDto,
  UpdateAssignmentDto,
} from './dto/assignments.dto';

@ApiTags('Classwork & Assignments')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, CourseAccessGuard, PermissionsGuard)
@Controller('classes/:courseId')
export class AssignmentsController {
  constructor(private readonly service: AssignmentsService) {}

  @RequirePermissions('assignments.view')
  @Get('topics')
  listTopics(@Param('courseId') courseId: string) {
    return this.service.listTopics(courseId);
  }

  @RequirePermissions('assignments.create')
  @Post('topics')
  createTopic(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTopicDto,
  ) {
    return this.service.createTopic(courseId, user, dto);
  }

  @RequirePermissions('assignments.delete')
  @Delete('topics/:topicId')
  deleteTopic(
    @Param('courseId') courseId: string,
    @Param('topicId') topicId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteTopic(courseId, topicId, user);
  }

  @RequirePermissions('assignments.view')
  @Get('classwork')
  listClasswork(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Query('topicId') topicId?: string,
    @Query('status') status?: string,
    @Query('type') type?: AssignmentType,
    @Query('search') search?: string,
    @Query('favouritesOnly') favouritesOnly?: string,
    @Query('folder') folder?: string,
  ) {
    return this.service.listClasswork(courseId, user, {
      topicId,
      status,
      type,
      search,
      favouritesOnly: favouritesOnly === 'true',
      folder,
    });
  }

  @RequirePermissions('assignments.view')
  @Get('assignments/:aid')
  getAssignment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getAssignment(courseId, aid, user);
  }

  @RequirePermissions('assignments.create')
  @Post('assignments')
  createAssignment(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAssignmentDto,
  ) {
    return this.service.createAssignment(courseId, user, dto);
  }

  @RequirePermissions('assignments.create')
  @Post('materials')
  createMaterial(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAssignmentDto,
  ) {
    dto.type = AssignmentType.MATERIAL;
    return this.service.createAssignment(courseId, user, dto);
  }

  @RequirePermissions('assignments.create')
  @Post('questions')
  createQuestion(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAssignmentDto,
  ) {
    dto.type = AssignmentType.QUESTION;
    return this.service.createAssignment(courseId, user, dto);
  }

  @RequirePermissions('assignments.edit')
  @Patch('assignments/:aid')
  updateAssignment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.service.updateAssignment(courseId, aid, user, dto);
  }

  @RequirePermissions('assignments.create')
  @Post('assignments/reuse/:sourceId')
  reusePost(
    @Param('courseId') courseId: string,
    @Param('sourceId') sourceId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reusePost(courseId, sourceId, user);
  }

  @RequirePermissions('assignments.delete')
  @Delete('assignments/:aid')
  deleteAssignment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteAssignment(courseId, aid, user);
  }

  @RequirePermissions('assignments.view')
  @Post('assignments/:aid/bookmark')
  toggleBookmark(
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: BookmarkDto,
  ) {
    return this.service.toggleBookmark(aid, user, dto);
  }

  @RequirePermissions('messages.view')
  @Get('assignments/:aid/comments')
  listComments(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.listAssignmentComments(courseId, aid, user);
  }

  @RequirePermissions('messages.comment')
  @Post('assignments/:aid/comments')
  addComment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body('content') content: string,
  ) {
    return this.service.addAssignmentComment(courseId, aid, user, content);
  }

  @RequirePermissions('assignments.edit')
  @Get('assignments/:aid/extensions')
  listExtensions(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.listExtensions(courseId, aid, user);
  }

  @RequirePermissions('assignments.edit')
  @Post('assignments/:aid/extensions')
  grantExtension(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: GrantExtensionDto,
  ) {
    return this.service.grantExtension(courseId, aid, user, dto);
  }

  @RequirePermissions('assignments.view')
  @Get('assignments/:aid/history')
  getHistory(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getContentHistory(courseId, aid, user);
  }
}
