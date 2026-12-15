import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  TimetableService,
  CreateTimetableSlotDto,
  UpdateTimetableSlotDto,
} from './timetable.service';

@ApiTags('Academic Timetable')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class TimetableController {
  constructor(private readonly service: TimetableService) {}

  @RequirePermissions('academics.view')
  @Get('timetable/mine')
  listMine(@CurrentUser() user: AuthUser) {
    return this.service.listMySchedule(user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('academics.view')
  @Get('classes/:courseId/timetable')
  listForCourse(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.listForCourse(courseId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('academics.timetable.manage')
  @Post('classes/:courseId/timetable')
  createSlot(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTimetableSlotDto,
  ) {
    return this.service.createSlot(courseId, user, dto);
  }

  @RequirePermissions('academics.timetable.manage')
  @Patch('timetable/:slotId')
  updateSlot(
    @Param('slotId') slotId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateTimetableSlotDto,
  ) {
    return this.service.updateSlot(slotId, user, dto);
  }

  @RequirePermissions('academics.timetable.manage')
  @Delete('timetable/:slotId')
  deleteSlot(@Param('slotId') slotId: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteSlot(slotId, user);
  }
}
