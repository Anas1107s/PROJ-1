import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  EnrollmentsService,
  AddDirectMemberDto,
  CreateInvitationDto,
  AcceptInvitationDto,
  MuteMemberDto,
  BulkMuteDto,
} from './enrollments.service';

@ApiTags('Enrollments & People')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class EnrollmentsController {
  constructor(private readonly service: EnrollmentsService) {}

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.view')
  @Get('classes/:courseId/members')
  listMembers(@Param('courseId') courseId: string, @CurrentUser() user: AuthUser) {
    return this.service.listMembers(courseId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.members.add')
  @Post('classes/:courseId/members/direct')
  addStudentDirect(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AddDirectMemberDto,
  ) {
    return this.service.addStudentDirect(courseId, user, dto.email);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.members.add')
  @Post('classes/:courseId/invitations')
  createInvitation(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.service.createInvitation(courseId, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.members.manage')
  @Get('classes/:courseId/invitations')
  listPending(@Param('courseId') courseId: string) {
    return this.service.listPendingInvitations(courseId);
  }

  @RequirePermissions('classrooms.join')
  @Get('invitations/mine')
  listMine(@CurrentUser() user: AuthUser) {
    return this.service.listMyInvitations(user);
  }

  @RequirePermissions('classrooms.join')
  @Post('invitations/accept')
  accept(@Body() dto: AcceptInvitationDto, @CurrentUser() user: AuthUser) {
    return this.service.acceptInvitation(dto.token, user);
  }

  @RequirePermissions('classrooms.join')
  @Post('invitations/:id/decline')
  decline(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.declineInvitation(id, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('messages.moderate')
  @Patch('classes/:courseId/members/:userId/mute')
  muteMember(
    @Param('courseId') courseId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: MuteMemberDto,
  ) {
    return this.service.muteMember(courseId, targetUserId, user, dto.isMuted);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.members.remove')
  @Delete('classes/:courseId/members/:userId')
  removeMember(
    @Param('courseId') courseId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.removeMember(courseId, targetUserId, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('messages.moderate')
  @Post('classes/:courseId/members/bulk-mute')
  bulkMute(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: BulkMuteDto,
  ) {
    return this.service.bulkMuteMembers(courseId, user, dto);
  }
}
