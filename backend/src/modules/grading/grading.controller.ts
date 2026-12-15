import {
  Body, Controller, Get, Param, Patch, Post, Res, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  RequirePermissions,
  RequireAnyPermission,
} from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  GradingService,
  EnterGradeDto,
  ReturnSubmissionDto,
  CreateGradingCategoryDto,
  UpdateGradingSettingsDto,
  CreateCommentBankDto,
} from './grading.service';

@ApiTags('Grading & Gradebook')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class GradingController {
  constructor(private readonly service: GradingService) {}

  @RequirePermissions('assignments.evaluate')
  @Patch('submissions/:sid/grade')
  gradeSubmission(
    @Param('sid') sid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: EnterGradeDto,
  ) {
    return this.service.gradeSubmission(sid, user, dto);
  }

  @RequirePermissions('assignments.evaluate', 'grades.publish')
  @Post('submissions/:sid/return')
  returnSubmission(
    @Param('sid') sid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReturnSubmissionDto,
  ) {
    return this.service.returnSubmission(sid, user, dto);
  }

  @RequireAnyPermission('assignments.evaluate', 'assignments.view')
  @Get('grades/:gid/history')
  getHistory(@Param('gid') gid: string, @CurrentUser() user: AuthUser) {
    return this.service.getGradeHistory(gid, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('reports.class.view')
  @Get('classes/:courseId/gradebook')
  getGradebook(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.getGradebook(courseId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('reports.export')
  @Get('classes/:courseId/grades/export')
  async exportCsv(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const csv = await this.service.exportGradebookCsv(courseId, user);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="gradebook-${courseId}.csv"`);
    res.send(csv);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.edit')
  @Patch('classes/:courseId/grading-settings')
  updateSettings(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateGradingSettingsDto,
  ) {
    return this.service.updateGradingSettings(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.edit')
  @Post('classes/:courseId/grading-categories')
  addCategory(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateGradingCategoryDto,
  ) {
    return this.service.addGradingCategory(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.evaluate')
  @Get('classes/:courseId/comment-bank')
  listCommentBank(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.listCommentBank(courseId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.evaluate')
  @Post('classes/:courseId/comment-bank')
  addCommentBank(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommentBankDto,
  ) {
    return this.service.addCommentBankEntry(courseId, user, dto);
  }
}
