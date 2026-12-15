import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SuperAdminService } from './super-admin.service';
import { RbacService } from '../rbac/rbac.service';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
} from '../rbac/rbac.constants';
import {
  InstitutionStatus,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../database/entities/institution.entity';
import { InstitutionRegistrationMode } from '../../database/entities/platform-setting.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { ClassStatus } from '../../database/entities/course.entity';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  PERMISSIONS_KEY,
  PERMISSIONS_MODE_KEY,
} from '../../common/decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { AuthUser } from '../../common/decorators/current-user.decorator';

function makeAuthUser(id: string, institutionId: string, roles: RoleName[]): AuthUser {
  return {
    id,
    email: `${id}@smartclass.edu`,
    displayName: id,
    institutionId,
    roles,
    sessionId: `sess-${id}`,
    isActive: true,
  };
}

describe('Platform Super Admin Role & Governance', () => {
  it('strictly isolates Super Admin authority from School Admin, Teacher, Student, and Guardian', async () => {
    const roles: any[] = [];
    const perms: any[] = [];
    const rolePerms: any[] = [];
    let seq = 1;

    const rbacService = new RbacService(
      {
        findOne: jest.fn(async ({ where }: any) => roles.find((r) => r.code === where.code) || null),
        find: jest.fn(async () => roles),
        create: jest.fn((d: any) => ({ id: `r-${seq++}`, ...d })),
        save: jest.fn(async (d: any) => {
          roles.push(d);
          return d;
        }),
      } as any,
      {
        findOne: jest.fn(async ({ where }: any) => perms.find((p) => p.code === where.code) || null),
        find: jest.fn(async () => perms),
        create: jest.fn((d: any) => ({ id: `p-${seq++}`, ...d })),
        save: jest.fn(async (d: any) => {
          perms.push(d);
          return d;
        }),
      } as any,
      {
        findOne: jest.fn(async () => null),
        find: jest.fn(async ({ where }: any = {}) =>
          rolePerms
            .filter((rp) => {
              if (where?.roleId && rp.roleId !== where.roleId) return false;
              const isNull = where?.institutionId?._type === 'isNull' || where?.institutionId === null;
              if ('institutionId' in (where || {}) && isNull && rp.institutionId !== null) return false;
              if ('institutionId' in (where || {}) && !isNull && rp.institutionId !== where.institutionId) return false;
              return true;
            })
            .map((rp) => ({ ...rp, permission: perms.find((p) => p.id === rp.permissionId) })),
        ),
        save: jest.fn(async (arr: any) => {
          for (const item of arr) rolePerms.push({ id: `rp-${seq++}`, ...item });
          return arr;
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await rbacService.seedCatalog();

    // Ensure ADMIN does NOT hold platform-level permissions
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('platform.dashboard.view');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('platform.users.manage');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('platform.settings.manage');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('platform.audit.view');
    expect(DEFAULT_ROLE_PERMISSIONS[RoleName.ADMIN]).not.toContain('institutions.create');

    const roleGuard = new RolesGuard({
      getAllAndOverride: () => [RoleName.PLATFORM_SUPER_ADMIN],
    } as any);

    const checkPerms = async (user: AuthUser, permCode: string) => {
      const reflector = {
        getAllAndOverride: (key: string) => {
          if (key === IS_PUBLIC_KEY) return false;
          if (key === PERMISSIONS_KEY) return [permCode];
          if (key === PERMISSIONS_MODE_KEY) return 'ALL';
          return undefined;
        },
      } as unknown as Reflector;
      const permGuard = new PermissionsGuard(reflector, rbacService);
      return permGuard.canActivate({
        getHandler: () => () => {},
        getClass: () => class {},
        switchToHttp: () => ({ getRequest: () => ({ user, ip: '127.0.0.1', method: 'GET', originalUrl: '/super-admin' }) }),
      } as any);
    };

    const superAdmin = makeAuthUser('sa-1', 'inst-1', [RoleName.PLATFORM_SUPER_ADMIN]);
    const schoolAdmin = makeAuthUser('adm-1', 'inst-1', [RoleName.ADMIN]);
    const teacher = makeAuthUser('tch-1', 'inst-1', [RoleName.TEACHER]);
    const student = makeAuthUser('stu-1', 'inst-1', [RoleName.STUDENT]);
    const guardian = makeAuthUser('par-1', 'inst-1', [RoleName.GUARDIAN]);

    expect(roleGuard.canActivate({ getHandler: () => () => {}, getClass: () => class {}, switchToHttp: () => ({ getRequest: () => ({ user: superAdmin }) }) } as any)).toBe(true);
    expect(await checkPerms(superAdmin, 'platform.dashboard.view')).toBe(true);
    expect(await checkPerms(superAdmin, 'platform.settings.manage')).toBe(true);

    for (const nonSuper of [schoolAdmin, teacher, student, guardian]) {
      expect(() =>
        roleGuard.canActivate({ getHandler: () => () => {}, getClass: () => class {}, switchToHttp: () => ({ getRequest: () => ({ user: nonSuper }) }) } as any),
      ).toThrow(ForbiddenException);
      await expect(checkPerms(nonSuper, 'platform.dashboard.view')).rejects.toThrow(ForbiddenException);
      await expect(checkPerms(nonSuper, 'platform.settings.manage')).rejects.toThrow(ForbiddenException);
      await expect(checkPerms(nonSuper, 'platform.users.manage')).rejects.toThrow(ForbiddenException);
      await expect(checkPerms(nonSuper, 'platform.audit.view')).rejects.toThrow(ForbiddenException);
    }

    expect(SYSTEM_ROLE_DEFINITIONS.length).toBeGreaterThanOrEqual(5);
    expect(PERMISSION_CATALOG.some((p) => p.code === 'platform.settings.manage')).toBe(true);
  });

  it('computes real cross-platform telemetry, manages institution lifecycle, admins, users, security, and settings', async () => {
    const now = new Date();
    const institutions: any[] = [
      {
        id: 'inst-1',
        name: 'Alpha School',
        slug: 'alpha',
        status: InstitutionStatus.ACTIVE,
        isActive: true,
        subscriptionPlan: SubscriptionPlan.PRO,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        maxUsers: 500,
        maxClassrooms: 100,
        settings: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'inst-2',
        name: 'Beta Academy',
        slug: 'beta',
        status: InstitutionStatus.PENDING,
        isActive: false,
        subscriptionPlan: SubscriptionPlan.STANDARD,
        subscriptionStatus: SubscriptionStatus.TRIAL,
        maxUsers: 200,
        maxClassrooms: 50,
        settings: {},
        createdAt: now,
        updatedAt: now,
      },
    ];
    const users: any[] = [
      { id: 'sa-1', email: 'sa@platform.edu', displayName: 'Super Admin', institutionId: 'inst-1', isActive: true, isVerified: true, lastLoginAt: now, createdAt: now },
      { id: 'adm-1', email: 'admin1@alpha.edu', displayName: 'Admin One', institutionId: 'inst-1', isActive: true, isVerified: true, lastLoginAt: now, createdAt: now },
      { id: 'tch-1', email: 'tch1@alpha.edu', displayName: 'Teacher One', institutionId: 'inst-1', isActive: true, isVerified: true, lastLoginAt: now, createdAt: now },
      { id: 'stu-1', email: 'stu1@alpha.edu', displayName: 'Student One', institutionId: 'inst-1', isActive: true, isVerified: true, lastLoginAt: now, createdAt: now },
      { id: 'par-1', email: 'par1@alpha.edu', displayName: 'Parent One', institutionId: 'inst-1', isActive: true, isVerified: true, lastLoginAt: null, createdAt: now },
      { id: 'adm-2', email: 'admin2@beta.edu', displayName: 'Admin Two', institutionId: 'inst-2', isActive: true, isVerified: true, lastLoginAt: null, createdAt: now },
    ];
    const userRoles: any[] = [
      { userId: 'sa-1', institutionId: 'inst-1', roleName: RoleName.PLATFORM_SUPER_ADMIN },
      { userId: 'adm-1', institutionId: 'inst-1', roleName: RoleName.ADMIN },
      { userId: 'tch-1', institutionId: 'inst-1', roleName: RoleName.TEACHER },
      { userId: 'stu-1', institutionId: 'inst-1', roleName: RoleName.STUDENT },
      { userId: 'par-1', institutionId: 'inst-1', roleName: RoleName.GUARDIAN },
      { userId: 'adm-2', institutionId: 'inst-2', roleName: RoleName.ADMIN },
    ];
    const courses: any[] = [
      { id: 'c-1', institutionId: 'inst-1', status: ClassStatus.ACTIVE },
      { id: 'c-2', institutionId: 'inst-2', status: ClassStatus.ACTIVE },
    ];
    const audits: any[] = [
      { id: 'aud-1', institutionId: 'inst-1', actorEmail: 'stu1@alpha.edu', eventType: 'RBAC_ACCESS_DENIED', resourceType: 'permission', createdAt: now },
    ];
    const settingsStore: any[] = [];
    const sessionUpdateMock = jest.fn().mockResolvedValue({ affected: 1 });
    const auditLogMock = { log: jest.fn(async (p: any) => { audits.unshift({ id: `aud-${audits.length + 1}`, createdAt: new Date(), ...p }); }) };

    let seq = 10;
    const manager = {
      create: jest.fn((_cls: any, d: any) => ({ id: `id-${seq++}`, createdAt: now, updatedAt: now, ...d })),
      save: jest.fn(async (obj: any) => {
        if ('slug' in obj) institutions.push(obj);
        else if ('email' in obj) users.push(obj);
        else if ('roleName' in obj) userRoles.push(obj);
        return obj;
      }),
    };

    const service = new SuperAdminService(
      { transaction: jest.fn(async (fn: any) => fn(manager)) } as any,
      {
        find: jest.fn(async () => [...institutions]),
        findOne: jest.fn(async ({ where }: any) => institutions.find((i) => (where.slug ? i.slug === where.slug : i.id === where.id)) || null),
        save: jest.fn(async (i: any) => {
          const idx = institutions.findIndex((x) => x.id === i.id);
          if (idx >= 0) institutions[idx] = { ...institutions[idx], ...i };
          return i;
        }),
      } as any,
      {
        findOne: jest.fn(async () => settingsStore[0] || null),
        create: jest.fn((d: any) => ({ id: 'set-1', ...d })),
        save: jest.fn(async (s: any) => {
          settingsStore[0] = s;
          return s;
        }),
      } as any,
      {
        count: jest.fn(async () => users.length),
        find: jest.fn(async ({ where }: any = {}) => {
          if (where?.institutionId) return users.filter((u) => u.institutionId === where.institutionId);
          if (where?.isActive === false) return users.filter((u) => !u.isActive);
          return [...users];
        }),
        findOne: jest.fn(async ({ where }: any) => users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) || null),
        update: jest.fn(async (id: string, patch: any) => {
          const u = users.find((x) => x.id === id);
          if (u) Object.assign(u, patch);
        }),
      } as any,
      {
        find: jest.fn(async ({ where }: any = {}) =>
          userRoles.filter((r) => {
            if (where?.institutionId && r.institutionId !== where.institutionId) return false;
            if (where?.roleName) {
              const vals = Array.isArray(where.roleName._value)
                ? where.roleName._value
                : [where.roleName];
              if (!vals.includes(r.roleName)) return false;
            }
            return true;
          }),
        ),
        findOne: jest.fn(async () => null),
        create: jest.fn((d: any) => d),
        save: jest.fn(async (d: any) => {
          userRoles.push(d);
          return d;
        }),
        delete: jest.fn(async () => ({ affected: 1 })),
      } as any,
      {
        count: jest.fn(async ({ where }: any = {}) => (where?.status ? courses.filter((c) => c.status === where.status).length : courses.length)),
        find: jest.fn(async ({ where }: any = {}) => (where?.institutionId ? courses.filter((c) => c.institutionId === where.institutionId) : [...courses])),
      } as any,
      {
        count: jest.fn(async () => 4),
        update: sessionUpdateMock,
      } as any,
      { find: jest.fn(async () => []) } as any,
      { count: jest.fn(async () => 12) } as any,
      {
        count: jest.fn(async () => audits.length),
        find: jest.fn(async () => [...audits]),
        createQueryBuilder: jest.fn(() => {
          const qb: any = {
            orderBy: () => qb,
            andWhere: () => qb,
            skip: () => qb,
            take: () => qb,
            getManyAndCount: async () => [[...audits], audits.length],
          };
          return qb;
        }),
      } as any,
      auditLogMock as any,
    );

    const superAdmin = makeAuthUser('sa-1', 'inst-1', [RoleName.PLATFORM_SUPER_ADMIN]);

    // 1. Dashboard metrics
    const dash = await service.getDashboard();
    expect(dash.totalInstitutions).toBe(2);
    expect(dash.activeInstitutions).toBe(1);
    expect(dash.pendingInstitutions).toBe(1);
    expect(dash.totalUsers).toBe(6);
    expect(dash.totalTeachers).toBe(1);
    expect(dash.totalStudents).toBe(1);
    expect(dash.totalParents).toBe(1);
    expect(dash.totalClassrooms).toBe(2);

    // 2. Approve pending institution, suspend, reject, create
    await service.transitionInstitutionStatus(superAdmin, 'inst-2', InstitutionStatus.ACTIVE, 'SUPER_ADMIN_INSTITUTION_APPROVED');
    expect(institutions.find((i) => i.id === 'inst-2').status).toBe(InstitutionStatus.ACTIVE);

    await service.transitionInstitutionStatus(superAdmin, 'inst-2', InstitutionStatus.SUSPENDED, 'SUPER_ADMIN_INSTITUTION_SUSPENDED', 'Billing hold');
    expect(institutions.find((i) => i.id === 'inst-2').isActive).toBe(false);
    expect(sessionUpdateMock).toHaveBeenCalled();

    const created = await service.createInstitution(superAdmin, {
      name: 'Gamma University',
      slug: 'gamma-univ',
      domain: 'gamma.edu',
      subscriptionPlan: SubscriptionPlan.ENTERPRISE,
      initialAdminEmail: 'dean@gamma.edu',
      initialAdminPassword: 'StrongPassword#2026',
      initialAdminName: 'Dean Gamma',
    });
    expect(created.institution.slug).toBe('gamma-univ');
    expect(created.initialAdmin?.email).toBe('dean@gamma.edu');

    // Detail exposes admins & stats, never passwordHash
    const detail = await service.getInstitutionDetail('inst-1');
    expect(detail.administrators.length).toBe(1);
    expect((detail.administrators[0] as any).passwordHash).toBeUndefined();

    // 3. Super Admin account creation & self-suspend block
    const sa2 = await service.createSuperAdminAccount(superAdmin, {
      email: 'ops-superadmin@smartclass.edu',
      password: 'VeryStrongPassword!2026',
      displayName: 'Ops Super Admin',
    });
    expect(sa2.roles).toEqual([RoleName.PLATFORM_SUPER_ADMIN]);
    await expect(service.setUserActiveStatus(superAdmin, 'sa-1', false)).rejects.toThrow(BadRequestException);

    // Security review
    const security = await service.getSecurityIssues();
    expect(security.alerts.length).toBeGreaterThanOrEqual(1);
    expect(security.summary.adminsWithoutMfaCount).toBeGreaterThanOrEqual(1);

    // 4. Platform Settings update + audit trail
    const updatedSettings = await service.updatePlatformSettings(superAdmin, {
      platformName: 'SmartClass Enterprise Cloud',
      institutionRegistrationMode: InstitutionRegistrationMode.APPROVAL_REQUIRED,
      paidSubscriptionsEnabled: true,
      enforceMfaForAdmins: true,
    });
    expect(updatedSettings.platformName).toBe('SmartClass Enterprise Cloud');
    expect(updatedSettings.institutionRegistrationMode).toBe(InstitutionRegistrationMode.APPROVAL_REQUIRED);

    const logs = await service.listPlatformAuditLogs({});
    expect(logs.items.some((e) => e.eventType === 'SUPER_ADMIN_SETTINGS_UPDATED')).toBe(true);
    expect(logs.items.some((e) => e.eventType === 'SUPER_ADMIN_INSTITUTION_CREATED')).toBe(true);
  });
});
