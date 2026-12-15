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
  AttendanceService,
  CreateAttendanceSessionDto,
  RecordAttendanceDto,
} from './attendance.service';

@ApiTags('Attendance')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('attendance.mark')
  @Post('classes/:courseId/attendance-sessions')
  createSession(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAttendanceSessionDto,
  ) {
    return this.service.createSession(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('attendance.view')
  @Get('classes/:courseId/attendance-sessions')
  listSessions(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.listSessions(courseId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('reports.class.view')
  @Get('classes/:courseId/attendance/report')
  getCourseReport(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.getCourseAttendanceReport(courseId, user);
  }

  @RequireAnyPermission('attendance.mark', 'attendance.edit')
  @Patch('attendance-sessions/:sid/records')
  record(
    @Param('sid') sid: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: RecordAttendanceDto,
  ) {
    return this.service.recordAttendance(sid, user, dto);
  }

  @RequireAnyPermission('attendance.view', 'parent.progress.view')
  @Get('students/:uid/attendance-summary')
  getSummary(
    @Param('uid') uid: string,
    @CurrentUser() user: AuthUser,
    @Query('courseId') courseId?: string,
  ) {
    const targetId = uid === 'me' ? user.id : uid;
    return this.service.getStudentSummary(targetId, user, courseId);
  }
}
