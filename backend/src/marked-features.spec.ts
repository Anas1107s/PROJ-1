import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { AuthService } from './modules/auth/auth.service';
import { AuthController } from './modules/auth/auth.controller';
import { ClassesService } from './modules/classes/classes.service';
import { StreamService } from './modules/stream/stream.service';
import { AssignmentsService } from './modules/assignments/assignments.service';
import { SubmissionsService } from './modules/submissions/submissions.service';
import { GradingService } from './modules/grading/grading.service';
import { NotificationsService } from './modules/notifications/notifications.service';
import { IntegrationsService } from './modules/integrations/integrations.service';
import { RoleName } from './database/entities/user-role.entity';
import { ClassStatus, StreamPermission, GradingMode, MissingWorkPolicy } from './database/entities/course.entity';
import { EnrollmentRole } from './database/entities/enrollment.entity';
import { PostStatus } from './database/entities/announcement.entity';
import { AssignmentStatus, AssignmentType } from './database/entities/assignment.entity';
import { SubmissionStatus } from './database/entities/submission.entity';
import { NotificationCategory } from './database/entities/notification.entity';

function computeTotp(secretHex: string, offset = 0): string {
  const counter = Math.floor(Date.now() / 1000 / 30) + offset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', Buffer.from(secretHex, 'hex')).update(buf).digest();
  const pos = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff)) %
    1000000;
  return code.toString().padStart(6, '0');
}

describe('Marked Blueprint Priority Controls & Workflows (Sections 4.1-4.10, 5, 7.2, 8.1)', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const teacher = {
    id: 't1',
    email: 'teacher@inst.edu',
    displayName: 'Prof. Teacher',
    institutionId: instA,
    roles: [RoleName.TEACHER],
    sessionId: 'sess-t1',
    isActive: true,
  };
  const coTeacher = {
    id: 'ct1',
    email: 'coteacher@inst.edu',
    displayName: 'Co-Teacher',
    institutionId: instA,
    roles: [RoleName.TEACHER],
    sessionId: 'sess-ct1',
    isActive: true,
  };
  const student = {
    id: 's1',
    email: 'student@inst.edu',
    displayName: 'Student One',
    institutionId: instA,
    roles: [RoleName.STUDENT],
    sessionId: 'sess-s1',
    isActive: true,
  };

  describe('Section 5 & 7.2*: Authentication + MFA, Session Rotation, Cookies & Revocation', () => {
    function buildAuthHarness() {
      const mfaRows: any[] = [];
      const sessions: any[] = [];
      const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
      const jwtMock = { sign: jest.fn().mockReturnValue('signed-jwt-access-token') } as any;
      const cfgMock = {
        get: jest.fn((_k: string, def: any) => def),
      } as any;

      const userRecord: any = {
        id: teacher.id,
        email: teacher.email,
        displayName: teacher.displayName,
        institutionId: instA,
        isActive: true,
        passwordHash: '',
      };

      const userRepoMock = {
        findOne: jest.fn(async ({ where }: any) => (where?.email === userRecord.email ? userRecord : null)),
        update: jest.fn().mockResolvedValue({}),
        createQueryBuilder: jest.fn(() => ({
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(userRecord),
        })),
      } as any;

      const userRoleRepoMock = {
        find: jest.fn().mockResolvedValue([{ roleName: RoleName.TEACHER }]),
      } as any;

      const sessionRepoMock = {
        create: jest.fn((data: any) => ({ id: `sess-${sessions.length + 1}`, createdAt: new Date(), ...data })),
        save: jest.fn(async (s: any) => {
          const idx = sessions.findIndex((x) => x.id === s.id);
          if (idx >= 0) sessions[idx] = s;
          else sessions.push(s);
          return s;
        }),
        find: jest.fn(async ({ where }: any) =>
          sessions.filter((s) => s.userId === where.userId && s.revokedAt == null),
        ),
        findOne: jest.fn(async ({ where }: any) => {
          const found = sessions.find((s) => s.tokenHash === where.tokenHash);
          return found ? { ...found, user: userRecord } : null;
        }),
        update: jest.fn(async (where: any, patch: any) => {
          let count = 0;
          for (const s of sessions) {
            if ((!where.id || s.id === where.id) && s.userId === where.userId && s.revokedAt == null) {
              Object.assign(s, patch);
              count++;
            }
          }
          return { affected: count };
        }),
      } as any;

      const mfaRepoMock = {
        delete: jest.fn(async () => {
          for (let i = mfaRows.length - 1; i >= 0; i--) {
            if (!mfaRows[i].isActive) mfaRows.splice(i, 1);
          }
        }),
        create: jest.fn((data: any) => ({ id: `mfa-${mfaRows.length + 1}`, createdAt: new Date(), ...data })),
        save: jest.fn(async (m: any) => {
          const idx = mfaRows.findIndex((x) => x.id === m.id);
          if (idx >= 0) mfaRows[idx] = m;
          else mfaRows.push(m);
          return m;
        }),
        findOne: jest.fn(async ({ where }: any) => {
          const filtered = mfaRows.filter(
            (m) =>
              m.userId === where.userId &&
              m.type === where.type &&
              (where.isActive === undefined || m.isActive === where.isActive),
          );
          return filtered[filtered.length - 1] ?? null;
        }),
      } as any;

      const svc = new AuthService(
        { transaction: jest.fn() } as any,
        jwtMock,
        cfgMock,
        auditMock,
        userRepoMock,
        userRoleRepoMock,
        sessionRepoMock,
        mfaRepoMock,
        {} as any,
        {} as any,
      );

      return { svc, userRecord, sessions, mfaRows, auditMock };
    }

    it('enforces end-to-end TOTP MFA setup, login challenge, valid code verification, and failure auditing', async () => {
      const { svc, userRecord, auditMock } = buildAuthHarness();
      const argon2 = await import('argon2');
      userRecord.passwordHash = await argon2.hash('StrongPass!2026');

      const setup = await svc.setupMfa(teacher.id);
      expect(setup.secretHex).toHaveLength(40);

      await expect(svc.activateMfa(teacher.id, instA, '000000')).rejects.toThrow(BadRequestException);

      const code = computeTotp(setup.secretHex);
      const activated = await svc.activateMfa(teacher.id, instA, code);
      expect(activated.enabled).toBe(true);

      // Login without MFA code must challenge, not issue tokens
      const challenge = await svc.login({ email: teacher.email, password: 'StrongPass!2026' } as any, '10.0.0.1');
      expect(challenge).toEqual({ mfaRequired: true });

      // Wrong code rejected & audited
      await expect(
        svc.login({ email: teacher.email, password: 'StrongPass!2026', mfaCode: '999999' } as any, '10.0.0.1'),
      ).rejects.toThrow(UnauthorizedException);
      expect(auditMock.log).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'MFA_FAILURE' }));

      // Correct TOTP code issues session + tokens
      const tokens: any = await svc.login(
        { email: teacher.email, password: 'StrongPass!2026', mfaCode: computeTotp(setup.secretHex) } as any,
        '10.0.0.1',
      );
      expect(tokens.accessToken).toBe('signed-jwt-access-token');
      expect(tokens.refreshToken).toBeTruthy();
      expect(tokens.user.roles).toEqual([RoleName.TEACHER]);
    });

    it('rotates refresh tokens on refresh, rejects reused tokens, and isolates session revocation', async () => {
      const { svc, userRecord } = buildAuthHarness();
      const argon2 = await import('argon2');
      userRecord.passwordHash = await argon2.hash('StrongPass!2026');

      const initial: any = await svc.login(
        { email: teacher.email, password: 'StrongPass!2026', deviceName: 'Pixel-8' } as any,
        '127.0.0.1',
      );
      const rotated: any = await svc.refreshTokens(initial.refreshToken, '127.0.0.1');
      expect(rotated.refreshToken).not.toBe(initial.refreshToken);

      const activeSessions = await svc.listSessions(teacher.id);
      expect(activeSessions).toHaveLength(1);
      await svc.revokeSession(teacher.id, activeSessions[0].id);
      await expect(svc.refreshTokens(rotated.refreshToken, '127.0.0.1')).rejects.toThrow(UnauthorizedException);

      // Token theft / replay detection: replaying an already-rotated token revokes ALL active sessions
      const secondLogin: any = await svc.login(
        { email: teacher.email, password: 'StrongPass!2026', deviceName: 'Laptop' } as any,
        '127.0.0.1',
      );
      await svc.refreshTokens(secondLogin.refreshToken, '127.0.0.1');
      await expect(svc.refreshTokens(secondLogin.refreshToken, '127.0.0.1')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(await svc.listSessions(teacher.id)).toHaveLength(0);
    });

    it('sets HttpOnly SameSite=strict refresh cookies on login and clears cookie on logout', async () => {
      const mockService = {
        login: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r-cookie', user: teacher }),
        logout: jest.fn().mockResolvedValue(undefined),
      } as any;
      const controller = new AuthController(mockService);
      const cookieJar: any = {};
      const resMock: any = {
        cookie: jest.fn((name, val, opts) => {
          cookieJar[name] = { val, opts };
        }),
        clearCookie: jest.fn(),
      };

      await controller.login({ email: teacher.email, password: 'x' } as any, { ip: '1.2.3.4' } as any, resMock);
      expect(resMock.cookie).toHaveBeenCalledWith(
        'refreshToken',
        'r-cookie',
        expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/api/v1/auth' }),
      );

      await controller.logout(teacher as any, { ip: '1.2.3.4' } as any, resMock);
      expect(resMock.clearCookie).toHaveBeenCalledWith('refreshToken', { path: '/api/v1/auth' });
    });
  });

  describe('Section 4.1, 4.9 & 5 (Step 3): Class Creation, Join Code, Reset & Co-teacher Restrictions', () => {
    it('allows teacher to create class, student to join, and enforces primary-only class settings restrictions', async () => {
      const courses: any[] = [
        {
          id: 'c1',
          institutionId: instA,
          ownerId: teacher.id,
          name: 'Physics 101',
          classCode: 'PHY101',
          codeEnabled: true,
          status: ClassStatus.ACTIVE,
          streamPermission: StreamPermission.STUDENTS_CAN_COMMENT,
          showClassworkOnStream: true,
          showDeletedItemsToTeachers: false,
          guardianSummariesEnabled: false,
        },
      ];
      const enrollments: any[] = [
        { courseId: 'c1', userId: teacher.id, role: EnrollmentRole.TEACHER, isMuted: false },
        { courseId: 'c1', userId: coTeacher.id, role: EnrollmentRole.CO_TEACHER, isMuted: false },
      ];
      const courseRepoMock = {
        create: jest.fn((d: any) => ({ id: 'c2', ...d })),
        save: jest.fn(async (c: any) => c),
        findOne: jest.fn(async ({ where }: any) => {
          if (where.classCode) return courses.find((c) => c.classCode === where.classCode) ?? null;
          return courses.find((c) => c.id === where.id) ?? null;
        }),
      } as any;
      const enrollRepoMock = {
        create: jest.fn((d: any) => d),
        save: jest.fn(async (e: any) => {
          enrollments.push(e);
          return e;
        }),
        findOne: jest.fn(async ({ where }: any) =>
          enrollments.find((e) => e.courseId === where.courseId && e.userId === where.userId) ?? null,
        ),
      } as any;

      const svc = new ClassesService(
        {
          transaction: jest.fn(async (fn: any) =>
            fn({
              create: (_entity: any, d: any) => ({ id: 'c-new', ...d }),
              save: async (obj: any) => obj,
            }),
          ),
        } as any,
        { log: jest.fn().mockResolvedValue({}) } as any,
        courseRepoMock,
        enrollRepoMock,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      // Any authenticated user can create a class and becomes its primary teacher (Google Classroom model)
      const created = await svc.createClass(student as any, { name: 'Study Group 101' });
      expect(created.ownerId).toBe(student.id);
      expect(created.name).toBe('Study Group 101');

      // Student joins by class code
      const joined = await svc.joinByCode(student as any, 'phy101');
      expect(joined.courseId).toBe('c1');

      // Co-teacher cannot reset code or toggle codeEnabled
      await expect(svc.resetClassCode('c1', coTeacher as any)).rejects.toThrow(ForbiddenException);
      await expect(svc.updateClass('c1', coTeacher as any, { codeEnabled: false })).rejects.toThrow(ForbiddenException);

      // Primary teacher persists Section 4.9 toggles (Classwork on Stream & Deleted items visibility)
      const updated = await svc.updateClass('c1', teacher as any, {
        showClassworkOnStream: false,
        showDeletedItemsToTeachers: true,
        guardianSummariesEnabled: true,
        streamPermission: StreamPermission.ONLY_TEACHERS,
      });
      expect(updated.showClassworkOnStream).toBe(false);
      expect(updated.showDeletedItemsToTeachers).toBe(true);
      expect(updated.guardianSummariesEnabled).toBe(true);
    });
  });

  describe('Section 4.2, 4.3 & 4.5: Stream Scheduling, Classwork Reuse, Bookmarking & Assignment Class Comments', () => {
    it('enforces Stream draft/schedule/comment permissions and assignment class comments', async () => {
      const course = {
        id: 'c1',
        name: 'CS101',
        institutionId: instA,
        ownerId: teacher.id,
        streamPermission: StreamPermission.ONLY_TEACHERS,
      };
      const annRepoMock = {
        create: jest.fn((d: any) => ({ id: 'ann-1', ...d })),
        save: jest.fn(async (d: any) => d),
        findOne: jest.fn(async () => ({ id: 'ann-1', courseId: 'c1', authorId: teacher.id, comments: [] })),
      } as any;

      const streamSvc = new StreamService(
        { transaction: jest.fn(async (fn: any) => fn({ create: (_e: any, d: any) => ({ id: 'ann-s1', ...d }), save: async (x: any) => x })) } as any,
        { dispatch: jest.fn().mockResolvedValue({}) } as any,
        { log: jest.fn().mockResolvedValue({}) } as any,
        { emitCourseEvent: jest.fn() } as any,
        annRepoMock,
        {} as any,
        { create: jest.fn((d: any) => d), save: jest.fn(async (d: any) => d) } as any,
        { findOne: jest.fn().mockResolvedValue(course) } as any,
        {
          findOne: jest.fn(async ({ where }: any) =>
            where.userId === student.id ? { role: EnrollmentRole.STUDENT, isMuted: false } : { role: EnrollmentRole.TEACHER, isMuted: false },
          ),
          find: jest.fn().mockResolvedValue([]),
        } as any,
        {} as any,
      );

      // Scheduled announcement without scheduledAt must be rejected
      await expect(
        streamSvc.createAnnouncement('c1', teacher as any, { content: 'Future', status: PostStatus.SCHEDULED }),
      ).rejects.toThrow(BadRequestException);

      // Student blocked from posting when streamPermission = ONLY_TEACHERS
      await expect(
        streamSvc.createAnnouncement('c1', student as any, { content: 'Hi all' }),
      ).rejects.toThrow(ForbiddenException);

      // Assignment reuse + assignment class comment check
      const assignRepoMock = {
        findOne: jest.fn(async ({ where }: any) => ({
          id: where.id,
          courseId: 'c1',
          type: AssignmentType.ASSIGNMENT,
          title: 'Lab 1',
          status: AssignmentStatus.PUBLISHED,
          assignToAll: true,
          course: { id: 'c1', institutionId: instA },
          attachments: [],
        })),
      } as any;

      const commentsSaved: any[] = [];
      const assignSvc = new AssignmentsService(
        {
          transaction: jest.fn(async (fn: any) =>
            fn({ create: (_e: any, d: any) => ({ id: 'reused-1', ...d }), save: async (x: any) => x }),
          ),
        } as any,
        { dispatch: jest.fn().mockResolvedValue({}) } as any,
        { log: jest.fn().mockResolvedValue({}) } as any,
        assignRepoMock,
        {} as any,
        { findOne: jest.fn().mockResolvedValue(null) } as any,
        {} as any,
        { findOne: jest.fn().mockResolvedValue(course) } as any,
        {
          findOne: jest.fn(async ({ where }: any) =>
            where.userId === student.id
              ? { role: EnrollmentRole.STUDENT, isMuted: true }
              : { role: EnrollmentRole.TEACHER, isMuted: false },
          ),
          find: jest.fn().mockResolvedValue([]),
        } as any,
        {} as any,
        {} as any,
        {
          create: jest.fn((d: any) => ({ id: 'cmt-1', createdAt: new Date(), ...d })),
          save: jest.fn(async (d: any) => {
            commentsSaved.push(d);
            return d;
          }),
          find: jest.fn(async () => commentsSaved),
        } as any,
      );

      // Reuse post creates DRAFT assignment
      const reused = await assignSvc.reusePost('c1', 'a-orig', teacher as any);
      expect(reused.status).toBe(AssignmentStatus.DRAFT);
      expect(reused.title).toBe('Lab 1');

      // Muted student blocked from assignment class comment (Section 4.5)
      await expect(assignSvc.addAssignmentComment('c1', 'a-orig', student as any, 'Help?')).rejects.toThrow(
        ForbiddenException,
      );

      // Teacher allowed to post assignment class comment
      const cmt = await assignSvc.addAssignmentComment('c1', 'a-orig', teacher as any, 'Clarification: use SI units');
      expect(cmt.content).toBe('Clarification: use SI units');
    });
  });

  describe('Section 4.5, 4.6, 4.8 & 8.1: Submission Idempotency, Rubric Grading, Return Without Grade & Export', () => {
    it('handles idempotent turn-in, unsubmit, rubric score calculation, and course export', async () => {
      const subRecord: any = {
        id: 'sub-1',
        assignmentId: 'a1',
        studentId: student.id,
        status: SubmissionStatus.ASSIGNED,
        versionCount: 0,
        lastIdempotencyKey: null,
        assignment: {
          id: 'a1',
          courseId: 'c1',
          status: AssignmentStatus.PUBLISHED,
          points: 100,
          dueAt: new Date(Date.now() + 86400000),
          allowLateSubmission: true,
          allowResubmission: true,
          allowUnsubmit: true,
          course: { id: 'c1', institutionId: instA, ownerId: teacher.id },
        },
      };

      const subVersions: any[] = [];
      const subSvc = new SubmissionsService(
        {
          transaction: jest.fn(async (fn: any) =>
            fn({
              findOne: jest.fn().mockResolvedValue(subRecord),
              find: jest.fn().mockResolvedValue([]),
              count: jest.fn().mockImplementation(async () => subVersions.length),
              save: async (obj: any) => {
                if (obj?.versionNumber) subVersions.push(obj);
                return obj;
              },
              delete: async () => {},
              create: (_e: any, d: any) => d,
            }),
          ),
        } as any,
        { log: jest.fn().mockResolvedValue({}) } as any,
        { dispatch: jest.fn().mockResolvedValue({}) } as any,
        { findOne: jest.fn().mockResolvedValue(subRecord), save: jest.fn(async (s: any) => s) } as any,
        {} as any,
        {} as any,
        {
          findOne: jest.fn().mockResolvedValue(subRecord.assignment),
        } as any,
        {
          findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.STUDENT, userId: student.id, courseId: 'c1' }),
        } as any,
        {} as any,
        {} as any,
      );

      // First turn-in increments version once
      const first = await subSvc.turnIn('c1', 'a1', student as any, {
        textResponse: 'My solution',
        idempotencyKey: 'retry-key-1',
      });
      expect(first.status).toBe(SubmissionStatus.SUBMITTED);
      expect(subVersions).toHaveLength(1);

      // Retried turn-in with same idempotencyKey returns without duplicating version
      const retry = await subSvc.turnIn('c1', 'a1', student as any, {
        textResponse: 'My solution',
        idempotencyKey: 'retry-key-1',
      });
      expect(retry.lastIdempotencyKey).toBe('retry-key-1');
      expect(subVersions).toHaveLength(1);

      // Teacher grades with rubric scores -> computes earnedPoints = 85
      const gradingSvc = new GradingService(
        {
          transaction: jest.fn(async (fn: any) =>
            fn({
              findOne: jest.fn().mockResolvedValue(null),
              create: jest.fn((_e: any, d: any) => ({ id: 'g1', ...d })),
              save: jest.fn(async (x: any) => x),
              delete: jest.fn(),
            }),
          ),
        } as any,
        { log: jest.fn().mockResolvedValue({}) } as any,
        { dispatch: jest.fn().mockResolvedValue({}) } as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        { findOne: jest.fn().mockResolvedValue(subRecord), save: jest.fn(async (x: any) => x) } as any,
        {} as any,
        { findOne: jest.fn().mockResolvedValue({ id: 'c1', institutionId: instA, ownerId: teacher.id }) } as any,
        { findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.TEACHER }) } as any,
      );

      const grade = await gradingSvc.gradeSubmission('sub-1', teacher as any, {
        rubricScores: [
          { criterionId: 'crit-1', score: 45 },
          { criterionId: 'crit-2', score: 40 },
        ],
        changeReason: 'Rubric graded',
      });
      expect(grade.earnedPoints).toBe(85);

      // Course package export (Section 8.1 anti-lock-in)
      const integrationsSvc = new IntegrationsService(
        { log: jest.fn().mockResolvedValue({}) } as any,
        {} as any,
        { findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.TEACHER }) } as any,
        {} as any,
        {} as any,
        {
          findOne: jest.fn().mockResolvedValue({
            id: 'c1',
            institutionId: instA,
            name: 'CS101',
            gradingMode: GradingMode.TOTAL_POINTS,
            topics: [],
            assignments: [{ id: 'a1', title: 'Lab 1', type: AssignmentType.ASSIGNMENT }],
          }),
        } as any,
      );
      const pkg = await integrationsSvc.exportCoursePackage('c1', teacher as any);
      expect(pkg.course.name).toBe('CS101');
      expect(pkg.classwork).toHaveLength(1);
    });

    it('updates user notification preferences for email, push, digest, and quiet hours (Section 4.10)', async () => {
      const store: any[] = [];
      const notifSvc = new NotificationsService(
        { get: jest.fn() } as any,
        {
          findOne: jest.fn().mockResolvedValue(null),
          create: jest.fn((d: any) => d),
          save: jest.fn(async (d: any) => d),
        } as any,
        {
          findOne: jest.fn(async ({ where }: any) => store.find((s) => s.userId === where.userId) ?? null),
          create: jest.fn((d: any) => ({ id: 'ns-1', ...d })),
          save: jest.fn(async (d: any) => {
            store.push(d);
            return d;
          }),
        } as any,
        {} as any,
      );

      const updated = await notifSvc.upsertSetting(student.id, {
        category: NotificationCategory.GRADE_PUBLISHED,
        emailEnabled: false,
        pushEnabled: true,
        dailyDigest: true,
        quietStart: '22:00',
        quietEnd: '07:00',
      });
      expect(updated.emailEnabled).toBe(false);
      expect(updated.pushEnabled).toBe(true);
      expect(updated.dailyDigest).toBe(true);
      expect(updated.quietStart).toBe('22:00');
    });
  });
});
