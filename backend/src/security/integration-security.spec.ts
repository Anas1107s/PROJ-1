import { ExecutionContext, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from '../modules/rbac/rbac.service';
import { DEFAULT_ROLE_PERMISSIONS, SYSTEM_ROLE_DEFINITIONS } from '../modules/rbac/rbac.constants';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CourseAccessGuard } from '../common/guards/course-access.guard';
import { PERMISSIONS_KEY, PERMISSIONS_MODE_KEY } from '../common/decorators/permissions.decorator';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';
import { StreamService } from '../modules/stream/stream.service';
import { StreamController } from '../modules/stream/stream.controller';
import { AttendanceController } from '../modules/attendance/attendance.controller';
import { GradingService } from '../modules/grading/grading.service';
import { GuardianService } from '../modules/guardian/guardian.service';
import { ClassesService } from '../modules/classes/classes.service';
import { SubmissionsService } from '../modules/submissions/submissions.service';
import { SubmissionsController } from '../modules/submissions/submissions.controller';
import { FilesService } from '../modules/files/files.service';
import { AdminController } from '../modules/admin/admin.controller';
import { SchoolAdminWorkspaceService } from '../modules/admin/school-admin.service';
import { SuperAdminController } from '../modules/super-admin/super-admin.controller';
import { UpdateProfileDto } from '../modules/users/users.service';
import { RoleName } from '../database/entities/user-role.entity';
import { EnrollmentRole } from '../database/entities/enrollment.entity';
import { GuardianStatus } from '../database/entities/guardian-relationship.entity';
import { PostStatus } from '../database/entities/announcement.entity';
import { FileStatus } from '../database/entities/file-object.entity';
import { AssignmentStatus } from '../database/entities/assignment.entity';
import { SubmissionStatus } from '../database/entities/submission.entity';
import { AuthUser } from '../common/decorators/current-user.decorator';

function makeAuthUser(id: string, institutionId: string, roles: RoleName[]): AuthUser {
  return {
    id,
    email: `${id}@${institutionId}.edu`,
    displayName: id,
    institutionId,
    roles,
    sessionId: `sess-${id}`,
    isActive: true,
  };
}

function makeHttpContext(
  user: AuthUser | undefined,
  handler: any,
  cls: any,
  params: Record<string, any> = {},
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => ({
        user,
        params,
        ip: '127.0.0.1',
        method: 'POST',
        originalUrl: '/api/v1/security-test',
        headers: {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('Complete Integration & 12-Vector Security Test Suite across All 5 Roles', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const instB = '22222222-2222-4222-8222-222222222222';

  const superAdmin = makeAuthUser('super-admin-1', instA, [RoleName.PLATFORM_SUPER_ADMIN]);
  const adminA = makeAuthUser('admin-a', instA, [RoleName.ADMIN]);
  const adminB = makeAuthUser('admin-b', instB, [RoleName.ADMIN]);
  const teacherA = makeAuthUser('teacher-a', instA, [RoleName.TEACHER]);
  const studentA1 = makeAuthUser('student-a1', instA, [RoleName.STUDENT]);
  const studentA2 = makeAuthUser('student-a2', instA, [RoleName.STUDENT]);
  const parentA = makeAuthUser('parent-a', instA, [RoleName.GUARDIAN]);
  const outsiderB = makeAuthUser('student-b', instB, [RoleName.STUDENT]);

  it('verifies all 5 canonical roles exist with distinct centralized RBAC permissions and hierarchy', () => {
    const roleCodes = SYSTEM_ROLE_DEFINITIONS.map((r) => r.code);
    expect(roleCodes).toEqual(
      expect.arrayContaining([
        RoleName.PLATFORM_SUPER_ADMIN,
        RoleName.ADMIN,
        RoleName.TEACHER,
        RoleName.STUDENT,
        RoleName.GUARDIAN,
      ]),
    );
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.PLATFORM_SUPER_ADMIN]).toContain('institutions.create');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('institutions.create');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.TEACHER]).not.toContain('permissions.manage');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.STUDENT]).not.toContain('classrooms.create');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.STUDENT]).not.toContain('assignments.evaluate');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.GUARDIAN]).not.toContain('assignments.submit');
  });

  it('1. Student attempts to delete another user message -> Rejected', async () => {
    const streamSvc = new StreamService(
      { transaction: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      { log: jest.fn() } as any,
      { emitCourseEvent: jest.fn() } as any,
      {
        findOne: jest.fn(async () => ({
          id: 'ann-other',
          courseId: 'c1',
          authorId: studentA2.id,
          status: PostStatus.PUBLISHED,
        })),
      } as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => ({ id: 'c1', institutionId: instA })) } as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: studentA1.id, role: EnrollmentRole.STUDENT })) } as any,
      {} as any,
    );

    await expect(streamSvc.deleteAnnouncement('c1', 'ann-other', studentA1)).rejects.toThrow(
      ForbiddenException,
    );
    // Also verify Student does not hold messages.delete globally
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.STUDENT]).not.toContain('messages.delete');
  });

  it('2. Student attempts to modify attendance -> Rejected by PermissionsGuard', async () => {
    const rbacMock = {
      assertUserHasPermissions: jest.fn(async (_u: AuthUser, reqs: string[]) => {
        const studentPerms = new Set(DEFAULT_ROLE_PERMISSIONS[RoleName.STUDENT]);
        const missing = reqs.filter((r) => !studentPerms.has(r));
        if (missing.length) throw new ForbiddenException(`Missing ${missing.join(',')}`);
      }),
    } as unknown as RbacService;

    const guard = new PermissionsGuard(new Reflector(), rbacMock);
    const ctx = makeHttpContext(
      studentA1,
      AttendanceController.prototype.record,
      AttendanceController,
      { sid: 'att-1' },
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('3. Student attempts to change marks -> Rejected by GradingService & PermissionsGuard', async () => {
    const gradingSvc = new GradingService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn(async () => ({
          id: 'sub-1',
          studentId: studentA1.id,
          assignment: { id: 'a1', courseId: 'c1', points: 100 },
        })),
      } as any,
      {} as any,
      { findOne: jest.fn(async () => ({ id: 'c1', institutionId: instA, ownerId: teacherA.id })) } as any,
      { findOne: jest.fn(async () => ({ role: EnrollmentRole.STUDENT })) } as any,
    );

    await expect(
      gradingSvc.gradeSubmission('sub-1', studentA1, { earnedPoints: 100 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('4. Parent attempts to access another student profile -> Rejected', async () => {
    const guardianSvc = new GuardianService(
      { log: jest.fn() } as any,
      {
        findOne: jest.fn(async ({ where }: any) =>
          where.studentId === studentA1.id ? { id: 'link-approved' } : null,
        ),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(guardianSvc.getChildOverview(parentA, studentA2.id)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(guardianSvc.getChildOverview(parentA, outsiderB.id)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('5. Teacher attempts to access an unassigned classroom -> Rejected by CourseAccessGuard', async () => {
    const courseGuard = new CourseAccessGuard(
      new Reflector(),
      { findOne: jest.fn(async () => ({ id: 'c-unassigned', institutionId: instA, ownerId: 'other-teacher' })) } as any,
      { findOne: jest.fn(async () => null) } as any,
    );
    const ctx = makeHttpContext(teacherA, {}, {}, { courseId: 'c-unassigned' });
    await expect(courseGuard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('6. Teacher attempts to change school permissions -> Rejected by RolesGuard & PermissionsGuard', async () => {
    const rolesGuard = new RolesGuard(new Reflector());
    const ctx = makeHttpContext(teacherA, AdminController.prototype.getDashboard, AdminController);
    expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.TEACHER]).not.toContain('permissions.manage');
  });

  it('7. School Administrator attempts to access another institution -> Rejected', async () => {
    const courseGuard = new CourseAccessGuard(
      new Reflector(),
      { findOne: jest.fn(async () => ({ id: 'c-instB', institutionId: instB, ownerId: adminB.id })) } as any,
      { findOne: jest.fn(async () => null) } as any,
    );
    const ctx = makeHttpContext(adminA, {}, {}, { courseId: 'c-instB' });
    await expect(courseGuard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

    // SuperAdmin cannot be locked out across institutions, Admin cannot touch SuperAdmin routes
    const rolesGuard = new RolesGuard(new Reflector());
    const saCtx = makeHttpContext(adminA, SuperAdminController.prototype.getDashboard, SuperAdminController);
    expect(() => rolesGuard.canActivate(saCtx)).toThrow(ForbiddenException);
  });

  it('8. Student attempts to access Administrator dashboard -> Rejected', async () => {
    const rolesGuard = new RolesGuard(new Reflector());
    const ctx = makeHttpContext(studentA1, AdminController.prototype.getDashboard, AdminController);
    expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('9. Student attempts to modify their role through an API request -> Rejected by ValidationPipe & RBAC', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    await expect(
      pipe.transform(
        { displayName: 'Asha', roles: ['ADMIN'] },
        { type: 'body', metatype: UpdateProfileDto },
      ),
    ).rejects.toThrow();
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.STUDENT]).not.toContain('users.roles.assign');
  });

  it('10. Parent attempts to submit assignments -> Rejected by PermissionsGuard', async () => {
    const rbacMock = {
      assertUserHasPermissions: jest.fn(async (_u: AuthUser, reqs: string[]) => {
        const parentPerms = new Set(DEFAULT_ROLE_PERMISSIONS[RoleName.GUARDIAN]);
        const missing = reqs.filter((r) => !parentPerms.has(r));
        if (missing.length) throw new ForbiddenException(`Missing ${missing.join(',')}`);
      }),
    } as unknown as RbacService;

    const guard = new PermissionsGuard(new Reflector(), rbacMock);
    const ctx = makeHttpContext(
      parentA,
      SubmissionsController.prototype.turnIn,
      SubmissionsController,
      { courseId: 'c1', aid: 'a1' },
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('11. Unauthorized user attempts to access private submission/messages/files -> Rejected', async () => {
    const subSvc = new SubmissionsService(
      {} as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { dispatch: jest.fn() } as any,
      {
        findOne: jest.fn(async () => ({
          id: 'sub-private',
          studentId: studentA1.id,
          status: SubmissionStatus.SUBMITTED,
          assignment: { id: 'a1', courseId: 'c1', course: { institutionId: instA } },
        })),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: studentA2.id, role: EnrollmentRole.STUDENT })) } as any,
      {} as any,
      {} as any,
    );
    await expect(subSvc.getSubmissionById('sub-private', studentA2)).rejects.toThrow(ForbiddenException);

    const filesSvc = new FilesService(
      { get: jest.fn((_k: string, d: any) => d) } as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      {
        findOne: jest.fn(async () => ({
          id: 'file-private',
          institutionId: instA,
          uploadedBy: studentA1.id,
          status: FileStatus.AVAILABLE,
          storageKey: 'private/key',
        })),
      } as any,
      {
        findOne: jest.fn(async () => ({
          fileObjectId: 'file-private',
          submission: { studentId: studentA1.id, assignment: { courseId: 'c1' } },
        })),
      } as any,
      { findOne: jest.fn(async () => null) } as any,
      { findOne: jest.fn(async () => null) } as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: studentA2.id, role: EnrollmentRole.STUDENT })) } as any,
    );
    await expect(filesSvc.getAuthorizedFile('file-private', studentA2)).rejects.toThrow(ForbiddenException);
  });

  it('12. Teacher attempts to override school restrictions & School Admin attempts to override platform restrictions -> Rejected', async () => {
    const classesSvc = new ClassesService(
      {} as any,
      { log: jest.fn() } as any,
      { findOne: jest.fn(async () => ({ id: 'c1', institutionId: instA, ownerId: teacherA.id, settings: {} })) } as any,
      { findOne: jest.fn(async () => ({ role: EnrollmentRole.TEACHER })) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      undefined,
      {
        findOne: jest.fn(async () => ({
          id: instA,
          settings: { communicationPolicies: { studentMessagingEnabled: false, groupDiscussionsEnabled: false } },
        })),
      } as any,
    );

    await expect(
      classesSvc.updateClass('c1', teacherA, {
        classroomPermissions: { studentToStudentMessaging: true },
      }),
    ).rejects.toThrow(ForbiddenException);

    // School Admin cannot override Platform Super Admin global restrictions
    const workspaceSvc = new SchoolAdminWorkspaceService(
      {} as any,
      { findOne: jest.fn(async () => ({ id: instA, name: 'Alpha', slug: 'alpha', settings: {} })) } as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      undefined,
      undefined,
      {
        findOne: jest.fn(async () => ({
          key: 'global',
          allowUserSelfRegistration: false,
          enforceMfaForAdmins: true,
          emailNotificationsEnabled: false,
          pushNotificationsEnabled: true,
        })),
      } as any,
    );

    await expect(
      workspaceSvc.updateInstitutionSettings(instA, adminA.id, { allowSelfRegistration: true }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      workspaceSvc.updateInstitutionSettings(instA, adminA.id, { enforceMfaForStaff: false }),
    ).rejects.toThrow(ForbiddenException);
  });
});
