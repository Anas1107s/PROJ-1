import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from './rbac.service';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
} from './rbac.constants';
import {
  Permission,
  PermissionCategory,
  RbacRole,
  RolePermission,
} from '../../database/entities/rbac.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import {
  PERMISSIONS_KEY,
  PERMISSIONS_MODE_KEY,
} from '../../common/decorators/permissions.decorator';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { AuthUser } from '../../common/decorators/current-user.decorator';

function makeInMemoryRbacHarness() {
  const roles: RbacRole[] = [];
  const permissions: Permission[] = [];
  const rolePermissions: RolePermission[] = [];
  const userRoles: Array<{ id: string; userId: string; institutionId: string; roleName: RoleName; grantedBy?: string }> = [];
  const institutions: Array<{ id: string; name: string; slug: string; domain?: string; isActive: boolean; settings: Record<string, any> }> = [
    { id: 'inst-a', name: 'Alpha Academy', slug: 'alpha', isActive: true, settings: {} },
    { id: 'inst-b', name: 'Beta College', slug: 'beta', isActive: true, settings: {} },
  ];
  const users: Array<{ id: string; email: string; institutionId: string; displayName: string; isActive: boolean }> = [
    { id: 'sa-1', email: 'superadmin@smartclass.io', institutionId: 'inst-a', displayName: 'Super Admin', isActive: true },
    { id: 'adm-a', email: 'admin@alpha.edu', institutionId: 'inst-a', displayName: 'Admin Alpha', isActive: true },
    { id: 'tch-a', email: 'teacher@alpha.edu', institutionId: 'inst-a', displayName: 'Teacher Alpha', isActive: true },
    { id: 'stu-a', email: 'student@alpha.edu', institutionId: 'inst-a', displayName: 'Student Alpha', isActive: true },
    { id: 'stu-a2', email: 'student2@alpha.edu', institutionId: 'inst-a', displayName: 'Student Two', isActive: true },
    { id: 'par-a', email: 'parent@alpha.edu', institutionId: 'inst-a', displayName: 'Parent Alpha', isActive: true },
    { id: 'stu-b', email: 'student@beta.edu', institutionId: 'inst-b', displayName: 'Student Beta', isActive: true },
  ];
  const courses = [
    { id: 'course-a1', institutionId: 'inst-a', ownerId: 'tch-a', name: 'Physics 101' },
    { id: 'course-a2', institutionId: 'inst-a', ownerId: 'adm-a', name: 'Chemistry 201' },
    { id: 'course-b1', institutionId: 'inst-b', ownerId: 'adm-b', name: 'Biology Beta' },
  ];
  const enrollments = [
    { id: 'enr-1', courseId: 'course-a1', userId: 'tch-a', role: EnrollmentRole.TEACHER },
    { id: 'enr-2', courseId: 'course-a1', userId: 'stu-a', role: EnrollmentRole.STUDENT },
    { id: 'enr-3', courseId: 'course-a2', userId: 'stu-a2', role: EnrollmentRole.STUDENT },
  ];
  const guardianLinks = [
    { id: 'gl-1', guardianId: 'par-a', studentId: 'stu-a', institutionId: 'inst-a', status: GuardianStatus.APPROVED },
    { id: 'gl-2', guardianId: 'par-a', studentId: 'stu-a2', institutionId: 'inst-a', status: GuardianStatus.PENDING },
  ];

  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}-${idSeq++}`;

  const auditLogMock = { log: jest.fn().mockResolvedValue({}) };
  const sessionUpdateMock = jest.fn().mockResolvedValue({ affected: 2 });

  const roleRepo: any = {
    findOne: jest.fn(async ({ where }: any) => roles.find((r) => (where.code ? r.code === where.code : r.id === where.id)) || null),
    find: jest.fn(async () => [...roles]),
    create: jest.fn((d: any) => ({ id: nextId('role'), ...d })),
    save: jest.fn(async (entity: any) => {
      const idx = roles.findIndex((r) => r.id === entity.id || r.code === entity.code);
      if (idx >= 0) {
        roles[idx] = { ...roles[idx], ...entity };
        return roles[idx];
      }
      const saved = { id: entity.id || nextId('role'), ...entity };
      roles.push(saved);
      return saved;
    }),
  };

  const permRepo: any = {
    findOne: jest.fn(async ({ where }: any) => permissions.find((p) => p.code === where.code) || null),
    find: jest.fn(async (opts?: any) => {
      const codes: string[] | undefined = opts?.where?.code?._value;
      if (Array.isArray(codes)) {
        return permissions.filter((p) => codes.includes(p.code));
      }
      return [...permissions];
    }),
    create: jest.fn((d: any) => ({ id: nextId('perm'), ...d })),
    save: jest.fn(async (entity: any) => {
      const idx = permissions.findIndex((p) => p.id === entity.id || p.code === entity.code);
      if (idx >= 0) {
        permissions[idx] = { ...permissions[idx], ...entity };
        return permissions[idx];
      }
      const saved = { id: entity.id || nextId('perm'), ...entity };
      permissions.push(saved);
      return saved;
    }),
  };

  const rolePermRepo: any = {
    findOne: jest.fn(async ({ where }: any) => {
      return (
        rolePermissions.find(
          (rp) =>
            (where.institutionId === null ? rp.institutionId === null : rp.institutionId === where.institutionId) &&
            rp.roleId === where.roleId &&
            rp.permissionId === where.permissionId,
        ) || null
      );
    }),
    find: jest.fn(async ({ where }: any = {}) => {
      const rows = rolePermissions.filter((rp) => {
        if (where?.roleId && rp.roleId !== where.roleId) return false;
        if (where && 'institutionId' in where) {
          const isNullMatch = where.institutionId?._type === 'isNull' || where.institutionId === null;
          if (isNullMatch && rp.institutionId !== null) return false;
          if (!isNullMatch && rp.institutionId !== where.institutionId) return false;
        }
        return true;
      });
      return rows.map((rp) => ({
        ...rp,
        permission: permissions.find((p) => p.id === rp.permissionId),
      }));
    }),
    create: jest.fn((d: any) => ({ id: nextId('rp'), ...d })),
    save: jest.fn(async (input: any) => {
      const items = Array.isArray(input) ? input : [input];
      const out = items.map((item) => {
        const idx = rolePermissions.findIndex(
          (rp) =>
            (item.id && rp.id === item.id) ||
            (rp.institutionId === (item.institutionId ?? null) &&
              rp.roleId === item.roleId &&
              rp.permissionId === item.permissionId),
        );
        if (idx >= 0) {
          rolePermissions[idx] = { ...rolePermissions[idx], ...item };
          return rolePermissions[idx];
        }
        const saved = { id: item.id || nextId('rp'), ...item };
        rolePermissions.push(saved);
        return saved;
      });
      return Array.isArray(input) ? out : out[0];
    }),
    delete: jest.fn(async (where: any) => {
      const before = rolePermissions.length;
      for (let i = rolePermissions.length - 1; i >= 0; i--) {
        const rp = rolePermissions[i];
        if (rp.institutionId === where.institutionId && rp.roleId === where.roleId) {
          rolePermissions.splice(i, 1);
        }
      }
      return { affected: before - rolePermissions.length };
    }),
  };

  const userRoleRepo: any = {
    findOne: jest.fn(async ({ where }: any) => {
      return (
        userRoles.find(
          (ur) =>
            ur.userId === where.userId &&
            ur.institutionId === where.institutionId &&
            ur.roleName === where.roleName,
        ) || null
      );
    }),
    create: jest.fn((d: any) => ({ id: nextId('ur'), ...d })),
    save: jest.fn(async (entity: any) => {
      userRoles.push(entity);
      return entity;
    }),
    delete: jest.fn(async (where: any) => {
      const before = userRoles.length;
      for (let i = userRoles.length - 1; i >= 0; i--) {
        const ur = userRoles[i];
        if (
          ur.userId === where.userId &&
          ur.institutionId === where.institutionId &&
          ur.roleName === where.roleName
        ) {
          userRoles.splice(i, 1);
        }
      }
      return { affected: before - userRoles.length };
    }),
  };

  const userRepo: any = {
    findOne: jest.fn(async ({ where }: any) => users.find((u) => u.id === where.id) || null),
  };

  const instRepo: any = {
    find: jest.fn(async () => [...institutions]),
    findOne: jest.fn(async ({ where }: any) => {
      return institutions.find((i) => (where.slug ? i.slug === where.slug : i.id === where.id)) || null;
    }),
    create: jest.fn((d: any) => ({ id: nextId('inst'), ...d })),
    save: jest.fn(async (entity: any) => {
      const idx = institutions.findIndex((i) => i.id === entity.id);
      if (idx >= 0) {
        institutions[idx] = { ...institutions[idx], ...entity };
        return institutions[idx];
      }
      institutions.push(entity);
      return entity;
    }),
  };

  const courseRepo: any = {
    findOne: jest.fn(async ({ where }: any) => courses.find((c) => c.id === where.id) || null),
  };

  const enrollmentRepo: any = {
    findOne: jest.fn(async ({ where }: any) => {
      return enrollments.find((e) => e.courseId === where.courseId && e.userId === where.userId) || null;
    }),
    createQueryBuilder: jest.fn(() => {
      let teacherId = '';
      let studentId = '';
      const qb: any = {
        innerJoin: (_entity: any, _alias: string, _cond: string, params: any) => {
          studentId = params.studentId;
          return qb;
        },
        where: (_cond: string, params: any) => {
          teacherId = params.teacherId;
          return qb;
        },
        andWhere: () => qb,
        getOne: async () => {
          const teacherCourses = enrollments
            .filter((e) => e.userId === teacherId && (e.role === EnrollmentRole.TEACHER || e.role === EnrollmentRole.CO_TEACHER))
            .map((e) => e.courseId);
          return enrollments.find((e) => e.userId === studentId && teacherCourses.includes(e.courseId)) || null;
        },
      };
      return qb;
    }),
  };

  const guardianRepo: any = {
    findOne: jest.fn(async ({ where }: any) => {
      return (
        guardianLinks.find(
          (g) =>
            g.guardianId === where.guardianId &&
            g.studentId === where.studentId &&
            g.institutionId === where.institutionId &&
            g.status === where.status,
        ) || null
      );
    }),
  };

  const sessionRepo: any = {
    update: sessionUpdateMock,
  };

  const service = new RbacService(
    roleRepo,
    permRepo,
    rolePermRepo,
    userRoleRepo,
    userRepo,
    instRepo,
    courseRepo,
    enrollmentRepo,
    guardianRepo,
    sessionRepo,
    auditLogMock as any,
  );

  return {
    service,
    auditLogMock,
    sessionUpdateMock,
    courseRepo,
    enrollmentRepo,
    userRoles,
    institutions,
  };
}

function makeAuthUser(
  id: string,
  institutionId: string,
  roles: RoleName[],
  isActive = true,
): AuthUser {
  return {
    id,
    email: `${id}@test.edu`,
    displayName: id,
    institutionId,
    roles,
    sessionId: `sess-${id}`,
    isActive,
  };
}

function makeHttpContext(
  user: AuthUser | undefined,
  meta: Record<string, any> = {},
  params: Record<string, any> = {},
): { ctx: ExecutionContext; req: any } {
  const req: any = {
    user,
    ip: '127.0.0.1',
    method: 'POST',
    originalUrl: '/api/v1/test',
    params,
  };
  const handler = () => {};
  class DummyCtrl {}
  const ctx: any = {
    getHandler: () => handler,
    getClass: () => DummyCtrl,
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  };
  return { ctx, req };
}

describe('Centralized RBAC & Scope Authorization System', () => {
  it('defines all 5 canonical roles and all 13 permission categories', () => {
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

    const catalogCategories = new Set(PERMISSION_CATALOG.map((p) => p.category));
    for (const category of Object.values(PermissionCategory)) {
      expect(catalogCategories.has(category)).toBe(true);
    }

    const expectedExamples = [
      'users.create',
      'users.edit',
      'users.delete',
      'classrooms.create',
      'classrooms.edit',
      'assignments.create',
      'assignments.evaluate',
      'attendance.mark',
      'attendance.edit',
      'messages.delete',
      'messages.moderate',
      'reports.view',
      'permissions.manage',
    ];
    const allCodes = PERMISSION_CATALOG.map((p) => p.code);
    for (const code of expectedExamples) {
      expect(allCodes).toContain(code);
    }
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.PLATFORM_SUPER_ADMIN]).toEqual(allCodes);
  });

  it('enforces PermissionsGuard default-deny across all 5 roles and logs denied attempts', async () => {
    const { service, auditLogMock } = makeInMemoryRbacHarness();
    await service.seedCatalog();

    const superAdmin = makeAuthUser('sa-1', 'inst-a', [RoleName.PLATFORM_SUPER_ADMIN]);
    const schoolAdmin = makeAuthUser('adm-a', 'inst-a', [RoleName.ADMIN]);
    const teacher = makeAuthUser('tch-a', 'inst-a', [RoleName.TEACHER]);
    const student = makeAuthUser('stu-a', 'inst-a', [RoleName.STUDENT]);
    const parent = makeAuthUser('par-a', 'inst-a', [RoleName.GUARDIAN]);

    const runGuard = async (
      user: AuthUser | undefined,
      perms: string[] | undefined,
      mode: 'ALL' | 'ANY' = 'ALL',
      isPublic = false,
      wiredService: RbacService | null = service,
    ) => {
      const reflector = {
        getAllAndOverride: jest.fn((key: string) => {
          if (key === IS_PUBLIC_KEY) return isPublic;
          if (key === PERMISSIONS_KEY) return perms;
          if (key === PERMISSIONS_MODE_KEY) return mode;
          return undefined;
        }),
      } as unknown as Reflector;
      const guard = new PermissionsGuard(reflector, wiredService ?? undefined);
      const { ctx, req } = makeHttpContext(user);
      const result = await guard.canActivate(ctx);
      return { result, req };
    };

    // Unwired RBAC service => default-deny
    await expect(runGuard(teacher, ['assignments.create'], 'ALL', false, null)).rejects.toThrow(
      ForbiddenException,
    );

    // Missing / inactive user => default-deny
    await expect(runGuard(undefined, ['classrooms.view'])).rejects.toThrow(ForbiddenException);
    await expect(
      runGuard(makeAuthUser('stu-a', 'inst-a', [RoleName.STUDENT], false), ['classrooms.view']),
    ).rejects.toThrow(ForbiddenException);

    // Public route bypasses permission checks
    expect((await runGuard(undefined, ['users.delete'], 'ALL', true)).result).toBe(true);

    // 1. Platform Super Admin: can provision institutions and manage permissions
    expect((await runGuard(superAdmin, ['institutions.create', 'permissions.manage'])).result).toBe(true);

    // 2. School Admin: can manage users & permissions inside own school, DENIED institutions.create
    expect((await runGuard(schoolAdmin, ['users.create', 'permissions.manage'])).result).toBe(true);
    await expect(runGuard(schoolAdmin, ['institutions.create'])).rejects.toThrow(ForbiddenException);

    // 3. Teacher: can create assignments & mark attendance, DENIED users.create & permissions.manage
    expect((await runGuard(teacher, ['assignments.create', 'attendance.mark'])).result).toBe(true);
    await expect(runGuard(teacher, ['users.create'])).rejects.toThrow(ForbiddenException);
    await expect(runGuard(teacher, ['permissions.manage'])).rejects.toThrow(ForbiddenException);

    // 4. Student: can submit assignments, DENIED assignments.create, attendance.mark, messages.moderate
    expect((await runGuard(student, ['assignments.submit', 'classrooms.join'])).result).toBe(true);
    await expect(runGuard(student, ['assignments.create'])).rejects.toThrow(ForbiddenException);
    await expect(runGuard(student, ['attendance.mark'])).rejects.toThrow(ForbiddenException);
    await expect(runGuard(student, ['messages.moderate'])).rejects.toThrow(ForbiddenException);

    // 5. Parent/Guardian: can view linked child progress & request links, DENIED classroom actions
    expect((await runGuard(parent, ['parent.progress.view', 'parent.links.request'])).result).toBe(true);
    expect(
      (await runGuard(parent, ['attendance.view', 'parent.progress.view'], 'ANY')).result,
    ).toBe(true);
    await expect(runGuard(parent, ['classrooms.create'])).rejects.toThrow(ForbiddenException);
    await expect(runGuard(parent, ['classrooms.join'])).rejects.toThrow(ForbiddenException);
    await expect(runGuard(parent, ['assignments.submit'])).rejects.toThrow(ForbiddenException);

    expect(auditLogMock.log).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'RBAC_ACCESS_DENIED',
      }),
    );
  });

  it('supports per-institution customizable permissions without affecting other institutions and tracks diffs', async () => {
    const { service, auditLogMock } = makeInMemoryRbacHarness();
    await service.seedCatalog();

    const adminAlpha = makeAuthUser('adm-a', 'inst-a', [RoleName.ADMIN]);
    const studentAlpha = makeAuthUser('stu-a', 'inst-a', [RoleName.STUDENT]);
    const studentBeta = makeAuthUser('stu-b', 'inst-b', [RoleName.STUDENT]);

    // Initially students cannot create classrooms, but can post/comment per defaults
    await expect(service.assertUserHasPermissions(studentAlpha, ['classrooms.create'])).rejects.toThrow(
      ForbiddenException,
    );
    await service.assertUserHasPermissions(studentAlpha, ['messages.post']);
    await service.assertUserHasPermissions(studentBeta, ['messages.post']);

    // Alpha Admin revokes messages.post from STUDENT in inst-a
    const res = await service.updateInstitutionRolePermissions(adminAlpha, RoleName.STUDENT, [
      { code: 'messages.post', granted: false },
    ]);
    expect(res.removed).toContain('messages.post');

    // Alpha Student is now denied messages.post, while Beta Student remains allowed
    await expect(service.assertUserHasPermissions(studentAlpha, ['messages.post'])).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.assertUserHasPermissions(studentBeta, ['messages.post'])).resolves.toBeDefined();

    // Audit log recorded the diff
    expect(auditLogMock.log).toHaveBeenCalledWith(
      expect.objectContaining({
        institutionId: 'inst-a',
        eventType: 'RBAC_PERMISSIONS_UPDATED',
        details: expect.objectContaining({
          roleCode: RoleName.STUDENT,
          removed: expect.arrayContaining(['messages.post']),
        }),
      }),
    );

    // Reset back to defaults restores messages.post for Alpha Student
    await service.resetInstitutionRolePermissions(adminAlpha, RoleName.STUDENT);
    await expect(service.assertUserHasPermissions(studentAlpha, ['messages.post'])).resolves.toBeDefined();
  });

  it('prevents privilege escalation across permission customization and role assignment', async () => {
    const { service, auditLogMock, sessionUpdateMock } = makeInMemoryRbacHarness();
    await service.seedCatalog();

    const adminAlpha = makeAuthUser('adm-a', 'inst-a', [RoleName.ADMIN]);
    const superAdmin = makeAuthUser('sa-1', 'inst-a', [RoleName.PLATFORM_SUPER_ADMIN]);

    // 1. Admin cannot modify PLATFORM_SUPER_ADMIN permissions
    await expect(
      service.updateInstitutionRolePermissions(adminAlpha, RoleName.PLATFORM_SUPER_ADMIN, [
        { code: 'users.view', granted: false },
      ]),
    ).rejects.toThrow(ForbiddenException);

    // 2. Admin cannot modify own (ADMIN) role permissions
    await expect(
      service.updateInstitutionRolePermissions(adminAlpha, RoleName.ADMIN, [
        { code: 'institutions.create', granted: true },
      ]),
    ).rejects.toThrow(ForbiddenException);

    // 3. Admin cannot grant TEACHER a permission the Admin does not hold (institutions.create)
    await expect(
      service.updateInstitutionRolePermissions(adminAlpha, RoleName.TEACHER, [
        { code: 'institutions.create', granted: true },
      ]),
    ).rejects.toThrow(ForbiddenException);

    // 4. Admin cannot customize Beta College permissions (cross-institution denial)
    await expect(
      service.updateInstitutionRolePermissions(
        adminAlpha,
        RoleName.TEACHER,
        [{ code: 'attendance.edit', granted: false }],
        'inst-b',
      ),
    ).rejects.toThrow(ForbiddenException);

    // 5. Unknown permission code rejected cleanly
    await expect(
      service.updateInstitutionRolePermissions(adminAlpha, RoleName.STUDENT, [
        { code: 'fake.permission.inject', granted: true },
      ]),
    ).rejects.toThrow(BadRequestException);

    // 6. Self role assignment blocked
    await expect(
      service.assignUserRoleSecure(adminAlpha, 'adm-a', RoleName.TEACHER),
    ).rejects.toThrow(ForbiddenException);

    // 7. Non-super-admin cannot grant PLATFORM_SUPER_ADMIN role
    await expect(
      service.assignUserRoleSecure(adminAlpha, 'tch-a', RoleName.PLATFORM_SUPER_ADMIN),
    ).rejects.toThrow(ForbiddenException);

    // 8. Platform Super Admin can assign ADMIN across institutions; revoking terminates active sessions
    await service.assignUserRoleSecure(superAdmin, 'stu-b', RoleName.ADMIN, 'inst-b');
    await service.revokeUserRoleSecure(superAdmin, 'stu-b', RoleName.ADMIN, 'inst-b');
    expect(sessionUpdateMock).toHaveBeenCalled();

    expect(auditLogMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'RBAC_ESCALATION_BLOCKED' }),
    );
  });

  it('enforces scope-based authorization (institution, classroom, linked child) and role hierarchy', async () => {
    const { service, courseRepo, enrollmentRepo } = makeInMemoryRbacHarness();
    await service.seedCatalog();

    const superAdmin = makeAuthUser('sa-1', 'inst-a', [RoleName.PLATFORM_SUPER_ADMIN]);
    const adminAlpha = makeAuthUser('adm-a', 'inst-a', [RoleName.ADMIN]);
    const teacherAlpha = makeAuthUser('tch-a', 'inst-a', [RoleName.TEACHER]);
    const studentAlpha = makeAuthUser('stu-a', 'inst-a', [RoleName.STUDENT]);
    const parentAlpha = makeAuthUser('par-a', 'inst-a', [RoleName.GUARDIAN]);

    // RolesGuard hierarchy: PLATFORM_SUPER_ADMIN inherits @Roles(ADMIN), ADMIN does NOT inherit PLATFORM_SUPER_ADMIN
    const rolesReflectorAdmin = { getAllAndOverride: () => [RoleName.ADMIN] } as unknown as Reflector;
    const rolesReflectorSuper = { getAllAndOverride: () => [RoleName.PLATFORM_SUPER_ADMIN] } as unknown as Reflector;
    const rolesGuardAdmin = new RolesGuard(rolesReflectorAdmin);
    const rolesGuardSuper = new RolesGuard(rolesReflectorSuper);

    expect(rolesGuardAdmin.canActivate(makeHttpContext(superAdmin).ctx)).toBe(true);
    expect(() => rolesGuardSuper.canActivate(makeHttpContext(adminAlpha).ctx)).toThrow(ForbiddenException);

    // Institution scope
    await service.assertInstitutionScope(adminAlpha, 'inst-a');
    await expect(service.assertInstitutionScope(adminAlpha, 'inst-b')).rejects.toThrow(ForbiddenException);
    await expect(service.assertInstitutionScope(superAdmin, 'inst-b')).resolves.toBeUndefined();

    // Classroom scope (Teacher assigned to course-a1 only, NOT course-a2 or course-b1)
    await expect(
      service.assertClassroomScope(teacherAlpha, 'course-a1', { requireManage: true }),
    ).resolves.toBeDefined();
    await expect(
      service.assertClassroomScope(teacherAlpha, 'course-a2', { requireManage: true }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.assertClassroomScope(studentAlpha, 'course-a1', { requireManage: false }),
    ).resolves.toBeDefined();
    await expect(
      service.assertClassroomScope(studentAlpha, 'course-a1', { requireManage: true }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.assertClassroomScope(studentAlpha, 'course-a2', { requireManage: false }),
    ).rejects.toThrow(ForbiddenException);

    // CourseAccessGuard allows PLATFORM_SUPER_ADMIN across institutions while isolating ADMIN
    const courseGuard = new CourseAccessGuard(new Reflector(), courseRepo, enrollmentRepo);
    expect(
      await courseGuard.canActivate(makeHttpContext(superAdmin, {}, { courseId: 'course-b1' }).ctx),
    ).toBe(true);
    await expect(
      courseGuard.canActivate(makeHttpContext(adminAlpha, {}, { courseId: 'course-b1' }).ctx),
    ).rejects.toThrow(ForbiddenException);

    // Parent linked-child scope: APPROVED child allowed, PENDING/unlinked/cross-tenant denied
    await expect(service.assertStudentRecordScope(parentAlpha, 'stu-a')).resolves.toBeDefined();
    await expect(service.assertStudentRecordScope(parentAlpha, 'stu-a2')).rejects.toThrow(ForbiddenException);
    await expect(service.assertStudentRecordScope(parentAlpha, 'stu-b')).rejects.toThrow(ForbiddenException);

    // Teacher student scope: shared course student allowed, non-course student denied
    await expect(service.assertStudentRecordScope(teacherAlpha, 'stu-a')).resolves.toBeDefined();
    await expect(service.assertStudentRecordScope(teacherAlpha, 'stu-a2')).rejects.toThrow(ForbiddenException);

    // Platform Super Admin multi-institution provisioning
    const newInst = await service.createInstitutionAsSuperAdmin(superAdmin, {
      name: 'Gamma Institute',
      slug: 'gamma-inst',
      domain: 'gamma.edu',
    });
    expect(newInst.slug).toBe('gamma-inst');
    expect((await service.listAllInstitutions()).length).toBe(3);
  });

  it('immediately enforces School Admin live Control Centre toggles across Teacher, Student, and Parent capabilities', async () => {
    const { service } = makeInMemoryRbacHarness();
    await service.seedCatalog();

    const adminAlpha = makeAuthUser('adm-a', 'inst-a', [RoleName.ADMIN]);
    const teacherAlpha = makeAuthUser('tch-a', 'inst-a', [RoleName.TEACHER]);
    const studentAlpha = makeAuthUser('stu-a', 'inst-a', [RoleName.STUDENT]);
    const parentAlpha = makeAuthUser('par-a', 'inst-a', [RoleName.GUARDIAN]);

    // Defaults allow teachers to publish grades & add members, students to resubmit, parents to download reports
    await service.assertUserHasPermissions(teacherAlpha, ['assignments.evaluate', 'grades.publish', 'classrooms.members.add']);
    await service.assertUserHasPermissions(studentAlpha, ['assignments.resubmit', 'messages.edit.own']);
    await service.assertUserHasPermissions(parentAlpha, ['parent.reports.download', 'parent.marks.view']);

    // Admin toggles capabilities OFF via Control Centre
    await service.updateInstitutionRolePermissions(adminAlpha, RoleName.TEACHER, [
      { code: 'grades.publish', granted: false },
      { code: 'classrooms.members.add', granted: false },
    ]);
    await service.updateInstitutionRolePermissions(adminAlpha, RoleName.STUDENT, [
      { code: 'assignments.resubmit', granted: false },
      { code: 'messages.edit.own', granted: false },
    ]);
    await service.updateInstitutionRolePermissions(adminAlpha, RoleName.GUARDIAN, [
      { code: 'parent.reports.download', granted: false },
    ]);

    await expect(service.assertUserHasPermissions(teacherAlpha, ['grades.publish'])).rejects.toThrow(ForbiddenException);
    await expect(service.assertUserHasPermissions(teacherAlpha, ['classrooms.members.add'])).rejects.toThrow(ForbiddenException);
    await expect(service.assertUserHasPermissions(studentAlpha, ['assignments.resubmit'])).rejects.toThrow(ForbiddenException);
    await expect(service.assertUserHasPermissions(studentAlpha, ['messages.edit.own'])).rejects.toThrow(ForbiddenException);
    await expect(service.assertUserHasPermissions(parentAlpha, ['parent.reports.download'])).rejects.toThrow(ForbiddenException);

    // Turning back ON immediately restores access without code changes
    await service.updateInstitutionRolePermissions(adminAlpha, RoleName.STUDENT, [
      { code: 'assignments.resubmit', granted: true },
    ]);
    await expect(service.assertUserHasPermissions(studentAlpha, ['assignments.resubmit'])).resolves.toBeDefined();
  });
});
