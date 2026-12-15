import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { ClassesService } from './classes.service';
import { StudentDirectMessageDto, TeacherDirectMessageDto } from './dto/classes.dto';

@ApiTags('Dashboard')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly classesService: ClassesService) {}

  @RequirePermissions('classrooms.view')
  @Get('student')
  studentDashboard(@CurrentUser() user: AuthUser) {
    return this.classesService.getStudentDashboard(user);
  }

  @RequirePermissions('reports.class.view')
  @Get('teacher')
  teacherDashboard(@CurrentUser() user: AuthUser) {
    return this.classesService.getTeacherDashboard(user);
  }

  @RequirePermissions('classrooms.view')
  @Get('teacher/students/:studentId')
  teacherStudentProfile(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classesService.getTeacherStudentProfile(studentId, user);
  }

  @RequireAnyPermission('messages.post', 'messages.parents', 'messages.teachers')
  @Post('teacher/direct-message')
  sendDirectMessage(
    @CurrentUser() user: AuthUser,
    @Body() dto: TeacherDirectMessageDto,
  ) {
    return this.classesService.sendTeacherDirectMessage(user, dto);
  }

  @RequireAnyPermission('messages.teachers', 'messages.classmates', 'messages.post')
  @Post('student/direct-message')
  sendStudentDirectMessage(
    @CurrentUser() user: AuthUser,
    @Body() dto: StudentDirectMessageDto,
  ) {
    return this.classesService.sendStudentDirectMessage(user, dto);
  }
}
