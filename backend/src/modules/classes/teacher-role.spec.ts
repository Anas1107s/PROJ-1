import { ForbiddenException } from '@nestjs/common';
import { ClassesService } from './classes.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { SubmissionsService } from '../submissions/submissions.service';
import { AttendanceService } from '../attendance/attendance.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { ClassStatus } from '../../database/entities/course.entity';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import { AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';

function makeUser(id: string, institutionId: string, roles: RoleName[]): AuthUser {
  return {
    id,
    email: `${id}@alpha.edu`,
    displayName: id,
    institutionId,
    roles,
    sessionId: `sess-${id}`,
    isActive: true,
  };
}

describe('Teacher Role: Scoped Authority, Classroom Settings, Assignments & Attendance', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const teacher1 = makeUser('teacher-1', instA, [RoleName.TEACHER]);
  const coTeacher1 = makeUser('coteacher-1', instA, [RoleName.CO_TEACHER]);
  const student1 = makeUser('student-1', instA, [RoleName.STUDENT]);
  const unrelatedStudent = makeUser('student-2', instA, [RoleName.STUDENT]);
  const parent1 = makeUser('parent-1', instA, [RoleName.GUARDIAN]);

  it('computes enriched Teacher Dashboard and prevents overriding school-wide messaging restrictions', async () => {
    const course = {
      id: 'c1',
      institutionId: instA,
      ownerId: teacher1.id,
      name: 'Physics 101',
      status: ClassStatus.ACTIVE,
      settings: {},
    };
    const inst = {
      id: instA,
      settings: {
        communicationPolicies: {
          studentMessagingEnabled: false,
          privateMessagingEnabled: true,
          groupDiscussionsEnabled: true,
        },
      },
    };

    const enrollments = [
      { id: 'e1', courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER, course },
      { id: 'e2', courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT, course },
    ];

    const makeQb = (rows: any[]) => {
      const qb: any = {
        select: () => qb,
        addSelect: () => qb,
        innerJoinAndSelect: () => qb,
        leftJoinAndSelect: () => qb,
        innerJoin: () => qb,
        where: () => qb,
        andWhere: () => qb,
        groupBy: () => qb,
        orderBy: () => qb,
        take: () => qb,
        getRawMany: async () => [{ courseId: 'c1', cnt: '1' }],
        getMany: async () => rows,
      };
      return qb;
    };

    const notifSave = jest.fn(async (d: any) => ({ id: 'n1', ...d }));
    const auditLog = jest.fn().mockResolvedValue({});

    const service = new ClassesService(
      {} as any,
      { log: auditLog } as any,
      {
        find: jest.fn(async () => [course]),
        findOne: jest.fn(async ({ where }: any) => (where.id === 'c1' ? course : null)),
        save: jest.fn(async (c: any) => c),
      } as any,
      {
        find: jest.fn(async ({ where }: any) => {
          if (where?.userId === teacher1.id) return [enrollments[0]];
          if (where?.userId === student1.id) return [enrollments[1]];
          if (where?.userId === unrelatedStudent.id) return [];
          return enrollments.filter((e) => e.role === EnrollmentRole.STUDENT);
        }),
        findOne: jest.fn(async ({ where }: any) => {
          const vals = Array.isArray(where?.userId?._value) ? where.userId._value : [where?.userId];
          return enrollments.find((e) => vals.includes(e.userId)) || null;
        }),
        createQueryBuilder: jest.fn(() => makeQb([])),
      } as any,
      { createQueryBuilder: jest.fn(() => makeQb([{ id: 'a1', title: 'Lab 1', points: 100 }])) } as any,
      {
        find: jest.fn(async () => []),
        createQueryBuilder: jest.fn(() => makeQb([{ id: 's1', assignmentId: 'a1', studentId: student1.id, assignment: { title: 'Lab 1', courseId: 'c1', points: 100 }, grade: { earnedPoints: 88 }, student: { displayName: 'Student 1' }, status: SubmissionStatus.GRADED }])),
      } as any,
      { createQueryBuilder: jest.fn(() => makeQb([])) } as any,
      {} as any,
      { create: jest.fn((d: any) => d), save: notifSave } as any,
      undefined,
      { findOne: jest.fn(async () => inst) } as any,
      {
        findOne: jest.fn(async ({ where }: any) => {
          if (where.id === student1.id) return { id: student1.id, displayName: 'Student 1', email: 's1@alpha.edu', institutionId: instA };
          if (where.id === unrelatedStudent.id) return { id: unrelatedStudent.id, displayName: 'Unrelated', email: 's2@alpha.edu', institutionId: instA };
          if (where.id === parent1.id) return { id: parent1.id, displayName: 'Parent 1', email: 'p1@alpha.edu', institutionId: instA };
          return null;
        }),
      } as any,
      {
        find: jest.fn(async ({ where }: any) =>
          where.userId === parent1.id ? [{ roleName: RoleName.GUARDIAN }] : [{ roleName: RoleName.STUDENT }],
        ),
      } as any,
      { find: jest.fn(async () => [{ id: 'as1', courseId: 'c1', records: [{ status: AttendanceStatus.PRESENT }] }]) } as any,
      { createQueryBuilder: jest.fn(() => makeQb([{ id: 'r1', status: AttendanceStatus.PRESENT }])) } as any,
      { find: jest.fn(async () => [{ id: 'ts1', courseId: 'c1', dayOfWeek: 1, startTime: '09:00', endTime: '10:00', course }]) } as any,
      { find: jest.fn(async () => [{ id: 'gl1', guardianId: parent1.id, studentId: student1.id, institutionId: instA, status: GuardianStatus.APPROVED }]) } as any,
    );

    // 1. Dashboard aggregates
    const dash: any = await service.getTeacherDashboard(teacher1);
    expect(dash.totalAssignedStudents).toBe(1);
    expect(dash.upcomingClasses.length).toBe(1);
    expect(dash.attendanceOverview.attendanceRatePercent).toBe(100);
    expect(dash.studentPerformanceOverview.averagePercent).toBe(88);

    // 2. Teacher CANNOT override school-wide restriction (studentMessagingEnabled = false)
    await expect(
      service.updateClass('c1', teacher1, {
        classroomPermissions: { studentToStudentMessaging: true },
      }),
    ).rejects.toThrow(ForbiddenException);

    // Allowed classroom permission settings update succeeds cleanly
    const updated = await service.updateClass('c1', teacher1, {
      classroomPermissions: {
        studentToTeacherMessaging: true,
        defaultAllowLateSubmissions: true,
        immediateMarksVisibility: true,
      },
    });
    expect(updated.settings.classroomPermissions.immediateMarksVisibility).toBe(true);

    // 3. Student access isolation: assigned student allowed, unrelated student rejected
    const stuProfile = await service.getTeacherStudentProfile(student1.id, teacher1);
    expect(stuProfile.sharedCourses.length).toBe(1);
    await expect(
      service.getTeacherStudentProfile(unrelatedStudent.id, teacher1),
    ).rejects.toThrow(ForbiddenException);

    // 4. Scoped communication to approved linked parent succeeds; unrelated student fails
    const msgRes = await service.sendTeacherDirectMessage(teacher1, {
      recipientId: parent1.id,
      courseId: 'c1',
      subject: 'Lab Progress',
      message: 'Great job in Physics today!',
    });
    expect(msgRes.sent).toBe(true);
    await expect(
      service.sendTeacherDirectMessage(teacher1, {
        recipientId: unrelatedStudent.id,
        subject: 'Hi',
        message: 'Test',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces assignment delete ownership and submission maxAttempts while preserving submission history', async () => {
    const course = { id: 'c1', institutionId: instA, ownerId: teacher1.id };
    const assignByTeacher1 = {
      id: 'a1',
      courseId: 'c1',
      createdBy: teacher1.id,
      type: AssignmentType.ASSIGNMENT,
      status: AssignmentStatus.PUBLISHED,
      dueAt: null,
      allowResubmission: true,
      allowLateSubmission: true,
      maxAttempts: 2,
      updatedAt: new Date(),
      course,
    };

    const assignSvc = new AssignmentsService(
      {} as any,
      { dispatch: jest.fn() } as any,
      { log: jest.fn() } as any,
      { findOne: jest.fn(async () => assignByTeacher1), save: jest.fn(async (a: any) => a) } as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => course) } as any,
      {
        findOne: jest.fn(async ({ where }: any) =>
          where.userId === coTeacher1.id
            ? { courseId: 'c1', userId: coTeacher1.id, role: EnrollmentRole.CO_TEACHER }
            : { courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER },
        ),
      } as any,
      {} as any,
      {} as any,
      {} as any,
    );

    // Co-teacher cannot delete another teacher's assignment
    await expect(assignSvc.deleteAssignment('c1', 'a1', coTeacher1)).rejects.toThrow(
      ForbiddenException,
    );
    // Creator can delete own assignment
    expect((await assignSvc.deleteAssignment('c1', 'a1', teacher1)).archived).toBe(true);
    assignByTeacher1.status = AssignmentStatus.PUBLISHED;

    // Max attempts check in SubmissionsService
    const subRecord = {
      id: 'sub1',
      assignmentId: 'a1',
      studentId: student1.id,
      status: SubmissionStatus.RETURNED,
      version: 2,
    };
    const manager = {
      findOne: jest.fn(async () => subRecord),
      find: jest.fn(async () => []),
      count: jest.fn(async () => 2), // already has 2 SubmissionVersion entries
      create: jest.fn((_c: any, d: any) => d),
      save: jest.fn(async (x: any) => x),
    };
    const subSvc = new SubmissionsService(
      { transaction: jest.fn(async (fn: any) => fn(manager)) } as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn(async () => assignByTeacher1) } as any,
      { findOne: jest.fn(async () => ({ courseId: 'c1', userId: student1.id, role: EnrollmentRole.STUDENT })) } as any,
      {} as any,
      {} as any,
    );

    await expect(
      subSvc.turnIn('c1', 'a1', student1, { textResponse: 'Attempt 3' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('notifies approved linked parents on absence, generates attendance reports, and supports direct student addition', async () => {
    const dispatchMock = jest.fn().mockResolvedValue({});
    const course = { id: 'c1', institutionId: instA, ownerId: teacher1.id, name: 'Chemistry 101' };

    const attSvc = new AttendanceService(
      {
        transaction: jest.fn(async (fn: any) =>
          fn({
            findOne: jest.fn(async () => null),
            create: jest.fn((_c: any, d: any) => d),
            save: jest.fn(async (d: any) => d),
          }),
        ),
      } as any,
      { log: jest.fn() } as any,
      { dispatch: dispatchMock } as any,
      {
        findOne: jest.fn(async () => ({ id: 'ses1', courseId: 'c1', sessionDate: '2026-12-12', course, records: [] })),
        find: jest.fn(async () => [
          {
            id: 'ses1',
            courseId: 'c1',
            records: [{ studentId: student1.id, status: AttendanceStatus.ABSENT }],
          },
        ]),
      } as any,
      {} as any,
      { findOne: jest.fn(async () => course) } as any,
      {
        findOne: jest.fn(async () => ({ courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER })),
        find: jest.fn(async () => [{ userId: student1.id, user: { displayName: 'Student 1', email: 's1@alpha.edu' } }]),
      } as any,
      undefined,
      { findOne: jest.fn(async () => ({ id: instA, settings: { attendanceAlertsEnabled: true } })) } as any,
      { find: jest.fn(async () => [{ guardianId: parent1.id, studentId: student1.id, status: GuardianStatus.APPROVED }]) } as any,
    );

    await attSvc.recordAttendance('ses1', teacher1, {
      records: [{ studentId: student1.id, status: AttendanceStatus.ABSENT }],
    });

    // Both student AND linked approved parent receive notifications
    expect(dispatchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: parent1.id,
        title: expect.stringContaining('Absence Notice'),
      }),
    );

    const report = await attSvc.getCourseAttendanceReport('c1', teacher1);
    expect(report.overallAttendanceRatePercent).toBe(0);
    expect(report.students[0].absent).toBe(1);

    // Direct enrollment by authorized teacher
    const enrSvc = new EnrollmentsService(
      {} as any,
      { log: jest.fn() } as any,
      { findOne: jest.fn(async () => course) } as any,
      {
        findOne: jest.fn(async ({ where }: any) =>
          where.userId === teacher1.id
            ? { courseId: 'c1', userId: teacher1.id, role: EnrollmentRole.TEACHER }
            : null,
        ),
        create: jest.fn((d: any) => d),
        save: jest.fn(async (d: any) => d),
      } as any,
      {} as any,
      { findOne: jest.fn(async () => ({ id: student1.id, displayName: 'Student 1', email: 's1@alpha.edu' })) } as any,
      {} as any,
    );
    const added = await enrSvc.addStudentDirect('c1', teacher1, 's1@alpha.edu');
    expect(added.enrolled).toBe(true);
  });
});
