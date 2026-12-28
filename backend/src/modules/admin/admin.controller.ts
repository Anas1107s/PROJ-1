import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { AdminService, AssignRoleDto, CreateInstitutionUserDto } from './admin.service';
import { SchoolAdminWorkspaceService } from './school-admin.service';
import {
  AdminAssignClassroomMemberDto,
  AdminCommunicationPolicyDto,
  AdminCreateClassroomDto,
  AdminCreateSubjectDto,
  AdminInstitutionSettingsDto,
  AdminParentStudentLinkDto,
  AdminPublishSchoolAnnouncementDto,
  AdminTransferStudentDto,
  AdminUpdateClassroomDto,
  AdminUpdateExamScheduleDto,
  AdminUpdateUserDto,
  AdminUserMessagingRestrictionDto,
  CreateFinancialRecordDto,
  UpdateFinancialRecordDto,
} from './dto/school-admin.dto';

@ApiTags('Administration')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(RoleName.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly workspaceService: SchoolAdminWorkspaceService,
  ) {}

  @RequirePermissions('reports.institution.view')
  @Get('dashboard')
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.workspaceService.getExtendedDashboard(user.institutionId);
  }

  @RequirePermissions('users.view')
  @Get('users')
  listUsers(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('role') role?: string,
    @Query('approvalStatus') approvalStatus?: string,
  ) {
    return this.adminService.listUsers(
      user.institutionId,
      search,
      limit ? Number(limit) : 50,
      offset ? Number(offset) : 0,
      role,
      approvalStatus,
    );
  }

  @RequirePermissions('users.edit')
  @Patch('users/:id')
  updateUser(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) targetId: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.workspaceService.updateUser(user.institutionId, user.id, targetId, dto);
  }

  @RequirePermissions('users.edit')
  @Post('users/:id/approve')
  approveUser(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) targetId: string) {
    return this.workspaceService.approveOrRejectUserRegistration(user.institutionId, user.id, targetId, true);
  }

  @RequirePermissions('users.edit')
  @Post('users/:id/reject')
  rejectUser(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) targetId: string) {
    return this.workspaceService.approveOrRejectUserRegistration(user.institutionId, user.id, targetId, false);
  }

  @RequirePermissions('users.delete')
  @Delete('users/:id')
  removeUser(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) targetId: string) {
    return this.workspaceService.removeUser(user.institutionId, user.id, targetId);
  }

  @RequirePermissions('users.view')
  @Get('parent-links')
  listParentLinks(@CurrentUser() user: AuthUser) {
    return this.workspaceService.listParentStudentLinks(user.institutionId);
  }

  @RequirePermissions('users.edit')
  @Post('parent-links')
  linkParentStudent(@CurrentUser() user: AuthUser, @Body() dto: AdminParentStudentLinkDto) {
    return this.workspaceService.linkParentToStudent(user.institutionId, user.id, dto);
  }

  @RequirePermissions('users.edit')
  @Delete('parent-links/:id')
  revokeParentLink(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workspaceService.revokeParentStudentLink(user.institutionId, user.id, id);
  }

  // Classroom, Member, Transfer, & Subject Management
  @RequirePermissions('classrooms.view')
  @Get('classrooms')
  listClassrooms(@CurrentUser() user: AuthUser) {
    return this.workspaceService.listClassrooms(user.institutionId);
  }

  @RequirePermissions('classrooms.create')
  @Post('classrooms')
  createClassroom(@CurrentUser() user: AuthUser, @Body() dto: AdminCreateClassroomDto) {
    return this.workspaceService.createClassroom(user.institutionId, user.id, dto);
  }

  @RequirePermissions('classrooms.edit')
  @Patch('classrooms/:courseId')
  updateClassroom(
    @CurrentUser() user: AuthUser,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: AdminUpdateClassroomDto,
  ) {
    return this.workspaceService.updateClassroom(user.institutionId, user.id, courseId, dto);
  }

  @RequirePermissions('classrooms.delete')
  @Delete('classrooms/:courseId')
  deleteClassroom(
    @CurrentUser() user: AuthUser,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('confirm') confirm?: string,
  ) {
    return this.workspaceService.deleteClassroomConfirmed(
      user.institutionId,
      user.id,
      courseId,
      confirm === 'true',
    );
  }

  @RequirePermissions('classrooms.members.manage')
  @Post('classrooms/:courseId/members')
  assignClassroomMember(
    @CurrentUser() user: AuthUser,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: AdminAssignClassroomMemberDto,
  ) {
    return this.workspaceService.assignClassroomMember(user.institutionId, user.id, courseId, dto);
  }

  @RequirePermissions('classrooms.members.manage')
  @Post('classrooms/transfer-student')
  transferStudent(@CurrentUser() user: AuthUser, @Body() dto: AdminTransferStudentDto) {
    return this.workspaceService.transferStudentBetweenClassrooms(user.institutionId, user.id, dto);
  }

  @RequirePermissions('academics.view')
  @Get('subjects')
  listSubjects(@CurrentUser() user: AuthUser) {
    return this.workspaceService.listSubjects(user.institutionId);
  }

  @RequirePermissions('academics.departments.manage')
  @Post('subjects')
  createSubject(@CurrentUser() user: AuthUser, @Body() dto: AdminCreateSubjectDto) {
    return this.workspaceService.createSubject(user.institutionId, user.id, dto);
  }

  @RequirePermissions('academics.departments.manage')
  @Delete('subjects/:id')
  deleteSubject(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workspaceService.deleteSubject(user.institutionId, user.id, id);
  }

  @RequirePermissions('academics.view')
  @Get('timetables')
  listInstitutionTimetables(@CurrentUser() user: AuthUser) {
    return this.workspaceService.listInstitutionTimetables(user.institutionId);
  }

  // Academic Management
  @RequirePermissions('assignments.view')
  @Get('academics/overview')
  getAcademicOverview(@CurrentUser() user: AuthUser) {
    return this.workspaceService.getAcademicOverview(user.institutionId);
  }

  @RequirePermissions('academics.exams.manage')
  @Patch('academics/exams/:examId/schedule')
  updateExamSchedule(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Body() dto: AdminUpdateExamScheduleDto,
  ) {
    return this.workspaceService.updateExamSchedule(user.institutionId, user.id, examId, dto);
  }

  // Communication Policies, Moderation, & Announcements
  @RequirePermissions('messages.moderate')
  @Get('communications/overview')
  getCommunicationOverview(@CurrentUser() user: AuthUser) {
    return this.workspaceService.getCommunicationOverview(user.institutionId);
  }

  @RequirePermissions('institutions.settings.manage')
  @Patch('communications/policies')
  updateCommunicationPolicies(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminCommunicationPolicyDto,
  ) {
    return this.workspaceService.updateCommunicationPolicies(user.institutionId, user.id, dto);
  }

  @RequirePermissions('messages.moderate')
  @Delete('communications/messages/:type/:id')
  moderateMessage(
    @CurrentUser() user: AuthUser,
    @Param('type') type: 'announcement' | 'comment',
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspaceService.moderateMessage(user.institutionId, user.id, type, id);
  }

  @RequirePermissions('messages.moderate')
  @Patch('users/:id/messaging-restriction')
  restrictMessaging(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) targetId: string,
    @Body() dto: AdminUserMessagingRestrictionDto,
  ) {
    return this.workspaceService.updateUser(user.institutionId, user.id, targetId, {
      isMessagingRestricted: dto.restricted,
    });
  }

  @RequirePermissions('notifications.broadcast')
  @Post('communications/announcements')
  publishSchoolAnnouncement(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminPublishSchoolAnnouncementDto,
  ) {
    return this.workspaceService.publishSchoolAnnouncement(user.institutionId, user.id, dto);
  }

  @RequirePermissions('messages.delete')
  @Delete('communications/announcements/:id')
  deleteSchoolAnnouncement(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspaceService.deleteSchoolAnnouncement(user.institutionId, user.id, id);
  }

  // Reports & Analytics
  @RequirePermissions('reports.institution.view')
  @Get('reports')
  getReports(@CurrentUser() user: AuthUser) {
    return this.workspaceService.getComprehensiveReports(user.institutionId);
  }

  // Financial Records (Strictly School Admin Only)
  @RequirePermissions('reports.institution.view')
  @Get('financials')
  listFinancials(
    @CurrentUser() user: AuthUser,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
    @Query('partyGroup') partyGroup?: string,
  ) {
    return this.workspaceService.listFinancialRecords(user.institutionId, { recordType, status, partyGroup });
  }

  @RequirePermissions('institutions.settings.manage')
  @Post('financials')
  createFinancial(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateFinancialRecordDto,
  ) {
    return this.workspaceService.createFinancialRecord(user.institutionId, user.id, dto);
  }

  @RequirePermissions('institutions.settings.manage')
  @Patch('financials/:id')
  updateFinancial(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFinancialRecordDto,
  ) {
    return this.workspaceService.updateFinancialRecord(user.institutionId, user.id, id, dto);
  }

  @RequirePermissions('institutions.settings.manage')
  @Delete('financials/:id')
  deleteFinancial(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspaceService.deleteFinancialRecord(user.institutionId, user.id, id);
  }

  // Institution Settings
  @RequirePermissions('institutions.view')
  @Get('settings')
  getInstitutionSettings(@CurrentUser() user: AuthUser) {
    return this.workspaceService.getInstitutionSettings(user.institutionId);
  }

  @RequirePermissions('institutions.settings.manage')
  @Patch('settings')
  updateInstitutionSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminInstitutionSettingsDto,
  ) {
    return this.workspaceService.updateInstitutionSettings(user.institutionId, user.id, dto);
  }

  @RequirePermissions('users.create')
  @Post('users')
  createUser(@CurrentUser() user: AuthUser, @Body() dto: CreateInstitutionUserDto) {
    return this.adminService.createUser(user.institutionId, user.id, dto);
  }

  @RequirePermissions('users.roles.assign')
  @Post('users/:id/roles')
  assignRole(
    @CurrentUser() user: AuthUser,
    @Param('id') targetId: string,
    @Body() dto: AssignRoleDto,
  ) {
    return this.adminService.assignRole(user.institutionId, user.id, targetId, dto.role);
  }

  @RequirePermissions('users.roles.assign')
  @Delete('users/:id/roles/:role')
  revokeRole(
    @CurrentUser() user: AuthUser,
    @Param('id') targetId: string,
    @Param('role') role: RoleName,
  ) {
    return this.adminService.revokeRole(user.institutionId, user.id, targetId, role);
  }

  @RequirePermissions('users.delete')
  @Patch('users/:id/suspend')
  suspendUser(@CurrentUser() user: AuthUser, @Param('id') targetId: string) {
    return this.adminService.setUserActive(user.institutionId, user.id, targetId, false);
  }

  @RequirePermissions('users.delete')
  @Patch('users/:id/activate')
  activateUser(@CurrentUser() user: AuthUser, @Param('id') targetId: string) {
    return this.adminService.setUserActive(user.institutionId, user.id, targetId, true);
  }

  @RequirePermissions('security.firestore.recovery')
  @Post('firestore/backup')
  syncFirestoreBackup(@CurrentUser() user: AuthUser) {
    return this.adminService.syncToFirestore(user.institutionId, user.id);
  }

  @RequirePermissions('security.firestore.recovery')
  @Post('firestore/restore')
  restoreFromFirestore(@CurrentUser() user: AuthUser) {
    return this.adminService.restoreFromFirestore(user.institutionId, user.id);
  }
}
