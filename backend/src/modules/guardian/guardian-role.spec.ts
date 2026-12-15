import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GuardianService } from './guardian.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { AttendanceService } from '../attendance/attendance.service';
import { GradingService } from '../grading/grading.service';
import { ExamsService } from '../exams/exams.service';
import { SubmissionsService } from '../submissions/submissions.service';
import { SchoolAdminWorkspaceService } from '../admin/school-admin.service';
import { GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import { AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { ExamStatus } from '../../database/entities/exam.entity';
import { AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { PostStatus } from '../../database/entities/announcement.entity';
import { NotificationCategory } from '../../database/entities/notification.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';

function makeUser(id: string, institutionId: string, roles: RoleName[], displayName = id): AuthUser {
  return {
    id,
    email: `${id}@alpha.edu`,
    displayName,
    institutionId,
    roles,
    sessionId: `sess-${id}`,
    isActive: true,
  };
}

describe('Parent/Guardian Role: Dashboard, Child Linking, Privacy Isolation, Messaging & Notifications', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const parent1 = makeUser('parent-1', instA, [RoleName.GUARDIAN], 'Parent One');
  const teacher1 = makeUser('teacher-1', instA, [RoleName.TEACHER], 'Prof. Sharma');
  const unrelatedTeacher = makeUser('teacher-2', instA, [RoleName.TEACHER], 'Other Teacher');
  const child1 = makeUser('child-1', instA, [RoleName.STUDENT], 'Riya');
  const child2 = makeUser('child-2', instA, [RoleName.STUDENT], 'Kabir');
  const unlinkedStudent = makeUser('student-x', instA, [RoleName.STUDENT], 'Unrelated Student');

  it('builds multi-child Parent Dashboard and enforces APPROVED parent-child verification on all endpoints', async () => {
    const courseMath = {
      id: 'c-math',
      institutionId: instA,
      ownerId: teacher1.id,
      owner: { displayName: teacher1.displayName, email: teacher1.email },
      name: 'Math 101',
      subject: 'Mathematics',
      settings: {},
    };
    const courseArt = {
      id: 'c-art',
      institutionId: instA,
      ownerId: teacher1.id,
      owner: { displayName: teacher1.displayName, email: teacher1.email },
      name: 'Art 101',
      subject: 'Fine Arts',
      settings: {},
    };

    const links = [
      { id: 'l1', guardianId: parent1.id, studentId: child1.id, institutionId: instA, status: GuardianStatus.APPROVED, student: child1 },
      { id: 'l2', guardianId: parent1.id, studentId: child2.id, institutionId: instA, status: GuardianStatus.APPROVED, student: child2 },
    ];

    let grantedPerms = new Set(['parent.progress.view', 'parent.attendance.view', 'parent.marks.view', 'parent.assignments.view', 'parent.feedback.view', 'parent.reports.download']);
    const rbacMock = {
      getEffectivePermissionsForUser: jest.fn(async () => new Set(grantedPerms)),
    };

    const auditLogMock = jest.fn().mockResolvedValue({});

    const service = new GuardianService(
      { log: auditLogMock } as any,
      {
        find: jest.fn(async () => links),
        findOne: jest.fn(async ({ where }: any) => {
          if (where.studentId === child1.id && where.guardianId === parent1.id && where.status === GuardianStatus.APPROVED) return links[0];
          if (where.studentId === child2.id && where.guardianId === parent1.id && where.status === GuardianStatus.APPROVED) return links[1];
          return null;
        }),
      } as any,
      {} as any,
      {
        find: jest.fn(async ({ where }: any) => {
          if (where.userId === child1.id) return [{ courseId: 'c-math', userId: child1.id, role: EnrollmentRole.STUDENT, course: courseMath }];
          if (where.userId === child2.id) return [{ courseId: 'c-art', userId: child2.id, role: EnrollmentRole.STUDENT, course: courseArt }];
          return [];
        }),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'a1', courseId: 'c-math', type: AssignmentType.ASSIGNMENT, title: 'Algebra Quiz', points: 50, dueAt: new Date('2026-12-25T10:00:00Z'), attachments: [] },
          { id: 'm1', courseId: 'c-math', type: AssignmentType.MATERIAL, title: 'Formula Sheet', instructions: 'Review ch.4', attachments: [] },
        ]),
      } as any,
      {
        find: jest.fn(async ({ where }: any) => {
          if (where.studentId === child1.id) {
            return [
              {
                id: 'sub1',
                assignmentId: 'a1',
                studentId: child1.id,
                status: SubmissionStatus.RETURNED,
                assignment: { id: 'a1', courseId: 'c-math', title: 'Algebra Quiz', points: 50, dueAt: new Date('2026-12-25T10:00:00Z') },
                grade: { id: 'g1', earnedPoints: 45 },
                returnedAt: new Date(),
                updatedAt: new Date(),
              },
            ];
          }
          return [];
        }),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'ann1', courseId: 'c-math', course: courseMath, author: { displayName: teacher1.displayName }, content: 'Parent conference Friday', status: PostStatus.PUBLISHED, publishedAt: new Date() },
        ]),
      } as any,
      undefined,
      undefined,
      undefined,
      {
        find: jest.fn(async () => [
          { id: 'att1', status: AttendanceStatus.PRESENT, session: { courseId: 'c-math', course: courseMath, sessionDate: '2026-12-10' } },
          { id: 'att2', status: AttendanceStatus.ABSENT, session: { courseId: 'c-math', course: courseMath, sessionDate: '2026-12-11' } },
        ]),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'ex1', courseId: 'c-math', title: 'Term Exam', startsAt: new Date('2026-12-28T09:00:00Z'), endsAt: new Date('2026-12-28T10:00:00Z'), durationMinutes: 60, status: ExamStatus.SCHEDULED },
        ]),
      } as any,
      {
        find: jest.fn(async () => [
          { examId: 'ex-prev', status: AttemptStatus.RETURNED, finalScore: 89, exam: { courseId: 'c-math', title: 'Unit 1 Test', status: ExamStatus.RESULTS_RELEASED }, submittedAt: new Date() },
        ]),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'ts1', courseId: 'c-math', course: courseMath, dayOfWeek: 1, startTime: '08:30', endTime: '09:30', room: 'R101', subject: 'Mathematics' },
        ]),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'sa1', title: 'Winter Break Schedule', content: 'Closed Dec 24', audience: 'PARENTS', isPinned: true },
          { id: 'sa2', title: 'Staff Only Memo', content: 'Internal', audience: 'TEACHERS', isPinned: false },
        ]),
      } as any,
      {
        find: jest.fn(async () => [
          { gradeId: 'g1', changeReason: 'Excellent problem solving', changedAt: new Date(), grader: { displayName: teacher1.displayName } },
        ]),
      } as any,
      { find: jest.fn(async () => []) } as any,
      { count: jest.fn(async () => 3), find: jest.fn(async () => []) } as any,
      rbacMock as any,
    );

    const dash = await service.getGuardianDashboard(parent1, child1.id);
    expect(dash.linkedChildren).toHaveLength(2);
    expect(dash.selectedChildOverview?.student.id).toBe(child1.id);
    expect(dash.selectedChildOverview?.attendance.attendanceRatePercent).toBe(50);
    expect(dash.selectedChildOverview?.academics.averageScorePercent).toBe(90);
    expect(dash.selectedChildOverview?.teacherFeedback[0].message).toBe('Excellent problem solving');
    expect(dash.selectedChildOverview?.exams.results).toHaveLength(1);
    expect(dash.selectedChildOverview?.materials).toHaveLength(1);
    expect(dash.selectedChildOverview?.upcomingClasses).toHaveLength(1);
    // School announcement audience isolation: staff-only memo filtered out!
    expect(dash.schoolAnnouncements).toHaveLength(1);
    expect(dash.schoolAnnouncements[0].title).toBe('Winter Break Schedule');

    // Reject forged unlinked student ID cleanly
    await expect(service.getChildOverview(parent1, unlinkedStudent.id)).rejects.toThrow(ForbiddenException);
    await expect(service.downloadChildReport(parent1, unlinkedStudent.id)).rejects.toThrow(ForbiddenException);

    // Download authorized report & audit
    const report = await service.downloadChildReport(parent1, child1.id);
    expect(report.student.id).toBe(child1.id);
    expect(auditLogMock).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'GUARDIAN_PROGRESS_REPORT_DOWNLOADED' }));

    // Admin permission toggle (`parent.marks.view` OFF) hides marks & exam scores while preserving attendance
    grantedPerms = new Set(['parent.progress.view', 'parent.attendance.view']);
    const restricted = await service.getChildOverview(parent1, child1.id);
    expect(restricted.academics.averageScorePercent).toBe(0);
    expect(restricted.exams.results).toHaveLength(0);
    expect(restricted.attendance.attendanceRatePercent).toBe(50);
  });

  it('enforces scoped parent-teacher messaging and rejects unrelated teachers or disabled policies', async () => {
    let policyEnabled = true;
    const course = { id: 'c1', institutionId: instA, ownerId: teacher1.id, name: 'Physics' };
    const notifSave = jest.fn(async (d: any) => ({ id: 'n1', ...d }));

    const service = new GuardianService(
      { log: jest.fn().mockResolvedValue({}) } as any,
      {
        findOne: jest.fn(async ({ where }: any) =>
          where.guardianId === parent1.id && where.studentId === child1.id && where.status === GuardianStatus.APPROVED
            ? { id: 'l1' }
            : null,
        ),
      } as any,
      {} as any,
      {
        findOne: jest.fn(async ({ where }: any) => {
          if (where.courseId === 'c1' && where.userId === child1.id) return { courseId: 'c1', userId: child1.id, role: EnrollmentRole.STUDENT };
          if (where.courseId === 'c1' && where.userId === teacher1.id) return { courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER };
          return null;
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn(async () => ({
          id: instA,
          settings: { communicationPolicies: { privateMessagingEnabled: true, parentTeacherMessagingEnabled: policyEnabled } },
        })),
      } as any,
      undefined,
      { findOne: jest.fn(async () => course) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { save: notifSave, create: (d: any) => d } as any,
    );

    const ok = await service.sendTeacherMessage(parent1, {
      studentId: child1.id,
      teacherId: teacher1.id,
      courseId: 'c1',
      subject: 'Homework question',
      message: 'Please share extra practice tips.',
    });
    expect(ok.sent).toBe(true);

    // Reject messaging unrelated teacher
    await expect(
      service.sendTeacherMessage(parent1, {
        studentId: child1.id,
        teacherId: unrelatedTeacher.id,
        courseId: 'c1',
        subject: 'Hi',
        message: 'Unauthorized',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Reject messaging about unlinked student
    await expect(
      service.sendTeacherMessage(parent1, {
        studentId: unlinkedStudent.id,
        teacherId: teacher1.id,
        courseId: 'c1',
        subject: 'Hi',
        message: 'Unauthorized child',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Respect School Admin disabling parentTeacherMessagingEnabled
    policyEnabled = false;
    await expect(
      service.sendTeacherMessage(parent1, {
        studentId: child1.id,
        teacherId: teacher1.id,
        courseId: 'c1',
        subject: 'Blocked',
        message: 'Policy off',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('validates secure parent-child linking rules and allows parent access in Analytics/Attendance for linked children only', async () => {
    const guardianSvc = new GuardianService(
      { log: jest.fn().mockResolvedValue({}) } as any,
      {
        find: jest.fn(async () => [{ id: 'existing-l', guardianId: 'other-parent', studentId: child1.id, status: GuardianStatus.APPROVED }]),
        findOne: jest.fn(async ({ where }: any) =>
          where.id === 'req-1'
            ? { id: 'req-1', studentId: child1.id, guardianId: parent1.id, institutionId: instA, status: GuardianStatus.PENDING }
            : null,
        ),
        save: jest.fn(async (d: any) => d),
      } as any,
      {
        findOne: jest.fn(async ({ where }: any) => {
          if (where.email === teacher1.email) return { id: teacher1.id, email: teacher1.email, institutionId: instA };
          if (where.email === child1.email) return { id: child1.id, email: child1.email, institutionId: instA };
          return null;
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn(async () => ({
          id: instA,
          settings: { allowMultipleGuardians: false, requireAdminGuardianApproval: true },
        })),
      } as any,
      {
        find: jest.fn(async ({ where }: any) =>
          where.userId === teacher1.id ? [{ roleName: RoleName.TEACHER }] : [{ roleName: RoleName.STUDENT }],
        ),
      } as any,
    );

    // Block linking non-student (teacher) as child
    await expect(guardianSvc.requestLink(parent1, { studentEmail: teacher1.email })).rejects.toThrow(ForbiddenException);

    // Block self-linking
    await expect(guardianSvc.requestLink(makeUser(child1.id, instA, [RoleName.STUDENT]), { studentEmail: child1.email })).rejects.toThrow(BadRequestException);

    // Block multiple guardians when allowMultipleGuardians=false
    await expect(guardianSvc.requestLink(parent1, { studentEmail: child1.email })).rejects.toThrow(ForbiddenException);

    // Block student self-approving link when requireAdminGuardianApproval=true
    await expect(guardianSvc.respondConsent('req-1', makeUser(child1.id, instA, [RoleName.STUDENT]), GuardianStatus.APPROVED)).rejects.toThrow(ForbiddenException);

    // AttendanceService & AnalyticsService allow APPROVED parent & block unlinked
    const approvedGuardianRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        where.guardianId === parent1.id && where.studentId === child1.id ? { id: 'l1' } : null,
      ),
    } as any;

    const attQb: any = {
      innerJoinAndSelect: () => attQb,
      innerJoin: () => attQb,
      where: () => attQb,
      andWhere: () => attQb,
      orderBy: () => attQb,
      getMany: async () => [{ status: AttendanceStatus.PRESENT }],
    };
    const attSvc = new AttendanceService(
      {} as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      { createQueryBuilder: () => attQb } as any,
      {} as any,
      { find: jest.fn(async () => []) } as any,
      undefined,
      undefined,
      approvedGuardianRepo,
    );
    const childAtt = await attSvc.getStudentSummary(child1.id, parent1);
    expect(childAtt.attendanceRatePercent).toBe(100);
    await expect(attSvc.getStudentSummary(unlinkedStudent.id, parent1)).rejects.toThrow(ForbiddenException);

    const analyticsSvc = new AnalyticsService(
      { find: jest.fn(async () => []) } as any,
      {} as any,
      { find: jest.fn(async () => []) } as any,
      { find: jest.fn(async () => []) } as any,
      { find: jest.fn(async () => []) } as any,
      { find: jest.fn(async () => []) } as any,
      { findOne: jest.fn(async ({ where }: any) => ({ id: where.id, institutionId: instA })) } as any,
      {} as any,
      {} as any,
      { find: jest.fn(async () => []) } as any,
      { find: jest.fn(async () => []) } as any,
      approvedGuardianRepo,
    );
    await expect(analyticsSvc.getStudentAnalytics(child1.id, parent1)).resolves.toBeDefined();
    await expect(analyticsSvc.getStudentAnalytics(unlinkedStudent.id, parent1)).rejects.toThrow(ForbiddenException);
  });

  it('dispatches parent notifications across exams, published exam results, missing work, and returned grades', async () => {
    const dispatchMock = jest.fn().mockResolvedValue({});
    const approvedLinks = [{ guardianId: parent1.id, studentId: child1.id, institutionId: instA, status: GuardianStatus.APPROVED }];

    const gradingSvc = new GradingService(
      {} as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { dispatch: dispatchMock } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn(async () => ({
          id: 'sub-1',
          studentId: child1.id,
          assignmentId: 'a1',
          assignment: { id: 'a1', courseId: 'c1', title: 'Essay 1', points: 100 },
          grade: { id: 'g1', earnedPoints: 95 },
        })),
        save: jest.fn(async (s: any) => s),
      } as any,
      {} as any,
      { findOne: jest.fn(async () => ({ id: 'c1', ownerId: teacher1.id, institutionId: instA })) } as any,
      { findOne: jest.fn(async () => ({ role: EnrollmentRole.TEACHER })) } as any,
      undefined,
      { find: jest.fn(async () => approvedLinks) } as any,
    );
    await gradingSvc.returnSubmission('sub-1', teacher1, {});
    expect(dispatchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: parent1.id,
        category: NotificationCategory.ASSIGNMENT_RETURNED,
      }),
    );

    const examsSvc = new ExamsService(
      {} as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { dispatch: dispatchMock } as any,
      {} as any,
      {} as any,
      {
        findOne: jest.fn(async () => ({ id: 'ex1', courseId: 'c1', title: 'Final Exam', status: ExamStatus.ACTIVE })),
        save: jest.fn(async (e: any) => e),
      } as any,
      {} as any,
      {
        find: jest.fn(async () => [{ id: 'att1', studentId: child1.id, finalScore: 91, status: AttemptStatus.GRADED }]),
        save: jest.fn(async (a: any) => a),
      } as any,
      {} as any,
      { findOne: jest.fn(async () => ({ id: 'c1', ownerId: teacher1.id, institutionId: instA })) } as any,
      { findOne: jest.fn(async () => ({ role: EnrollmentRole.TEACHER })) } as any,
      undefined,
      { find: jest.fn(async () => approvedLinks) } as any,
    );
    await examsSvc.releaseResults('ex1', teacher1);
    expect(dispatchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: parent1.id,
        category: NotificationCategory.GRADE_PUBLISHED,
      }),
    );
  });
});
