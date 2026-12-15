import { BadRequestException, ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  resolveCorsOrigins,
  resolveJwtAccessSecret,
  resolveJwtRefreshSecret,
  validateAndNormalizeEmail,
} from '../common/config/security-config.util';
import { resolvePostgresSslConfig } from '../config/database.config';
import { RedisThrottlerStorage } from '../common/redis/redis-throttler.storage';
import { SecureChannelService } from './secure-channel.service';
import { SecureEnvelopeMiddleware } from './secure-envelope.middleware';
import { AnalyticsService } from '../modules/analytics/analytics.service';
import { AttendanceService } from '../modules/attendance/attendance.service';
import { GuardianService } from '../modules/guardian/guardian.service';
import { AuthService } from '../modules/auth/auth.service';
import { FilesService } from '../modules/files/files.service';
import { FirestoreDatasetService } from '../common/firebase/firestore-dataset.service';
import { RoleName } from '../database/entities/user-role.entity';
import { EnrollmentRole } from '../database/entities/enrollment.entity';
import { SubmissionStatus } from '../database/entities/submission.entity';

describe('Security Audit Remediation & Feature Verification', () => {
  it('rejects fallback/missing JWT secrets, TLS rejectUnauthorized:false, and wildcard CORS in production', () => {
    const prodMissingJwt: any = {
      get: (k: string, d?: any) => {
        if (k === 'NODE_ENV') return 'production';
        if (k === 'JWT_ACCESS_SECRET') return 'dev-fallback-change-in-prod';
        return d;
      },
    };
    expect(() => resolveJwtAccessSecret(prodMissingJwt)).toThrow(/FATAL SECURITY CONFIG/);

    const prodValidDistinct: any = {
      get: (k: string, d?: any) => {
        if (k === 'NODE_ENV') return 'production';
        if (k === 'JWT_ACCESS_SECRET') return 'a'.repeat(40);
        if (k === 'JWT_REFRESH_SECRET') return 'b'.repeat(40);
        if (k === 'CORS_ORIGIN') return '*';
        return d;
      },
    };
    expect(resolveJwtAccessSecret(prodValidDistinct)).toBe('a'.repeat(40));
    expect(resolveJwtRefreshSecret(prodValidDistinct)).toBe('b'.repeat(40));
    expect(() => resolveCorsOrigins(prodValidDistinct)).toThrow(/Wildcard CORS_ORIGIN/);

    const prodTls = resolvePostgresSslConfig('production', 'true', '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----');
    expect(prodTls).toEqual({
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----',
    });
  });

  it('enforces Redis-backed/fallback rate limiting with block duration', async () => {
    const storage = new RedisThrottlerStorage({
      get: (_k: string, d?: any) => d,
    } as any);

    const r1 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
    expect(r1.totalHits).toBe(1);
    expect(r1.isBlocked).toBe(false);

    const r2 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
    expect(r2.totalHits).toBe(2);
    expect(r2.isBlocked).toBe(false);

    const r3 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
    expect(r3.totalHits).toBe(3);
    expect(r3.isBlocked).toBe(true);
    expect(r3.timeToBlockExpire).toBeGreaterThan(0);
    storage.onModuleDestroy();
  });

  it('requires X-SmartClass-Session when REQUIRE_SECURE_ENVELOPE=true while exempting handshake & multipart', async () => {
    const channel = new SecureChannelService();
    const cfg: any = {
      get: (k: string, d?: any) => (k === 'REQUIRE_SECURE_ENVELOPE' ? 'true' : d),
    };
    const middleware = new SecureEnvelopeMiddleware(channel, cfg);

    // Unauthenticated API request without X-SmartClass-Session is rejected (401)
    const jsonMock = jest.fn();
    const resMock: any = { status: jest.fn(() => ({ json: jsonMock })) };
    const nextMock = jest.fn();
    await middleware.use(
      { method: 'GET', originalUrl: '/api/v1/classes', headers: {}, header: () => undefined } as any,
      resMock,
      nextMock,
    );
    expect(resMock.status).toHaveBeenCalledWith(401);
    expect(nextMock).not.toHaveBeenCalled();

    // Security handshake route is exempt
    const nextHandshake = jest.fn();
    await middleware.use(
      { method: 'GET', originalUrl: '/api/v1/security/handshake', headers: {}, header: () => undefined } as any,
      resMock,
      nextHandshake,
    );
    expect(nextHandshake).toHaveBeenCalled();

    // Multipart upload is exempt
    const nextMultipart = jest.fn();
    await middleware.use(
      {
        method: 'POST',
        originalUrl: '/api/v1/files/upload',
        headers: { 'content-type': 'multipart/form-data; boundary=abc' },
        header: () => undefined,
      } as any,
      resMock,
      nextMultipart,
    );
    expect(nextMultipart).toHaveBeenCalled();
  });

  it('prevents global TEACHER cross-course over-privilege across Analytics, Attendance, and Guardian services', async () => {
    const inst = 'inst-1';
    const unrelatedTeacher: any = { id: 't-other', institutionId: inst, roles: [RoleName.TEACHER] };
    const mathTeacher: any = { id: 't-math', institutionId: inst, roles: [RoleName.TEACHER] };
    const studentId = 's1';

    // AnalyticsService: unrelated teacher blocked; mathTeacher only gets math course submission
    const analyticsSvc = new AnalyticsService(
      {
        find: jest.fn().mockResolvedValue([
          { assignmentId: 'a-math', status: SubmissionStatus.SUBMITTED, assignment: { courseId: 'c-math', title: 'Alg', points: 100 } },
          { assignmentId: 'a-chem', status: SubmissionStatus.MISSING, assignment: { courseId: 'c-chem', title: 'Lab', points: 100 } },
        ]),
      } as any,
      {} as any,
      { find: jest.fn().mockResolvedValue([]) } as any,
      { find: jest.fn().mockResolvedValue([]) } as any,
      { find: jest.fn().mockResolvedValue([]) } as any,
      {
        find: jest.fn().mockImplementation(async ({ where }: any) => {
          if (where.userId === studentId) {
            return [
              { courseId: 'c-math', userId: studentId, course: { institutionId: inst } },
              { courseId: 'c-chem', userId: studentId, course: { institutionId: inst } },
            ];
          }
          if (where.userId === unrelatedTeacher.id) return [];
          if (where.userId === mathTeacher.id) return [{ courseId: 'c-math', userId: mathTeacher.id, role: EnrollmentRole.TEACHER }];
          return [];
        }),
      } as any,
      { findOne: jest.fn().mockResolvedValue({ id: studentId, institutionId: inst }) } as any,
      {} as any,
      {} as any,
    );

    await expect(analyticsSvc.getStudentAnalytics(studentId, unrelatedTeacher)).rejects.toThrow(ForbiddenException);
    const scopedAnalytics = await analyticsSvc.getStudentAnalytics(studentId, mathTeacher);
    expect(scopedAnalytics.totalAssigned).toBe(1);
    expect(scopedAnalytics.missing).toBe(0); // Chemistry missing item must NOT leak to math teacher

    // AttendanceService: unrelated teacher blocked
    const attSvc = new AttendanceService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      { find: jest.fn().mockResolvedValue([]) } as any,
      {
        find: jest.fn().mockImplementation(async ({ where }: any) => {
          if (where.userId === studentId) return [{ courseId: 'c-chem', course: { institutionId: inst } }];
          return [];
        }),
      } as any,
    );
    await expect(attSvc.getStudentSummary(studentId, unrelatedTeacher)).rejects.toThrow(ForbiddenException);

    // GuardianService: unrelated teacher cannot approve guardian links
    const guardianSvc = new GuardianService(
      { log: jest.fn() } as any,
      {} as any,
      {
        findOne: jest.fn().mockImplementation(async ({ where }: any) => {
          if (where.email === 'g@x.edu') return { id: 'g1', institutionId: inst };
          if (where.email === 's@x.edu') return { id: studentId, institutionId: inst };
          return null;
        }),
      } as any,
      {
        find: jest.fn().mockResolvedValue([{ courseId: 'c-chem', userId: studentId }]),
        findOne: jest.fn().mockResolvedValue(null),
      } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(
      guardianSvc.createOrApproveRelationship(unrelatedTeacher, {
        guardianEmail: 'g@x.edu',
        studentEmail: 's@x.edu',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('never leaks devResetToken in forgotPassword response when NODE_ENV=production or SMTP delivered email', async () => {
    const mkAuthSvc = (nodeEnv: string, smtpSent: boolean) =>
      new AuthService(
        {} as any,
        {} as any,
        { get: (k: string, d?: any) => (k === 'NODE_ENV' ? nodeEnv : d) } as any,
        { log: jest.fn() } as any,
        { findOne: jest.fn().mockResolvedValue({ id: 'u1', email: 'u@x.edu', institutionId: 'inst-1' }) } as any,
        {} as any,
        {} as any,
        {} as any,
        { create: jest.fn((x) => x), save: jest.fn() } as any,
        {} as any,
        { sendEmail: jest.fn().mockResolvedValue(smtpSent) } as any,
      );

    const prodResp = await mkAuthSvc('production', false).forgotPassword('u@x.edu');
    expect((prodResp as any).devResetToken).toBeUndefined();

    const devSmtpResp = await mkAuthSvc('development', true).forgotPassword('u@x.edu');
    expect((devSmtpResp as any).devResetToken).toBeUndefined();
  });

  it('supports HTTP byte-range calculations and signed stream URL tampering protection', async () => {
    const filesSvc = new FilesService(
      { get: (_k: string, d?: any) => d } as any,
      { log: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const r = filesSvc.resolveByteRange(1000, 'bytes=100-199');
    expect(r).toEqual({ isPartial: true, start: 100, end: 199, total: 1000 });

    const rOpen = filesSvc.resolveByteRange(1000, 'bytes=800-');
    expect(rOpen).toEqual({ isPartial: true, start: 800, end: 999, total: 1000 });

    await expect(
      filesSvc.getStreamablePayload('f1', {
        uid: 'u1',
        inst: 'inst-1',
        exp: String(Date.now() + 60_000),
        sig: crypto.randomBytes(32).toString('hex'),
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('round-trips Firestore AES-256-GCM dataset encryption and decryption with AAD binding', () => {
    const fsSvc = new FirestoreDatasetService({
      get: (k: string, d?: any) => (k === 'FIRESTORE_ENCRYPTION_KEY' ? 'x'.repeat(40) : d),
    } as any);

    const aad = 'institutions/inst-1/courses/c-1';
    const envelope = (fsSvc as any).encryptRecord({ id: 'c-1', name: 'Calculus' }, aad);
    const decrypted = fsSvc.decryptRecord<{ id: string; name: string }>(envelope, aad);
    expect(decrypted).toEqual({ id: 'c-1', name: 'Calculus' });

    expect(() => fsSvc.decryptRecord(envelope, 'institutions/other/courses/c-1')).toThrow();
  });

  it('enforces strict email syntax + disposable rejection and full Nodemailer OTP registration/login', async () => {
    expect(() => validateAndNormalizeEmail('notanemail')).toThrow(BadRequestException);
    expect(() => validateAndNormalizeEmail('no-tld@localhost')).toThrow(BadRequestException);
    expect(() => validateAndNormalizeEmail('bad@mailinator.com')).toThrow(BadRequestException);
    expect(validateAndNormalizeEmail(' User.Name@Gmail.COM ')).toBe('user.name@gmail.com');

    const sentEmails: Array<{ to: string; subject: string; text: string }> = [];
    const users: any[] = [];
    const roles: any[] = [];
    const sessions: any[] = [];
    const mailerMock = {
      sendEmail: jest.fn(async (to: string, subject: string, text: string) => {
        sentEmails.push({ to, subject, text });
        return true;
      }),
    };
    const authSvc = new AuthService(
      {
        transaction: async (cb: any) =>
          cb({
            create: (_cls: any, data: any) => ({ id: 'u-1', ...data }),
            save: async (obj: any) => {
              if (obj.email) users.push(obj);
              if (obj.roleName) roles.push(obj);
              return obj;
            },
          }),
      } as any,
      { sign: jest.fn().mockReturnValue('jwt-token-123') } as any,
      { get: (_k: string, d?: any) => d } as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { findOne: jest.fn(async ({ where }: any) => users.find((u) => u.email === where.email) ?? null), update: jest.fn() } as any,
      { find: jest.fn(async () => roles) } as any,
      { create: jest.fn((x) => ({ id: 's-1', ...x })), save: jest.fn(async (x) => { sessions.push(x); return x; }) } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue({ id: 'inst-1', slug: 'smartclass-workspace', isActive: true }) } as any,
      mailerMock as any,
    );

    // Registration without OTP verification fails
    await expect(
      authSvc.register({
        email: 'realuser@gmail.com',
        password: 'StrongPassword!123',
        displayName: 'Real User',
      }),
    ).rejects.toThrow(BadRequestException);

    // Send OTP via Nodemailer
    const sendRes = await authSvc.sendEmailOtp({ email: 'RealUser@Gmail.com' });
    expect(sendRes.email).toBe('realuser@gmail.com');
    expect(sentEmails).toHaveLength(1);
    const otpMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
    expect(otpMatch).not.toBeNull();
    const otpCode = otpMatch![1];

    // Wrong OTP fails
    await expect(
      authSvc.verifyEmailOtp({ email: 'realuser@gmail.com', otp: '000000' }),
    ).rejects.toThrow(UnauthorizedException);

    // Correct OTP verifies and issues verificationToken -> registration succeeds
    const verifyRes = await authSvc.verifyEmailOtp({ email: 'realuser@gmail.com', otp: otpCode });
    expect(verifyRes.verified).toBe(true);

    const regRes: any = await authSvc.register({
      email: 'realuser@gmail.com',
      password: 'StrongPassword!123',
      displayName: 'Real User',
      emailVerificationToken: verifyRes.verificationToken,
    });
    expect(regRes.accessToken).toBe('jwt-token-123');

    // Fails clearly if SMTP is unconfigured
    const unconfiguredSvc = new AuthService(
      {} as any,
      {} as any,
      { get: (_k: string, d?: any) => d } as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { sendEmail: jest.fn().mockResolvedValue(false) } as any,
    );
    await expect(
      unconfiguredSvc.sendEmailOtp({ email: 'another@gmail.com' }),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
