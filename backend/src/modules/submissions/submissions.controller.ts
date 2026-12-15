import {
  Body, Controller, Get, Param, Patch, Post, Query, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import {
  SubmissionsService,
  SaveSubmissionDraftDto,
  TurnInSubmissionDto,
  PrivateCommentDto,
} from './submissions.service';

@ApiTags('Submissions')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class SubmissionsController {
  constructor(private readonly service: SubmissionsService) {}

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.view')
  @Get('classes/:courseId/assignments/:aid/my-submission')
  getMySubmission(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getMySubmission(courseId, aid, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.evaluate')
  @Get('classes/:courseId/assignments/:aid/submissions')
  listForAssignment(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Query('status') status?: SubmissionStatus,
  ) {
    return this.service.listForAssignment(courseId, aid, user, status);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.submit')
  @Patch('classes/:courseId/assignments/:aid/my-submission/draft')
  saveDraft(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveSubmissionDraftDto,
  ) {
    return this.service.saveDraft(courseId, aid, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.submit')
  @Post('classes/:courseId/assignments/:aid/turn-in')
  turnIn(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: TurnInSubmissionDto,
  ) {
    return this.service.turnIn(courseId, aid, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.submit')
  @Post('classes/:courseId/assignments/:aid/unsubmit')
  unsubmit(
    @Param('courseId') courseId: string,
    @Param('aid') aid: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.unsubmit(courseId, aid, user);
  }

  @RequirePermissions('assignments.view')
  @Get('submissions/:id')
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getSubmissionById(id, user);
  }

  @RequirePermissions('messages.comment')
  @Post('submissions/:id/comments')
  addPrivateComment(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: PrivateCommentDto,
  ) {
    return this.service.addPrivateComment(id, user, dto);
  }

  @RequirePermissions('assignments.evaluate')
  @Post('submissions/:id/similarity')
  analyzeSimilarity(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.analyzeSimilarity(id, user);
  }
}
