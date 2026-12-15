import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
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
  ExamsService,
  CreateQuestionDto,
  CreateExamDto,
  AutosaveAnswerDto,
  ManualGradeAnswerDto,
} from './exams.service';

@ApiTags('Examinations & Question Bank')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class ExamsController {
  constructor(private readonly service: ExamsService) {}

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('academics.exams.manage')
  @Post('classes/:courseId/questions-bank')
  createQuestion(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateQuestionDto,
  ) {
    return this.service.createQuestion(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('academics.exams.manage')
  @Get('classes/:courseId/questions-bank')
  listQuestions(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
  ) {
    return this.service.listQuestionBank(courseId, user, search);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('academics.exams.manage')
  @Post('classes/:courseId/exams')
  createExam(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExamDto,
  ) {
    return this.service.createExam(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('assignments.view')
  @Get('classes/:courseId/exams')
  listExams(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.listExams(courseId, user);
  }

  @RequirePermissions('academics.exams.take')
  @Post('exams/:examId/attempts')
  startAttempt(@Param('examId') examId: string, @CurrentUser() user: AuthUser) {
    return this.service.startAttempt(examId, user);
  }

  @RequirePermissions('academics.exams.take')
  @Patch('exam-attempts/:attemptId/answers')
  autosaveAnswer(
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AutosaveAnswerDto,
  ) {
    return this.service.autosaveAnswer(attemptId, user, dto);
  }

  @RequirePermissions('academics.exams.take')
  @Post('exam-attempts/:attemptId/submit')
  submitAttempt(@Param('attemptId') attemptId: string, @CurrentUser() user: AuthUser) {
    return this.service.submitAttempt(attemptId, user);
  }

  @RequirePermissions('academics.exams.manage')
  @Patch('exam-attempts/:attemptId/questions/:questionId/grade')
  manualGrade(
    @Param('attemptId') attemptId: string,
    @Param('questionId') questionId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ManualGradeAnswerDto,
  ) {
    return this.service.manualGradeAnswer(attemptId, questionId, user, dto);
  }

  @RequirePermissions('academics.exams.manage', 'grades.publish')
  @Post('exams/:examId/release-results')
  releaseResults(@Param('examId') examId: string, @CurrentUser() user: AuthUser) {
    return this.service.releaseResults(examId, user);
  }

  @RequireAnyPermission('academics.exams.take', 'academics.exams.manage')
  @Get('exam-attempts/:attemptId/result')
  getResult(@Param('attemptId') attemptId: string, @CurrentUser() user: AuthUser) {
    return this.service.getAttemptResult(attemptId, user);
  }

  @RequirePermissions('academics.exams.manage')
  @Get('exams/:examId/analysis')
  getAnalysis(@Param('examId') examId: string, @CurrentUser() user: AuthUser) {
    return this.service.getQuestionAnalysis(examId, user);
  }
}
