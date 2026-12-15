import { ForbiddenException } from '@nestjs/common';
import { ClassesService } from './classes.service';
import { StreamService } from '../stream/stream.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { SubmissionsService } from '../submissions/submissions.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { ClassStatus, StreamPermission } from '../../database/entities/course.entity';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import { AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { ExamStatus } from '../../database/entities/exam.entity';
import { PostStatus } from '../../database/entities/announcement.entity';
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

describe('Student Role: Dashboard, Messaging, Restrictions, Submissions, Analytics & Notifications', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const teacher1 = makeUser('teacher-1', instA, [RoleName.TEACHER], 'Prof. Rao');
  const student1 = makeUser('student-1', instA, [RoleName.STUDENT], 'Asha');
  const classmate2 = makeUser('student-2', instA, [RoleName.STUDENT], 'Vikram');
  const outsider3 = makeUser('student-3', instA, [RoleName.STUDENT], 'Outsider');

  it('computes enriched Student Dashboard and hides live meetingLink when liveClassParticipation is false', async () => {
    const course = {
      id: 'c1',
      institutionId: instA,
      ownerId: teacher1.id,
      owner: { displayName: teacher1.displayName },
      name: 'Physics 101',
      subject: 'Physics',
      status: ClassStatus.ACTIVE,
      meetingLink: 'https://meet.example.com/phys',
      settings: {
        classroomPermissions: {
          liveClassParticipation: false,
          immediateMarksVisibility: false,
        },
      },
    };

    const makeQb = (rows: any[]) => {
      const qb: any = {
        select: () => qb,
        addSelect: () => qb,
        innerJoinAndSelect: () => qb,
        leftJoinAndSelect: () => qb,
        where: () => qb,
        andWhere: () => qb,
        groupBy: () => qb,
        orderBy: () => qb,
        take: () => qb,
        getRawMany: async () => [{ courseId: 'c1', cnt: '2' }],
        getMany: async () => rows,
      };
      return qb;
    };

    const service = new ClassesService(
      {} as any,
      { log: jest.fn() } as any,
      {
        findOne: jest.fn(async ({ where }: any) => (where.id === 'c1' ? course : null)),
      } as any,
      {
        find: jest.fn(async () => [{ id: 'e1', courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT, course }]),
        findOne: jest.fn(async () => ({ id: 'e1', courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT })),
        createQueryBuilder: () => makeQb([]),
      } as any,
      {
        createQueryBuilder: () =>
          makeQb([{ id: 'a1', courseId: 'c1', title: 'Optics Lab', dueAt: new Date('2026-12-20T12:00:00Z') }]),
      } as any,
      {
        find: jest.fn(async () => [
          {
            id: 'sub1',
            assignmentId: 'a1',
            studentId: student1.id,
            status: SubmissionStatus.IN_PROGRESS,
            assignment: { id: 'a1', courseId: 'c1', title: 'Optics Lab', points: 100, dueAt: new Date('2026-12-20T12:00:00Z') },
            updatedAt: new Date(),
          },
          {
            id: 'sub2',
            assignmentId: 'a2',
            studentId: student1.id,
            status: SubmissionStatus.RETURNED,
            assignment: { id: 'a2', courseId: 'c1', title: 'Kinematics Quiz', points: 50 },
            grade: { earnedPoints: 45 },
            returnedAt: new Date(),
            updatedAt: new Date(),
          },
          {
            // Unpublished (GRADED but not RETURNED, immediateMarksVisibility=false) -> must stay hidden
            id: 'sub3',
            assignmentId: 'a3',
            studentId: student1.id,
            status: SubmissionStatus.GRADED,
            assignment: { id: 'a3', courseId: 'c1', title: 'Hidden Exam', points: 100 },
            grade: { earnedPoints: 20 },
            updatedAt: new Date(),
          },
        ]),
      } as any,
      { createQueryBuilder: () => makeQb([{ id: 'ann1', courseId: 'c1', content: 'Welcome!' }]) } as any,
      { createQueryBuilder: () => makeQb([]) } as any,
      {
        count: jest.fn(async () => 2),
        find: jest.fn(async () => [{ id: 'n1', title: 'New Lab Posted', body: 'Due Dec 20', category: 'NEW_ASSIGNMENT', isRead: false, createdAt: '2026-12-12' }]),
      } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        createQueryBuilder: () =>
          makeQb([
            { id: 'ar1', status: AttendanceStatus.PRESENT },
            { id: 'ar2', status: AttendanceStatus.ABSENT },
          ]),
      } as any,
      {
        find: jest.fn(async () => [
          { id: 'slot1', courseId: 'c1', course, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'Lab 2', subject: 'Physics' },
        ]),
      } as any,
    );

    const dash = await service.getStudentDashboard(student1);
    expect(dash.subjects).toEqual(['Physics']);
    expect(dash.upcomingClasses).toHaveLength(1);
    expect(dash.pendingSubmissions).toHaveLength(1);
    expect(dash.recentGrades).toHaveLength(1);
    expect(dash.recentGrades[0].earnedPoints).toBe(45);
    expect(dash.attendanceOverview.attendanceRatePercent).toBe(50);
    expect(dash.academicProgress.averageScorePercent).toBe(90);
    expect(dash.recentNotifications).toHaveLength(1);

    const detail = await service.getClassDetail('c1', student1);
    expect(detail.meetingLink).toBeNull();
    expect(detail.classCode).toBeUndefined();
  });

  it('enforces scoped student direct messaging against school policies, classroom flags, and RBAC', async () => {
    let classroomStudentToStudent = true;
    let studentMessagingPolicy = true;
    const course = {
      id: 'c1',
      institutionId: instA,
      ownerId: teacher1.id,
      name: 'Math 101',
      get settings() {
        return { classroomPermissions: { studentToTeacherMessaging: true, studentToStudentMessaging: classroomStudentToStudent } };
      },
    };

    const rbacMock = {
      assertUserHasPermissions: jest.fn(async () => undefined),
    };
    const notifSave = jest.fn(async (d: any) => ({ id: 'notif-1', ...d }));

    const service = new ClassesService(
      {} as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { findOne: jest.fn(async () => course) } as any,
      {
        findOne: jest.fn(async ({ where }: any) => {
          if (where.userId === student1.id) return { courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT, isMuted: false };
          if (where.userId === teacher1.id) return { courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER };
          if (where.userId === classmate2.id) return { courseId: 'c1', userId: classmate2.id, role: EnrollmentRole.STUDENT };
          return null;
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { save: notifSave, create: (d: any) => d } as any,
      undefined,
      {
        findOne: jest.fn(async () => ({
          id: instA,
          settings: { communicationPolicies: { privateMessagingEnabled: true, studentMessagingEnabled: studentMessagingPolicy } },
        })),
      } as any,
      { findOne: jest.fn(async ({ where }: any) => ({ id: where.id, institutionId: instA, displayName: where.id })) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      rbacMock as any,
    );

    // Allowed: student -> course teacher & student -> enrolled classmate
    const rTeacher = await service.sendStudentDirectMessage(student1, {
      recipientId: teacher1.id,
      courseId: 'c1',
      subject: 'Doubt',
      message: 'Need clarification on Problem 2',
    });
    expect(rTeacher.sent).toBe(true);

    const rPeer = await service.sendStudentDirectMessage(student1, {
      recipientId: classmate2.id,
      courseId: 'c1',
      subject: 'Notes',
      message: 'Ready for group study?',
    });
    expect(rPeer.sent).toBe(true);

    // Denied: messaging non-member outsider
    await expect(
      service.sendStudentDirectMessage(student1, {
        recipientId: outsider3.id,
        courseId: 'c1',
        subject: 'Hi',
        message: 'Not in class',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Denied: teacher turns off studentToStudentMessaging
    classroomStudentToStudent = false;
    await expect(
      service.sendStudentDirectMessage(student1, {
        recipientId: classmate2.id,
        courseId: 'c1',
        subject: 'Hi',
        message: 'Blocked',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Denied: School Admin disables studentMessagingEnabled even if re-enabled in classroom
    classroomStudentToStudent = true;
    studentMessagingPolicy = false;
    await expect(
      service.sendStudentDirectMessage(student1, {
        recipientId: classmate2.id,
        courseId: 'c1',
        subject: 'Hi',
        message: 'School block',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces stream message restrictions, blocks editing others posts, and supports message reporting', async () => {
    const course = {
      id: 'c1',
      institutionId: instA,
      ownerId: teacher1.id,
      name: 'History',
      streamPermission: StreamPermission.STUDENTS_CAN_POST,
      settings: { classroomPermissions: { studentComments: false, fileSharing: false } },
    };

    const dispatchMock = jest.fn().mockResolvedValue({});
    const auditLogMock = jest.fn().mockResolvedValue({});

    const streamSvc = new StreamService(
      { transaction: jest.fn() } as any,
      { dispatch: dispatchMock } as any,
      { log: auditLogMock } as any,
      { emitCourseEvent: jest.fn() } as any,
      {
        findOne: jest.fn(async ({ where }: any) => {
          if (where.id === 'ann-peer') {
            return { id: 'ann-peer', courseId: 'c1', authorId: classmate2.id, status: PostStatus.PUBLISHED };
          }
          if (where.id === 'ann-own') {
            return { id: 'ann-own', courseId: 'c1', authorId: student1.id, status: PostStatus.PUBLISHED };
          }
          return null;
        }),
        save: jest.fn(async (a: any) => a),
      } as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => course) } as any,
      {
        findOne: jest.fn(async () => ({ courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT, isMuted: false })),
        find: jest.fn(async () => [{ userId: teacher1.id, role: EnrollmentRole.TEACHER }]),
      } as any,
      {} as any,
      undefined,
      { findOne: jest.fn(async () => ({ id: instA, settings: {} })) } as any,
    );

    // Student cannot post attachment when fileSharing is false
    await expect(
      streamSvc.createAnnouncement('c1', student1, {
        content: 'Sharing file',
        attachments: [{ attachmentType: 'LINK' as any, url: 'https://example.com' }],
      }),
    ).rejects.toThrow(ForbiddenException);

    // Student cannot comment when studentComments is false
    await expect(
      streamSvc.addComment('c1', 'ann-peer', student1, { content: 'Comment' }),
    ).rejects.toThrow(ForbiddenException);

    // Student cannot edit or delete classmate post
    await expect(
      streamSvc.updateAnnouncement('c1', 'ann-peer', student1, { content: 'Hacked' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      streamSvc.deleteAnnouncement('c1', 'ann-peer', student1),
    ).rejects.toThrow(ForbiddenException);

    // Student cannot pin own post when editing
    await expect(
      streamSvc.updateAnnouncement('c1', 'ann-own', student1, { content: 'Updated', isPinned: true }),
    ).rejects.toThrow(ForbiddenException);

    // Student can report inappropriate peer message -> audits + alerts teacher
    const reported = await streamSvc.reportAnnouncement('c1', 'ann-peer', student1, { reason: 'Spam link' });
    expect(reported.reported).toBe(true);
    expect(auditLogMock).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'MESSAGE_REPORTED' }));
    expect(dispatchMock).toHaveBeenCalledWith(expect.objectContaining({ userId: teacher1.id }));
  });

  it('enforces student marks privacy, studentEditing, resubmit RBAC, recordedLectureAccess & personal analytics isolation', async () => {
    const course = {
      id: 'c1',
      institutionId: instA,
      ownerId: teacher1.id,
      name: 'CS 201',
      settings: {
        classroomPermissions: {
          immediateMarksVisibility: false,
          studentEditing: false,
          recordedLectureAccess: false,
        },
      },
    };
    const assignment = {
      id: 'a1',
      courseId: 'c1',
      status: AssignmentStatus.PUBLISHED,
      type: AssignmentType.ASSIGNMENT,
      dueAt: new Date(Date.now() + 3600_000),
      updatedAt: new Date(Date.now() - 5000),
      allowUnsubmit: true,
      allowResubmission: true,
      course,
    };

    const rbacMock = {
      assertUserHasPermissions: jest.fn(async () => {
        throw new ForbiddenException('Missing assignments.resubmit');
      }),
    };

    const subSvc = new SubmissionsService(
      {
        getRepository: () => ({ findOne: jest.fn(async () => null) }),
        transaction: jest.fn(async (cb) =>
          cb({
            findOne: jest.fn(async () => ({
              id: 'sub-ret',
              assignmentId: 'a1',
              studentId: student1.id,
              status: SubmissionStatus.RETURNED,
              version: 1,
            })),
            count: jest.fn(async () => 1),
          }),
        ),
      } as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {
        findOne: jest.fn(async () => ({
          id: 'sub-grad',
          assignmentId: 'a1',
          studentId: student1.id,
          status: SubmissionStatus.GRADED,
          grade: { id: 'g1', earnedPoints: 88 },
          attachments: [],
          versions: [],
          comments: [],
        })),
      } as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => assignment) } as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT })) } as any,
      {} as any,
      {} as any,
      undefined,
      rbacMock as any,
    );

    // GRADED but not RETURNED & immediateMarksVisibility=false -> marks hidden from student
    const mySub = await subSvc.getMySubmission('c1', 'a1', student1);
    expect(mySub.grade).toBeNull();

    // Unsubmit blocked when studentEditing is false
    await expect(subSvc.unsubmit('c1', 'a1', student1)).rejects.toThrow(ForbiddenException);

    // Resubmitting returned assignment blocked when RBAC assignments.resubmit is revoked
    await expect(subSvc.turnIn('c1', 'a1', student1, { textResponse: 'Retry' })).rejects.toThrow(ForbiddenException);

    // Recorded lecture videos stripped for student when recordedLectureAccess is false
    const assignSvc = new AssignmentsService(
      {} as any,
      { dispatch: jest.fn() } as any,
      { log: jest.fn() } as any,
      {
        findOne: jest.fn(async () => ({
          id: 'mat-1',
          courseId: 'c1',
          type: AssignmentType.MATERIAL,
          status: AssignmentStatus.PUBLISHED,
          assignToAll: true,
          attachments: [
            { id: 'att-pdf', displayName: 'Slides.pdf', url: null, fileObject: { mimeType: 'application/pdf' } },
            { id: 'att-vid', displayName: 'Lecture 1.mp4', url: null, fileObject: { mimeType: 'video/mp4' } },
          ],
        })),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => course) } as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT })) } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const mat = await assignSvc.getAssignment('c1', 'mat-1', student1);
    expect(mat.attachments).toHaveLength(1);
    expect(mat.attachments[0].displayName).toBe('Slides.pdf');

    // Personal Analytics: hides unreleased exam scores & blocks unrelated students
    const analyticsSvc = new AnalyticsService(
      {
        find: jest.fn(async () => [
          {
            id: 's1',
            assignmentId: 'a1',
            studentId: student1.id,
            status: SubmissionStatus.RETURNED,
            assignment: { id: 'a1', courseId: 'c1', title: 'HW 1', points: 50 },
            grade: { id: 'g1', earnedPoints: 40 },
            returnedAt: new Date(),
            updatedAt: new Date(),
          },
        ]),
      } as any,
      {} as any,
      { find: jest.fn(async () => [{ status: AttendanceStatus.PRESENT, session: { courseId: 'c1' } }]) } as any,
      {
        find: jest.fn(async () => [
          { examId: 'ex1', status: AttemptStatus.GRADED, finalScore: 77, exam: { courseId: 'c1', title: 'Hidden Exam', status: ExamStatus.ACTIVE } },
          { examId: 'ex2', status: AttemptStatus.RETURNED, finalScore: 92, exam: { courseId: 'c1', title: 'Published Exam', status: ExamStatus.RESULTS_RELEASED } },
        ]),
      } as any,
      { find: jest.fn(async () => [{ id: 'c1', name: 'CS 201', subject: 'Computer Science', settings: {} }]) } as any,
      { find: jest.fn(async () => []), findOne: jest.fn(async () => null) } as any,
      { findOne: jest.fn(async ({ where }: any) => ({ id: where.id, institutionId: instA })) } as any,
      {} as any,
      {} as any,
      { find: jest.fn(async () => []) } as any,
      {
        find: jest.fn(async () => [
          { gradeId: 'g1', changeReason: 'Strong methodology!', changedAt: new Date(), grader: { displayName: 'Prof. Rao' } },
        ]),
      } as any,
    );

    const mine = await analyticsSvc.getStudentAnalytics(student1.id, student1);
    expect(mine.subjectPerformance).toHaveLength(1);
    expect(mine.subjectPerformance[0].averagePercent).toBe(80);
    expect(mine.examPerformance.find((e) => e.examId === 'ex1')?.score).toBeNull();
    expect(mine.examPerformance.find((e) => e.examId === 'ex2')?.score).toBe(92);
    expect(mine.teacherFeedback[0].message).toBe('Strong methodology!');

    await expect(analyticsSvc.getStudentAnalytics(student1.id, outsider3)).rejects.toThrow(ForbiddenException);
  });
});
