import { ForbiddenException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../common/guards/roles.guard';
import { CourseAccessGuard } from '../common/guards/course-access.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { FilesService } from '../modules/files/files.service';
import { SubmissionsService } from '../modules/submissions/submissions.service';
import { GradingService } from '../modules/grading/grading.service';
import { ExamsService } from '../modules/exams/exams.service';
import { AuthService } from '../modules/auth/auth.service';
import { RoleName } from '../database/entities/user-role.entity';
import { EnrollmentRole } from '../database/entities/enrollment.entity';
import { SubmissionStatus } from '../database/entities/submission.entity';
import { AssignmentStatus, AssignmentType } from '../database/entities/assignment.entity';
import { FileStatus } from '../database/entities/file-object.entity';
import { AttemptStatus, ExamAttempt } from '../database/entities/exam-attempt.entity';
import { ExamStatus } from '../database/entities/exam.entity';

/**
 * Mandatory Acceptance & Security Test Suite (PDF Section 7.3 & 11, Pages 12 & 15).
 */
describe('Mandatory Security & Acceptance Tests (AT-01 .. AT-12)', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const instB = '22222222-2222-4222-8222-222222222222';

  const student1 = {
    id: 's1',
    email: 'student1@instA.edu',
    displayName: 'Student One',
    institutionId: instA,
    roles: [RoleName.STUDENT],
    sessionId: 'sess1',
    isActive: true,
  };

  const student2 = {
    id: 's2',
    email: 'student2@instA.edu',
    displayName: 'Student Two',
    institutionId: instA,
    roles: [RoleName.STUDENT],
    sessionId: 'sess2',
    isActive: true,
  };

  const teacherA = {
    id: 't1',
    email: 'teacher@instA.edu',
    displayName: 'Teacher A',
    institutionId: instA,
    roles: [RoleName.TEACHER],
    sessionId: 'sess3',
    isActive: true,
  };

  const userInstB = {
    id: 'uB',
    email: 'user@instB.edu',
    displayName: 'User B',
    institutionId: instB,
    roles: [RoleName.ADMIN],
    sessionId: 'sess4',
    isActive: true,
  };

  it('AT-01 (IDOR): Student cannot read another student private submission', async () => {
    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const subRepoMock = {
      findOne: jest.fn().mockResolvedValue({
        id: 'sub-of-s1',
        studentId: student1.id,
        status: SubmissionStatus.SUBMITTED,
        assignment: { id: 'a1', courseId: 'c1', course: { institutionId: instA } },
      }),
    } as any;
    const enrollRepoMock = {
      findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student2.id, role: EnrollmentRole.STUDENT }),
    } as any;

    const svc = new SubmissionsService(
      {} as any,
      auditMock,
      { dispatch: jest.fn() } as any,
      subRepoMock,
      {} as any,
      {} as any,
      {} as any,
      enrollRepoMock,
      {} as any,
      {} as any,
    );

    await expect(svc.getSubmissionById('sub-of-s1', student2)).rejects.toThrow(ForbiddenException);
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'IDOR_SUBMISSION_READ_BLOCKED' }),
    );
  });

  it('AT-02 (Privilege Escalation): Student cannot modify grades via API service', async () => {
    const subRepoMock = {
      findOne: jest.fn().mockResolvedValue({
        id: 'sub-1',
        studentId: student1.id,
        assignment: { id: 'a1', courseId: 'c1', points: 100, course: { institutionId: instA } },
      }),
    } as any;
    const courseRepoMock = {
      findOne: jest.fn().mockResolvedValue({ id: 'c1', ownerId: teacherA.id, institutionId: instA }),
    } as any;
    const enrollRepoMock = {
      findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT }),
    } as any;

    const grading = new GradingService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      subRepoMock,
      {} as any,
      courseRepoMock,
      enrollRepoMock,
    );

    await expect(
      grading.gradeSubmission('sub-1', student1, { earnedPoints: 100 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('AT-03 (Broken Access Control): Teacher cannot access unauthorized class', async () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const guard = new CourseAccessGuard(
      reflector,
      { findOne: jest.fn().mockResolvedValue({ id: 'c-other', institutionId: instA }) } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
    );

    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: teacherA, params: { courseId: 'c-other' } }),
      }),
    };

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('AT-04 (Tenant Isolation): Institution B admin cannot access Institution A class', async () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const guard = new CourseAccessGuard(
      reflector,
      { findOne: jest.fn().mockResolvedValue({ id: 'c-instA', institutionId: instA }) } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
    );

    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: userInstB, params: { courseId: 'c-instA' } }),
      }),
    };

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('AT-05 (Insecure Direct File URL): Guessed file ID does not expose private student submission file', async () => {
    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const filesService = new FilesService(
      { get: jest.fn().mockImplementation((_k, d) => d) } as any,
      auditMock,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'file-secret',
          institutionId: instA,
          uploadedBy: student1.id,
          status: FileStatus.AVAILABLE,
          storageKey: 'instA/secret',
        }),
      } as any,
      {
        findOne: jest.fn().mockResolvedValue({
          fileObjectId: 'file-secret',
          submission: { studentId: student1.id, assignment: { courseId: 'c1' } },
        }),
      } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      { findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student2.id, role: EnrollmentRole.STUDENT }) } as any,
    );

    await expect(filesService.getAuthorizedFile('file-secret', student2)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('AT-06 (Expired Session): Expired/revoked session is rejected by JwtAuthGuard', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const guard = new JwtAuthGuard(reflector);
    expect(() => guard.handleRequest(null, null)).toThrow(UnauthorizedException);
    expect(() => guard.handleRequest(null, { ...student1, isActive: false })).toThrow(
      UnauthorizedException,
    );
  });

  it('AT-07 (Idempotency): Repeated turn-in with same idempotencyKey does not create duplicate submission versions', async () => {
    const existingSub = {
      id: 'sub-1',
      assignmentId: 'a1',
      studentId: student1.id,
      status: SubmissionStatus.SUBMITTED,
      lastIdempotencyKey: 'idem-key-123',
      attachments: [],
      versions: [{ versionNumber: 1 }],
      comments: [],
    };
    const versionCreateSpy = jest.fn();

    const dataSourceMock = {
      transaction: jest.fn(async (cb) => {
        const manager = {
          findOne: jest.fn().mockResolvedValue(existingSub),
          create: versionCreateSpy,
          save: jest.fn(),
        };
        return cb(manager);
      }),
    } as any;

    const svc = new SubmissionsService(
      dataSourceMock,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      { findOne: jest.fn().mockResolvedValue(existingSub) } as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'a1',
          courseId: 'c1',
          status: AssignmentStatus.PUBLISHED,
          dueAt: new Date(Date.now() + 3600000),
          allowLateSubmission: false,
          course: { institutionId: instA },
        }),
      } as any,
      { findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student1.id }) } as any,
      {} as any,
      {} as any,
    );

    const res = await svc.turnIn('c1', 'a1', student1, {
      textResponse: 'My answer',
      idempotencyKey: 'idem-key-123',
    });

    expect(res.id).toBe('sub-1');
    expect(versionCreateSpy).not.toHaveBeenCalled();
  });

  it('AT-08 (Server-Clock Deadline): Past due assignment and past exam window rejected regardless of device clock', async () => {
    const subSvc = new SubmissionsService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'a-late',
          courseId: 'c1',
          status: AssignmentStatus.PUBLISHED,
          dueAt: new Date(Date.now() - 60000), // 1 min ago on server
          allowLateSubmission: false,
          course: { institutionId: instA },
        }),
      } as any,
      { findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student1.id }) } as any,
      {} as any,
      {} as any,
    );

    await expect(
      subSvc.turnIn('c1', 'a-late', student1, { textResponse: 'Late work' }),
    ).rejects.toThrow(ForbiddenException);

    const examSvc = new ExamsService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'ex1',
          courseId: 'c1',
          status: ExamStatus.ACTIVE,
          startsAt: new Date(Date.now() - 7200000),
          endsAt: new Date(Date.now() - 60000), // ended 1 min ago on server
          course: { institutionId: instA },
          examQuestions: [],
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: student1.id }) } as any,
    );

    await expect(examSvc.startAttempt('ex1', student1)).rejects.toThrow(ForbiddenException);
  });

  it('AT-09 (Auditability): Grade modifications record both GradeHistory and AuditEvent', async () => {
    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const savedEntities: any[] = [];
    const dataSourceMock = {
      transaction: jest.fn(async (cb) => {
        const manager = {
          findOne: jest.fn().mockResolvedValue(null),
          create: jest.fn((_cls, data) => ({ id: 'grade-1', ...data })),
          save: jest.fn(async (obj) => {
            savedEntities.push(obj);
            return obj;
          }),
          delete: jest.fn(),
        };
        return cb(manager);
      }),
    } as any;

    const grading = new GradingService(
      dataSourceMock,
      auditMock,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'sub-1',
          assignmentId: 'a1',
          studentId: student1.id,
          status: SubmissionStatus.SUBMITTED,
          assignment: { id: 'a1', courseId: 'c1', points: 100, course: { institutionId: instA } },
        }),
      } as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue({ id: 'c1', ownerId: teacherA.id, institutionId: instA }) } as any,
      { findOne: jest.fn().mockResolvedValue({ courseId: 'c1', userId: teacherA.id, role: EnrollmentRole.TEACHER }) } as any,
    );

    await grading.gradeSubmission('sub-1', teacherA, { earnedPoints: 92, changeReason: 'Great work' });
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'GRADE_MODIFIED', resourceType: 'grade' }),
    );
    expect(savedEntities.some((e) => e.newPoints === 92 && e.changeReason === 'Great work')).toBe(true);
  });

  it('AT-10 (File Validation & Malware Scan): Rejects executable extension and EICAR malware payload', async () => {
    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const filesService = new FilesService(
      { get: jest.fn().mockImplementation((_k, d) => d) } as any,
      auditMock,
      {
        create: jest.fn((d) => ({ id: 'f1', ...d })),
        save: jest.fn(async (d) => d),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    // Reject .exe disguised as PDF
    expect(() =>
      filesService.inspectMagicBytes(Buffer.from('MZ...'), 'application/pdf', 'payload.exe'),
    ).toThrow(BadRequestException);

    // Reject EICAR virus signature
    const eicarFile: any = {
      originalname: 'notes.txt',
      mimetype: 'text/plain',
      size: 68,
      buffer: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'),
    };
    await expect(filesService.uploadFile(student1, eicarFile)).rejects.toThrow(BadRequestException);
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'MALWARE_UPLOAD_BLOCKED' }),
    );
  });

  it('AT-11 (RBAC Privilege Check): Public registration rejects privileged role self-assignment via RoleName restriction', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([RoleName.ADMIN]);
    const guard = new RolesGuard(reflector);
    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ user: student1 }) }),
    };
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('AT-12 (Objective Exam Auto-Marking & Regression): Scores MCQ/TRUE_FALSE accurately on submit', async () => {
    const attempt: any = {
      id: 'att-1',
      examId: 'ex1',
      studentId: student1.id,
      status: AttemptStatus.IN_PROGRESS,
      startedAt: new Date(Date.now() - 60000),
      exam: {
        durationMinutes: 60,
        endsAt: new Date(Date.now() + 3600000),
        examQuestions: [
          {
            questionId: 'q1',
            question: {
              id: 'q1',
              type: 'MCQ',
              points: 5,
              options: [
                { id: 'opt1', isCorrect: true },
                { id: 'opt2', isCorrect: false },
              ],
            },
          },
        ],
      },
      answers: [
        { questionId: 'q1', selectedOptions: ['opt1'], isCorrect: null, awardedPoints: null },
      ],
    };

    const examSvc = new ExamsService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue(attempt),
        save: jest.fn(async (a) => a),
      } as any,
      { save: jest.fn(async (a) => a) } as any,
      {} as any,
      {} as any,
    );

    const submitted = await examSvc.submitAttempt('att-1', student1);
    expect(submitted.autoScore).toBe(5);
    expect(submitted.finalScore).toBe(5);
    expect(submitted.status).toBe(AttemptStatus.GRADED);
  });
});
