import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RoleName } from '../../database/entities/user-role.entity';
import { LoginRoleFilter, SelfRegisterRole } from './dto/auth.dto';
import * as firebaseAdminUtil from '../../common/firebase/firebase-admin.util';

describe('AuthService Firebase Token Exchange', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function createHarness(existingUser: any = null) {
    const users: any[] = existingUser ? [existingUser] : [];
    const roles: any[] = existingUser ? [{ userId: existingUser.id, institutionId: existingUser.institutionId, roleName: RoleName.TEACHER }] : [];
    const sessions: any[] = [];
    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const jwtMock = { sign: jest.fn().mockReturnValue('smartclass-jwt') } as any;
    const cfgMock = { get: jest.fn((_k: string, d: any) => d) } as any;

    const inst = { id: 'inst-1', slug: 'demo-academy', isActive: true };

    const userRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        users.find((u) => (where.email && u.email === where.email) || (where.phone && u.phone === where.phone)) ?? null,
      ),
      update: jest.fn(async (id: string, patch: any) => {
        const u = users.find((x) => x.id === id);
        if (u) Object.assign(u, patch);
      }),
    } as any;

    const userRoleRepo = {
      find: jest.fn(async ({ where }: any) => roles.filter((r) => r.userId === where.userId)),
      count: jest.fn(async ({ where }: any) =>
        roles.filter((r) => !where?.roleName || r.roleName === where.roleName).length,
      ),
    } as any;

    const sessionRepo = {
      create: jest.fn((d: any) => ({ id: `sess-${sessions.length + 1}`, ...d })),
      save: jest.fn(async (s: any) => {
        sessions.push(s);
        return s;
      }),
    } as any;

    const mfaRepo = { findOne: jest.fn().mockResolvedValue(null) } as any;
    const instRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        where.slug === inst.slug
          ? inst
          : where.slug === 'smartclass-workspace'
            ? { id: 'inst-ws', slug: 'smartclass-workspace', isActive: true }
            : null,
      ),
    } as any;

    const dataSource = {
      transaction: jest.fn(async (fn: any) => {
        const manager = {
          create: (_cls: any, data: any) => ({ id: 'u-new', ...data }),
          save: async (obj: any) => {
            if (obj.email) users.push(obj);
            if (obj.roleName) roles.push(obj);
            return obj;
          },
        };
        return fn(manager);
      }),
    } as any;

    const svc = new AuthService(
      dataSource,
      jwtMock,
      cfgMock,
      auditMock,
      userRepo,
      userRoleRepo,
      sessionRepo,
      mfaRepo,
      {} as any,
      instRepo,
    );

    return { svc, users, roles, auditMock };
  }

  it('exchanges a verified Firebase ID token for an existing user session', async () => {
    jest.spyOn(firebaseAdminUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-uid-1',
      email: 'teacher@demo.edu',
      email_verified: true,
      name: 'Prof. Elena',
    } as any);

    const { svc, auditMock } = createHarness({
      id: 'u-teacher',
      email: 'teacher@demo.edu',
      displayName: 'Prof. Elena',
      institutionId: 'inst-1',
      isActive: true,
      isVerified: false,
    });

    const res: any = await svc.firebaseAuth({ idToken: 'valid-firebase-token-123' }, '127.0.0.1');
    expect(res.accessToken).toBe('smartclass-jwt');
    expect(res.user.roles).toEqual([RoleName.TEACHER]);
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'FIREBASE_LOGIN_SUCCESS' }),
    );
  });

  it('auto-provisions a new STUDENT/GUARDIAN user when institutionSlug is provided', async () => {
    jest.spyOn(firebaseAdminUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-uid-2',
      email: 'newstudent@demo.edu',
      email_verified: true,
      name: 'New Student',
    } as any);

    const { svc, roles } = createHarness(null);
    const res: any = await svc.firebaseAuth({
      idToken: 'valid-firebase-token-456',
      institutionSlug: 'demo-academy',
      role: SelfRegisterRole.GUARDIAN,
    });

    expect(res.accessToken).toBe('smartclass-jwt');
    expect(res.user.roles).toEqual([RoleName.GUARDIAN]);
    expect(roles[0].roleName).toBe(RoleName.GUARDIAN);
  });

  it('rejects unknown Firebase user when institutionSlug is omitted or invalid', async () => {
    jest.spyOn(firebaseAdminUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-uid-3',
      email: 'stranger@demo.edu',
      email_verified: true,
    } as any);

    const { svc } = createHarness(null);
    await expect(svc.firebaseAuth({ idToken: 'valid-firebase-token-789' })).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      svc.firebaseAuth({ idToken: 'valid-firebase-token-789', institutionSlug: 'missing-school' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('matches and auto-provisions Phone OTP Firebase users without an email address', async () => {
    jest.spyOn(firebaseAdminUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb-phone-uid-1',
      phone_number: '+919876543210',
    } as any);

    const { svc, users } = createHarness(null);
    const reg: any = await svc.firebaseAuth({
      idToken: 'valid-phone-token',
      institutionSlug: 'demo-academy',
      displayName: 'Phone Student',
      role: SelfRegisterRole.STUDENT,
    });
    expect(reg.accessToken).toBe('smartclass-jwt');
    expect(users[0].phone).toBe('+919876543210');

    // Subsequent login without institutionSlug matches by phone number
    const login: any = await svc.firebaseAuth({ idToken: 'valid-phone-token' });
    expect(login.accessToken).toBe('smartclass-jwt');

    // Selecting an unheld expectedRole rejects login while matching expectedRole succeeds
    await expect(
      svc.firebaseAuth({ idToken: 'valid-phone-token', expectedRole: LoginRoleFilter.ADMIN }),
    ).rejects.toThrow(ForbiddenException);
    const matchedLogin: any = await svc.firebaseAuth({
      idToken: 'valid-phone-token',
      expectedRole: LoginRoleFilter.STUDENT,
    });
    expect(matchedLogin.accessToken).toBe('smartclass-jwt');
  });
});
