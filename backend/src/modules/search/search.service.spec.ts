import { describe, expect, it, vi } from 'vitest';
import { SearchService } from './search.service';
import { EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';
import { ClassStatus } from '../../database/entities/course.entity';
import { FinancialRecordType, FinancialStatus } from '../../database/entities/financial-record.entity';

function buildServiceHarness() {
  const instA = 'inst-a';
  const instB = 'inst-b';

  const courses = [
    { id: 'c1', institutionId: instA, name: 'Algebra I', section: 'A', subject: 'Math', classCode: 'ALG101', status: ClassStatus.ACTIVE },
    { id: 'c2', institutionId: instA, name: 'Other Teacher History', section: 'B', subject: 'History', classCode: 'HIS202', status: ClassStatus.ACTIVE },
    { id: 'c-b', institutionId: instB, name: 'Beta Physics', section: 'A', subject: 'Physics', classCode: 'PHY999', status: ClassStatus.ACTIVE },
  ];

  const users = [
    { id: 't1', institutionId: instA, displayName: 'Ms. Priya Nair', email: 'priya@alpha.edu', isActive: true, approvalStatus: 'APPROVED' },
    { id: 's1', institutionId: instA, displayName: 'Aarav Sharma', email: 'aarav@alpha.edu', isActive: true, approvalStatus: 'APPROVED' },
    { id: 's2', institutionId: instA, displayName: 'Maya Patel', email: 'maya@alpha.edu', isActive: true, approvalStatus: 'APPROVED' },
    { id: 'p1', institutionId: instA, displayName: 'Rajesh Sharma', email: 'rajesh@alpha.edu', isActive: true, approvalStatus: 'APPROVED' },
    { id: 's-b', institutionId: instB, displayName: 'Aarav Beta', email: 'aarav@beta.edu', isActive: true, approvalStatus: 'APPROVED' },
  ];

  const userRoles = [
    { userId: 't1', institutionId: instA, roleName: RoleName.TEACHER },
    { userId: 's1', institutionId: instA, roleName: RoleName.STUDENT },
    { userId: 's2', institutionId: instA, roleName: RoleName.STUDENT },
    { userId: 'p1', institutionId: instA, roleName: RoleName.GUARDIAN },
    { userId: 's-b', institutionId: instB, roleName: RoleName.STUDENT },
  ];

  const enrollments = [
    { userId: 't1', courseId: 'c1', role: EnrollmentRole.TEACHER, course: courses[0] },
    { userId: 's1', courseId: 'c1', role: EnrollmentRole.STUDENT, course: courses[0] },
    { userId: 's2', courseId: 'c2', role: EnrollmentRole.STUDENT, course: courses[1] },
    { userId: 's-b', courseId: 'c-b', role: EnrollmentRole.STUDENT, course: courses[2] },
  ];

  const assignments = [
    { id: 'a1', courseId: 'c1', title: 'Quadratic Equations Quiz', instructions: 'Solve all', type: AssignmentType.ASSIGNMENT, status: AssignmentStatus.PUBLISHED, points: 100, dueAt: new Date() },
    { id: 'a2', courseId: 'c2', title: 'World War Essay', instructions: 'Write 500 words', type: AssignmentType.ASSIGNMENT, status: AssignmentStatus.PUBLISHED, points: 50, dueAt: new Date() },
  ];

  const submissions = [
    { id: 'sub1', assignmentId: 'a1', studentId: 's1', status: SubmissionStatus.RETURNED, isLate: false, returnedAt: new Date() },
    { id: 'sub2', assignmentId: 'a2', studentId: 's2', status: SubmissionStatus.RETURNED, isLate: false, returnedAt: new Date() },
  ];

  const grades = [
    { id: 'g1', submissionId: 'sub1', earnedPoints: 92 },
    { id: 'g2', submissionId: 'sub2', earnedPoints: 45 },
  ];

  const financials = [
    { id: 'f1', institutionId: instA, recordType: FinancialRecordType.TUITION_FEE, title: 'Term 1 Tuition - Aarav', description: 'Grade 10', amount: 1500, currency: 'USD', status: FinancialStatus.PAID, category: 'Tuition', userName: 'Aarav Sharma', referenceNumber: 'INV-2026-001', dueDate: null, paidAt: new Date() },
    { id: 'f2', institutionId: instA, recordType: FinancialRecordType.STAFF_PAYROLL, title: 'Faculty Payroll - Priya', description: 'Dec payroll', amount: 4200, currency: 'USD', status: FinancialStatus.PENDING, category: 'Payroll', userName: 'Ms. Priya Nair', referenceNumber: 'PAY-12', dueDate: null, paidAt: null },
    { id: 'f-b', institutionId: instB, recordType: FinancialRecordType.TUITION_FEE, title: 'Beta Tuition - Aarav', description: 'Other inst', amount: 9999, currency: 'USD', status: FinancialStatus.PAID, category: 'Tuition', userName: 'Aarav Beta', referenceNumber: 'BETA-1', dueDate: null, paidAt: new Date() },
  ];

  const matchesIn = (row: any, where: any): boolean => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v && typeof v === 'object' && '_value' in (v as any)) {
        const list = (v as any)._value as any[];
        if (!list.includes(row[k])) return false;
      } else if (row[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const enrollmentRepo = { find: vi.fn(async ({ where }: any) => enrollments.filter((e) => matchesIn(e, where))) };
  const courseRepo = { find: vi.fn(async ({ where }: any) => courses.filter((c) => matchesIn(c, where))) };
  const annRepo = { find: vi.fn(async () => []) };
  const assignRepo = { find: vi.fn(async ({ where }: any) => assignments.filter((a) => matchesIn(a, where))) };
  const topicRepo = { find: vi.fn(async () => []) };
  const userRepo = { find: vi.fn(async ({ where }: any) => users.filter((u) => matchesIn(u, where))) };
  const userRoleRepo = { find: vi.fn(async ({ where }: any) => userRoles.filter((ur) => matchesIn(ur, where))) };
  const submissionRepo = { find: vi.fn(async ({ where }: any) => submissions.filter((s) => matchesIn(s, where))) };
  const gradeRepo = { find: vi.fn(async ({ where }: any) => grades.filter((g) => matchesIn(g, where))) };
  const financialRepo = { find: vi.fn(async ({ where }: any) => financials.filter((f) => matchesIn(f, where))) };

  const svc = new SearchService(
    enrollmentRepo as any,
    courseRepo as any,
    annRepo as any,
    assignRepo as any,
    topicRepo as any,
    userRepo as any,
    userRoleRepo as any,
    submissionRepo as any,
    gradeRepo as any,
    financialRepo as any,
  );

  return { svc, enrollmentRepo, userRepo, financialRepo };
}

describe('SearchService (Role-Scoped Low-Overhead Search)', () => {
  it('returns empty with zero DB reads for short queries (<2 chars)', async () => {
    const { svc, enrollmentRepo, userRepo } = buildServiceHarness();
    const tUser: any = { id: 't1', institutionId: 'inst-a', roles: [RoleName.TEACHER] };
    const aUser: any = { id: 'adm', institutionId: 'inst-a', roles: [RoleName.ADMIN] };

    const tRes = await svc.teacherSearch(tUser, 'a');
    const aRes = await svc.adminSearch(aUser, ' ');

    expect(tRes.totalMatches).toBe(0);
    expect(aRes.totalMatches).toBe(0);
    expect(enrollmentRepo.find).not.toHaveBeenCalled();
    expect(userRepo.find).not.toHaveBeenCalled();
  });

  it('scopes teacher search strictly to their own classes (students, assignments, marks) and caches repeat queries', async () => {
    const { svc, enrollmentRepo } = buildServiceHarness();
    const teacher: any = { id: 't1', institutionId: 'inst-a', roles: [RoleName.TEACHER] };

    const first = await svc.teacherSearch(teacher, 'aarav', 'all');
    expect(first.cached).toBe(false);
    expect(first.students).toHaveLength(1);
    expect(first.students[0].displayName).toBe('Aarav Sharma');
    expect(first.students[0].averageScorePercent).toBe(92);
    expect(first.marks).toHaveLength(1);
    expect(first.marks[0].earnedPoints).toBe(92);
    expect(first.marks[0].assignmentTitle).toBe('Quadratic Equations Quiz');

    // Must never leak other teachers' students or assignments
    const leaked = await svc.teacherSearch(teacher, 'maya', 'all');
    expect(leaked.cached).toBe(true);
    expect(leaked.students).toHaveLength(0);
    expect(leaked.marks).toHaveLength(0);

    // Filter to assignments only
    const asgOnly = await svc.teacherSearch(teacher, 'quadratic', 'assignments');
    expect(asgOnly.students).toHaveLength(0);
    expect(asgOnly.marks).toHaveLength(0);
    expect(asgOnly.assignments).toHaveLength(1);
    expect(asgOnly.assignments[0].submittedCount).toBe(1);

    // Second and third queries hit cache (only 2 enrollmentRepo calls total from initial index build)
    expect(enrollmentRepo.find).toHaveBeenCalledTimes(2);
  });

  it('scopes admin search strictly to own institution across students, teachers, parents, classrooms, and financials', async () => {
    const { svc, financialRepo } = buildServiceHarness();
    const admin: any = { id: 'adm', institutionId: 'inst-a', roles: [RoleName.ADMIN] };

    const res = await svc.adminSearch(admin, 'aarav', 'all');
    expect(res.cached).toBe(false);
    expect(res.students.map((s) => s.email)).toEqual(['aarav@alpha.edu']);
    expect(res.financials.map((f) => f.referenceNumber)).toEqual(['INV-2026-001']);

    // Search teacher by name
    const teacherRes = await svc.adminSearch(admin, 'priya', 'teachers');
    expect(teacherRes.cached).toBe(true);
    expect(teacherRes.teachers).toHaveLength(1);
    expect(teacherRes.teachers[0].classNames).toEqual(['Algebra I']);

    // Search financials by reference number / amount
    const finRes = await svc.adminSearch(admin, 'PAY-12', 'financials');
    expect(finRes.financials).toHaveLength(1);
    expect(finRes.financials[0].amount).toBe(4200);
    expect(finRes.financials[0].status).toBe('PENDING');

    // Cross-institution records never appear
    const betaRes = await svc.adminSearch(admin, 'beta', 'all');
    expect(betaRes.students).toHaveLength(0);
    expect(betaRes.financials).toHaveLength(0);
    expect(betaRes.classrooms).toHaveLength(0);

    // Cached across repeat searches
    expect(financialRepo.find).toHaveBeenCalledTimes(1);
  });
});
