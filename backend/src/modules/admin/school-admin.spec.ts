import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SchoolAdminWorkspaceService } from './school-admin.service';
import { ClassStatus } from '../../database/entities/course.entity';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import { AssignmentType } from '../../database/entities/assignment.entity';
import { GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { PostStatus } from '../../database/entities/announcement.entity';

describe('School/College Administrator Role & Workspace', () => {
  const instA = '11111111-1111-4111-8111-111111111111';
  const instB = '22222222-2222-4222-8222-222222222222';
  const adminAId = 'admin-a';

  function createHarness() {
    const institutions: any[] = [
      {
        id: instA,
        name: 'Alpha College',
        slug: 'alpha-college',
        domain: 'alpha.edu',
        contactEmail: 'admin@alpha.edu',
        isActive: true,
        settings: {},
      },
      {
        id: instB,
        name: 'Beta School',
        slug: 'beta-school',
        isActive: true,
        settings: {},
      },
    ];
    const users: any[] = [
      { id: adminAId, institutionId: instA, email: 'admin@alpha.edu', displayName: 'Admin A', isActive: true, approvalStatus: 'APPROVED', isMessagingRestricted: false },
      { id: 't1', institutionId: instA, email: 't1@alpha.edu', displayName: 'Teacher 1', isActive: false, approvalStatus: 'PENDING', isMessagingRestricted: false },
      { id: 's1', institutionId: instA, email: 's1@alpha.edu', displayName: 'Student 1', isActive: true, approvalStatus: 'APPROVED', isMessagingRestricted: false },
      { id: 'p1', institutionId: instA, email: 'p1@alpha.edu', displayName: 'Parent 1', isActive: true, approvalStatus: 'APPROVED', isMessagingRestricted: false },
      { id: 'u-b', institutionId: instB, email: 's@beta.edu', displayName: 'Beta Student', isActive: true, approvalStatus: 'APPROVED', isMessagingRestricted: false },
    ];
    const userRoles: any[] = [
      { userId: adminAId, institutionId: instA, roleName: RoleName.ADMIN },
      { userId: 't1', institutionId: instA, roleName: RoleName.TEACHER },
      { userId: 's1', institutionId: instA, roleName: RoleName.STUDENT },
      { userId: 'p1', institutionId: instA, roleName: RoleName.GUARDIAN },
    ];
    const courses: any[] = [
      { id: 'c-a1', institutionId: instA, ownerId: 't1', name: 'Math 101', status: ClassStatus.ACTIVE, createdAt: new Date() },
      { id: 'c-a2', institutionId: instA, ownerId: 't1', name: 'Science 102', status: ClassStatus.ACTIVE, createdAt: new Date() },
      { id: 'c-b1', institutionId: instB, ownerId: 'u-b', name: 'Beta History', status: ClassStatus.ACTIVE, createdAt: new Date() },
    ];
    const enrollments: any[] = [
      { id: 'e1', courseId: 'c-a1', userId: 't1', role: EnrollmentRole.TEACHER },
      { id: 'e2', courseId: 'c-a1', userId: 's1', role: EnrollmentRole.STUDENT },
    ];
    const assignments: any[] = [
      { id: 'a1', courseId: 'c-a1', createdBy: 't1', type: AssignmentType.ASSIGNMENT, title: 'HW 1', points: 100 },
    ];
    const submissions: any[] = [
      { id: 'sub1', assignmentId: 'a1', studentId: 's1', status: SubmissionStatus.GRADED, grade: { earnedPoints: 90 }, assignment: assignments[0], updatedAt: new Date() },
    ];
    const attSessions: any[] = [
      {
        id: 'att1',
        courseId: 'c-a1',
        createdBy: 't1',
        sessionDate: '2026-12-10',
        records: [
          { id: 'r1', sessionId: 'att1', studentId: 's1', status: AttendanceStatus.PRESENT },
        ],
      },
    ];
    const exams: any[] = [
      {
        id: 'ex1',
        courseId: 'c-a1',
        title: 'Midterm',
        startsAt: new Date('2026-12-15T10:00:00Z'),
        endsAt: new Date('2026-12-15T11:00:00Z'),
        durationMinutes: 60,
        course: courses[0],
        attempts: [{ id: 'at1', status: AttemptStatus.GRADED, finalScore: 85, autoScore: 85 }],
      },
    ];
    const subjects: any[] = [];
    const schoolAnns: any[] = [];
    const guardianLinks: any[] = [];
    const audits: any[] = [];
    const sessionUpdateMock = jest.fn().mockResolvedValue({ affected: 1 });
    const auditLogMock = { log: jest.fn(async (d: any) => audits.push(d)) };

    let seq = 1;
    const manager: any = {
      create: jest.fn((_c: any, d: any) => ({ id: `m-${seq++}`, ...d })),
      save: jest.fn(async (obj: any) => {
        if ('classCode' in obj) courses.push(obj);
        else if ('role' in obj && 'courseId' in obj) enrollments.push(obj);
        return obj;
      }),
      delete: jest.fn(async (_c: any, where: any) => {
        for (let i = enrollments.length - 1; i >= 0; i--) {
          if (enrollments[i].courseId === where.courseId && enrollments[i].userId === where.userId) {
            enrollments.splice(i, 1);
          }
        }
      }),
      findOne: jest.fn(async (_c: any, { where }: any) =>
        enrollments.find((e) => e.courseId === where.courseId && e.userId === where.userId) || null,
      ),
    };

    const service = new SchoolAdminWorkspaceService(
      { transaction: jest.fn(async (fn: any) => fn(manager)) } as any,
      {
        findOne: jest.fn(async ({ where }: any) => institutions.find((i) => i.id === where.id) || null),
        save: jest.fn(async (i: any) => i),
      } as any,
      {
        find: jest.fn(async ({ where }: any) => users.filter((u) => !where?.institutionId || u.institutionId === where.institutionId)),
        findOne: jest.fn(async ({ where }: any) =>
          users.find((u) => {
            if (where.id && u.id !== where.id) return false;
            if (where.email && u.email !== where.email) return false;
            if (where.institutionId && u.institutionId !== where.institutionId) return false;
            return true;
          }) || null,
        ),
        save: jest.fn(async (u: any) => u),
      } as any,
      {
        find: jest.fn(async ({ where }: any) => userRoles.filter((r) => !where?.institutionId || r.institutionId === where.institutionId)),
        findOne: jest.fn(async ({ where }: any) =>
          userRoles.find((r) => r.userId === where.userId && r.roleName === where.roleName) || null,
        ),
      } as any,
      {
        find: jest.fn(async ({ where }: any) => courses.filter((c) => c.institutionId === where.institutionId)),
        findOne: jest.fn(async ({ where }: any) =>
          courses.find((c) => c.id === where.id && (!where.institutionId || c.institutionId === where.institutionId)) || null,
        ),
        save: jest.fn(async (c: any) => c),
      } as any,
      {
        find: jest.fn(async () => enrollments),
        findOne: jest.fn(async ({ where }: any) => enrollments.find((e) => e.courseId === where.courseId && e.userId === where.userId) || null),
        create: jest.fn((d: any) => ({ id: `e-${seq++}`, ...d })),
        save: jest.fn(async (e: any) => {
          enrollments.push(e);
          return e;
        }),
      } as any,
      { find: jest.fn(async () => [{ id: 'd1', name: 'STEM' }]) } as any,
      { find: jest.fn(async () => []) } as any,
      {
        find: jest.fn(async () => assignments),
        findOne: jest.fn(async () => null),
      } as any,
      { find: jest.fn(async () => submissions) } as any,
      {} as any,
      { find: jest.fn(async () => attSessions) } as any,
      { find: jest.fn(async () => attSessions[0].records) } as any,
      {
        find: jest.fn(async () => exams),
        findOne: jest.fn(async ({ where }: any) => exams.find((e) => e.id === where.id) || null),
        save: jest.fn(async (e: any) => e),
      } as any,
      { find: jest.fn(async () => exams[0].attempts) } as any,
      {
        find: jest.fn(async () => []),
        findOne: jest.fn(async ({ where }: any) =>
          where.id === 'ann-instB'
            ? { id: 'ann-instB', course: { institutionId: instB }, status: PostStatus.PUBLISHED }
            : null,
        ),
        save: jest.fn(async (a: any) => a),
      } as any,
      {
        findOne: jest.fn(async ({ where }: any) =>
          where.id === 'com-instB' ? { id: 'com-instB', announcementId: 'ann-instB' } : null,
        ),
        remove: jest.fn(async () => {}),
      } as any,
      { find: jest.fn(async () => []) } as any,
      {
        find: jest.fn(async () => guardianLinks),
        findOne: jest.fn(async ({ where }: any) =>
          guardianLinks.find(
            (g) =>
              (where.id && g.id === where.id) ||
              (g.guardianId === where.guardianId && g.studentId === where.studentId),
          ) || null,
        ),
        create: jest.fn((d: any) => ({ id: `gl-${seq++}`, ...d })),
        save: jest.fn(async (g: any) => {
          guardianLinks.push(g);
          return g;
        }),
      } as any,
      { update: sessionUpdateMock } as any,
      { find: jest.fn(async () => audits) } as any,
      {
        find: jest.fn(async () => subjects),
        findOne: jest.fn(async ({ where }: any) =>
          subjects.find((s) => (where.id ? s.id === where.id : s.name === where.name)) || null,
        ),
        create: jest.fn((d: any) => ({ id: `sub-${seq++}`, ...d })),
        save: jest.fn(async (s: any) => {
          subjects.push(s);
          return s;
        }),
        remove: jest.fn(async () => {}),
      } as any,
      {
        find: jest.fn(async () => schoolAnns),
        findOne: jest.fn(async () => null),
        create: jest.fn((d: any) => ({ id: `sa-${seq++}`, createdAt: new Date(), ...d })),
        save: jest.fn(async (s: any) => {
          schoolAnns.push(s);
          return s;
        }),
        remove: jest.fn(async () => {}),
      } as any,
      auditLogMock as any,
    );

    return { service, users, courses, enrollments, audits, sessionUpdateMock };
  }

  it('computes real institution-scoped dashboard metrics, reports, and academic summaries', async () => {
    const { service } = createHarness();

    const dash = await service.getExtendedDashboard(instA);
    expect(dash.totalStudents).toBe(1);
    expect(dash.totalTeachers).toBe(1);
    expect(dash.totalParents).toBe(1);
    expect(dash.pendingTeacherApprovals).toBe(1);
    expect(dash.attendanceOverview.attendanceRatePercent).toBe(100);
    expect(dash.assignmentCompletion.completionRatePercent).toBe(100);
    expect(dash.examPerformance.averageScore).toBe(85);

    const reports = await service.getComprehensiveReports(instA);
    expect(reports.studentPerformance[0].averagePercent).toBe(90);
    expect(reports.teacherPerformance[0].assignmentsCreated).toBe(1);
    expect(reports.classroomPerformance.length).toBeGreaterThanOrEqual(2);
    expect(reports.examResults[0].averageScore).toBe(85);
  });

  it('enforces user approvals, parent-child linking, classroom transfers, subjects, and institution isolation', async () => {
    const { service, users, enrollments, audits } = createHarness();

    // Approve pending teacher
    const approved = await service.approveOrRejectUserRegistration(instA, adminAId, 't1', true);
    expect(approved.approvalStatus).toBe('APPROVED');
    expect(approved.isActive).toBe(true);

    // Block removing self
    await expect(service.removeUser(instA, adminAId, adminAId)).rejects.toThrow(BadRequestException);

    // Cross-institution user update rejected
    await expect(service.updateUser(instA, adminAId, 'u-b', { displayName: 'Hack' })).rejects.toThrow(
      NotFoundException,
    );

    // Link parent to student
    const link = await service.linkParentToStudent(instA, adminAId, {
      guardianEmail: 'p1@alpha.edu',
      studentEmail: 's1@alpha.edu',
    });
    expect(link.status).toBe(GuardianStatus.APPROVED);

    // Transfer student between own-institution courses
    await service.transferStudentBetweenClassrooms(instA, adminAId, {
      studentId: 's1',
      fromCourseId: 'c-a1',
      toCourseId: 'c-a2',
    });
    expect(enrollments.some((e) => e.courseId === 'c-a1' && e.userId === 's1')).toBe(false);
    expect(enrollments.some((e) => e.courseId === 'c-a2' && e.userId === 's1')).toBe(true);

    // Cross-institution classroom edit & delete without confirmation rejected
    await expect(service.updateClassroom(instA, adminAId, 'c-b1', { name: 'Pwned' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.deleteClassroomConfirmed(instA, adminAId, 'c-a1', false)).rejects.toThrow(
      BadRequestException,
    );

    // Create subject
    const subject = await service.createSubject(instA, adminAId, { name: 'Calculus I', code: 'MATH101' });
    expect(subject.code).toBe('MATH101');
    expect(users.find((u) => u.id === 't1').approvalStatus).toBe('APPROVED');
    expect(audits.length).toBeGreaterThanOrEqual(4);
  });

  it('enforces communication policies, blocks cross-institution message moderation, and updates institution settings', async () => {
    const { service } = createHarness();

    const policies = await service.updateCommunicationPolicies(instA, adminAId, {
      studentMessagingEnabled: false,
      parentTeacherMessagingEnabled: true,
    });
    expect(policies.studentMessagingEnabled).toBe(false);

    await expect(service.moderateMessage(instA, adminAId, 'comment', 'com-instB')).rejects.toThrow(
      ForbiddenException,
    );

    const ann = await service.publishSchoolAnnouncement(instA, adminAId, {
      title: 'Term Finals Schedule',
      content: 'Finals start Monday at 9 AM.',
      audience: 'ALL',
      isPinned: true,
    });
    expect(ann.title).toBe('Term Finals Schedule');

    const settings = await service.updateInstitutionSettings(instA, adminAId, {
      academicYear: '2026-2027',
      brandingPrimaryColor: '#1967D2',
      requireTeacherApproval: true,
      enforceMfaForStaff: true,
    });
    expect(settings.requireTeacherApproval).toBe(true);
    expect(settings.brandingPrimaryColor).toBe('#1967D2');
  });

  it('manages institution-scoped financial records and computes dashboard financial summary', async () => {
    const records: any[] = [];
    let fSeq = 1;
    const financialRepo: any = {
      find: jest.fn(async ({ where }: any) =>
        records.filter((r) => !where?.institutionId || r.institutionId === where.institutionId),
      ),
      findOne: jest.fn(async ({ where }: any) =>
        records.find((r) => r.id === where.id && r.institutionId === where.institutionId) || null,
      ),
      create: jest.fn((d: any) => ({ id: `fin-${fSeq++}`, createdAt: new Date(), ...d })),
      save: jest.fn(async (obj: any) => {
        const idx = records.findIndex((r) => r.id === obj.id);
        if (idx >= 0) records[idx] = obj;
        else records.push(obj);
        return obj;
      }),
      remove: jest.fn(async (obj: any) => {
        const idx = records.findIndex((r) => r.id === obj.id);
        if (idx >= 0) records.splice(idx, 1);
      }),
    };

    const { service } = createHarness();
    (service as any).financialRepo = financialRepo;

    const fee = await service.createFinancialRecord(instA, adminAId, {
      recordType: 'TUITION_FEE' as any,
      title: 'Term 1 Tuition - Student 1',
      amount: 1200,
      status: 'PAID' as any,
      userName: 'Student 1',
    });
    await service.createFinancialRecord(instA, adminAId, {
      recordType: 'TUITION_FEE' as any,
      title: 'Term 2 Tuition - Student 1',
      amount: 500,
      status: 'PENDING' as any,
    });
    await service.createFinancialRecord(instA, adminAId, {
      recordType: 'STAFF_PAYROLL' as any,
      title: 'Teacher Payroll',
      amount: 800,
      status: 'PAID' as any,
    });

    const dash = await service.getExtendedDashboard(instA);
    expect(dash.financialSummary.totalCollected).toBe(1200);
    expect(dash.financialSummary.totalPending).toBe(500);
    expect(dash.financialSummary.totalPayroll).toBe(800);
    expect(dash.financialSummary.netBalance).toBe(400);

    // Cross-institution access blocked
    await expect(service.deleteFinancialRecord(instB, 'other-admin', fee.id)).rejects.toThrow(
      NotFoundException,
    );
  });
});
