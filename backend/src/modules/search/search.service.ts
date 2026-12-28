import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { User } from '../../database/entities/user.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Grade } from '../../database/entities/grade.entity';
import { Topic } from '../../database/entities/topic.entity';
import { FinancialRecord } from '../../database/entities/financial-record.entity';
import { decryptClassCode } from '../../common/config/class-code.util';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 20_000;
const MAX_CACHE_ENTRIES = 200;

@Injectable()
export class SearchService {
  private readonly teacherIndexCache = new Map<
    string,
    CacheEntry<{
      teachingCourses: Course[];
      courseMap: Map<string, Course>;
      studentEnrollments: Enrollment[];
      studentUsers: User[];
      assignments: Assignment[];
      submissions: Submission[];
      gradesBySubmissionId: Map<string, Grade>;
    }>
  >();

  private readonly adminIndexCache = new Map<
    string,
    CacheEntry<{
      users: User[];
      rolesByUserId: Map<string, RoleName[]>;
      courses: Course[];
      courseNameMap: Map<string, string>;
      enrollments: Enrollment[];
      financials: FinancialRecord[];
    }>
  >();

  constructor(
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Announcement) private readonly annRepo: Repository<Announcement>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Topic) private readonly topicRepo: Repository<Topic>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole) private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(Submission) private readonly submissionRepo: Repository<Submission>,
    @InjectRepository(Grade) private readonly gradeRepo: Repository<Grade>,
    @InjectRepository(FinancialRecord) private readonly financialRepo: Repository<FinancialRecord>,
  ) {}

  private putCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T) {
    if (map.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
    map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  private getCache<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
    const hit = map.get(key);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      map.delete(key);
      return null;
    }
    return hit.value;
  }

  private clampLimit(raw?: number, fallback = 12): number {
    if (!raw || Number.isNaN(Number(raw))) return fallback;
    return Math.min(25, Math.max(1, Math.floor(Number(raw))));
  }

  private matches(haystack: Array<string | number | null | undefined>, needle: string): boolean {
    if (!needle) return true;
    for (const part of haystack) {
      if (part != null && String(part).toLowerCase().includes(needle)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Standard enrollment-scoped global search (Student / General).
   * Preserves strict isolation — never exposes other students, marks rosters, or financials.
   */
  async globalSearch(user: AuthUser, q?: string, type?: string) {
    const trimmed = q?.trim() || '';
    if (trimmed.length < 2) {
      return { classes: [], announcements: [], classwork: [], topics: [] };
    }
    const term = `%${trimmed}%`;

    const enrollments = await this.enrollmentRepo.find({
      where: { userId: user.id },
      relations: { course: true },
    });
    const authorizedCourseIds = enrollments
      .filter((e) => e.course && e.course.institutionId === user.institutionId && e.course.status === ClassStatus.ACTIVE)
      .map((e) => e.courseId);

    if (authorizedCourseIds.length === 0) {
      return { classes: [], announcements: [], classwork: [], topics: [] };
    }

    const [classes, announcements, classwork, topics] = await Promise.all([
      !type || type === 'classes'
        ? this.courseRepo
            .createQueryBuilder('c')
            .where('c.id IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('(c.name ILIKE :term OR c.subject ILIKE :term OR c.description ILIKE :term)', { term })
            .take(20)
            .getMany()
        : Promise.resolve([]),
      !type || type === 'announcements'
        ? this.annRepo
            .createQueryBuilder('an')
            .where('an.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('an.status = :pub', { pub: PostStatus.PUBLISHED })
            .andWhere('an.content ILIKE :term', { term })
            .take(20)
            .getMany()
        : Promise.resolve([]),
      !type || type === 'classwork' || type === 'assignments' || type === 'materials'
        ? this.assignRepo
            .createQueryBuilder('a')
            .where('a.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('a.status = :pub', { pub: AssignmentStatus.PUBLISHED })
            .andWhere('(a.title ILIKE :term OR a.instructions ILIKE :term)', { term })
            .take(25)
            .getMany()
        : Promise.resolve([]),
      !type || type === 'topics'
        ? this.topicRepo
            .createQueryBuilder('t')
            .where('t.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('t.name ILIKE :term', { term })
            .take(20)
            .getMany()
        : Promise.resolve([]),
    ]);

    return { classes, announcements, classwork, topics };
  }

  /**
   * Low-overhead Teacher search across ONLY classes taught by this teacher:
   * students, assignments, and marks/grades. Uses a short-lived scoped index cache
   * so rapid keystrokes avoid repeated database reads.
   */
  async teacherSearch(user: AuthUser, q?: string, type = 'all', rawLimit?: number) {
    const start = Date.now();
    const needle = (q || '').trim().toLowerCase();
    const scope = (type || 'all').toLowerCase();
    const limit = this.clampLimit(rawLimit, 12);

    if (needle.length < 2) {
      return {
        students: [],
        assignments: [],
        marks: [],
        totalMatches: 0,
        latencyMs: Date.now() - start,
        cached: false,
      };
    }

    const cacheKey = `${user.institutionId}:${user.id}`;
    let cached = true;
    let index = this.getCache(this.teacherIndexCache, cacheKey);

    if (!index) {
      cached = false;
      const myEnrollments = await this.enrollmentRepo.find({
        where: { userId: user.id },
        relations: { course: true },
      });

      const teachingCourses = myEnrollments
        .filter(
          (e) =>
            (e.role === EnrollmentRole.TEACHER || e.role === EnrollmentRole.CO_TEACHER) &&
            e.course &&
            e.course.institutionId === user.institutionId,
        )
        .map((e) => e.course);

      // Deduplicate in case of duplicate enrollment rows
      const courseMap = new Map<string, Course>();
      for (const c of teachingCourses) {
        if (!courseMap.has(c.id)) courseMap.set(c.id, c);
      }
      const uniqueCourses = Array.from(courseMap.values());
      const courseIds = uniqueCourses.map((c) => c.id);

      if (courseIds.length === 0) {
        return {
          students: [],
          assignments: [],
          marks: [],
          totalMatches: 0,
          latencyMs: Date.now() - start,
          cached: false,
        };
      }

      const [studentEnrollments, assignments] = await Promise.all([
        this.enrollmentRepo.find({
          where: { courseId: In(courseIds), role: EnrollmentRole.STUDENT },
        }),
        this.assignRepo.find({
          where: { courseId: In(courseIds) },
          order: { dueAt: 'DESC' },
        }),
      ]);

      const studentIds = Array.from(new Set(studentEnrollments.map((e) => e.userId)));
      const assignmentIds = assignments.map((a) => a.id);

      const [studentUsers, submissions] = await Promise.all([
        studentIds.length > 0
          ? this.userRepo.find({
              where: { id: In(studentIds), institutionId: user.institutionId },
              select: { id: true, displayName: true, email: true },
            })
          : Promise.resolve([]),
        assignmentIds.length > 0
          ? this.submissionRepo.find({
              where: { assignmentId: In(assignmentIds) },
              order: { updatedAt: 'DESC' },
            })
          : Promise.resolve([]),
      ]);

      const submissionIds = submissions.map((s) => s.id);
      const grades =
        submissionIds.length > 0
          ? await this.gradeRepo.find({
              where: { submissionId: In(submissionIds) },
            })
          : [];
      const gradesBySubmissionId = new Map<string, Grade>();
      for (const g of grades) gradesBySubmissionId.set(g.submissionId, g);

      index = {
        teachingCourses: uniqueCourses,
        courseMap,
        studentEnrollments,
        studentUsers,
        assignments,
        submissions,
        gradesBySubmissionId,
      };
      this.putCache(this.teacherIndexCache, cacheKey, index);
    }

    const { courseMap, studentEnrollments, studentUsers, assignments, submissions, gradesBySubmissionId } = index;
    const studentMap = new Map(studentUsers.map((u) => [u.id, u]));
    const assignmentMap = new Map(assignments.map((a) => [a.id, a]));

    const doneStatuses = new Set<SubmissionStatus>([
      SubmissionStatus.SUBMITTED,
      SubmissionStatus.TO_REVIEW,
      SubmissionStatus.GRADED,
      SubmissionStatus.RETURNED,
      SubmissionStatus.RESUBMITTED,
    ]);

    const studentsByCourse = new Map<string, Set<string>>();
    const coursesByStudent = new Map<string, string[]>();
    for (const en of studentEnrollments) {
      const cSet = studentsByCourse.get(en.courseId) || new Set<string>();
      cSet.add(en.userId);
      studentsByCourse.set(en.courseId, cSet);

      const sCourses = coursesByStudent.get(en.userId) || [];
      if (!sCourses.includes(en.courseId)) sCourses.push(en.courseId);
      coursesByStudent.set(en.userId, sCourses);
    }

    const students: Array<{
      studentId: string;
      displayName: string;
      email: string;
      courseIds: string[];
      courseNames: string[];
      completedAssignments: number;
      totalAssignments: number;
      missingAssignments: number;
      averageScorePercent: number;
    }> = [];

    if (scope === 'all' || scope === 'students') {
      for (const st of studentUsers) {
        if (students.length >= limit) break;
        const cIds = coursesByStudent.get(st.id) || [];
        const cNames = cIds.map((cid) => courseMap.get(cid)?.name || 'Class');
        if (!this.matches([st.displayName, st.email, ...cNames], needle)) continue;

        const stAssigns = assignments.filter((a) => cIds.includes(a.courseId) && a.status === AssignmentStatus.PUBLISHED);
        const stSubs = submissions.filter((s) => s.studentId === st.id);
        const completed = stSubs.filter((s) => doneStatuses.has(s.status)).length;
        const missing = stSubs.filter((s) => s.status === SubmissionStatus.MISSING).length;

        const scored = stSubs
          .map((s) => {
            const g = gradesBySubmissionId.get(s.id);
            const asg = assignmentMap.get(s.assignmentId);
            if (!g || g.earnedPoints == null || !asg?.points || Number(asg.points) <= 0) return null;
            return (Number(g.earnedPoints) / Number(asg.points)) * 100;
          })
          .filter((v): v is number => v != null);

        const avgPct = scored.length
          ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
          : 0;

        students.push({
          studentId: st.id,
          displayName: st.displayName,
          email: st.email,
          courseIds: cIds,
          courseNames: cNames,
          completedAssignments: completed,
          totalAssignments: stAssigns.length,
          missingAssignments: missing,
          averageScorePercent: avgPct,
        });
      }
    }

    const matchedAssignments: Array<{
      assignmentId: string;
      courseId: string;
      courseName: string;
      title: string;
      type: string;
      status: string;
      dueAt: Date | null;
      points: number | null;
      submittedCount: number;
      totalStudents: number;
    }> = [];

    if (scope === 'all' || scope === 'assignments') {
      for (const a of assignments) {
        if (matchedAssignments.length >= limit) break;
        const cName = courseMap.get(a.courseId)?.name || 'Class';
        if (!this.matches([a.title, a.instructions, a.type, a.status, cName], needle)) continue;

        const totalStudents = studentsByCourse.get(a.courseId)?.size || 0;
        const submittedCount = submissions.filter(
          (s) => s.assignmentId === a.id && doneStatuses.has(s.status),
        ).length;

        matchedAssignments.push({
          assignmentId: a.id,
          courseId: a.courseId,
          courseName: cName,
          title: a.title,
          type: a.type,
          status: a.status,
          dueAt: a.dueAt,
          points: a.points != null ? Number(a.points) : null,
          submittedCount,
          totalStudents,
        });
      }
    }

    const marks: Array<{
      submissionId: string;
      assignmentId: string;
      assignmentTitle: string;
      courseId: string;
      courseName: string;
      studentId: string;
      studentName: string;
      studentEmail: string;
      status: string;
      earnedPoints: number | null;
      possiblePoints: number | null;
      percentage: number | null;
      isLate: boolean;
      returnedAt: Date | null;
    }> = [];

    if (scope === 'all' || scope === 'marks' || scope === 'grades') {
      for (const s of submissions) {
        if (marks.length >= limit) break;
        const asg = assignmentMap.get(s.assignmentId);
        if (!asg) continue;
        const st = studentMap.get(s.studentId);
        if (!st) continue;
        const cName = courseMap.get(asg.courseId)?.name || 'Class';
        const grade = gradesBySubmissionId.get(s.id);
        const earned = grade?.earnedPoints != null ? Number(grade.earnedPoints) : null;
        const possible = asg.points != null ? Number(asg.points) : null;
        const pct =
          earned != null && possible != null && possible > 0
            ? Math.round((earned / possible) * 1000) / 10
            : null;

        if (
          !this.matches(
            [
              st.displayName,
              st.email,
              asg.title,
              cName,
              s.status,
              earned != null ? `${earned}` : null,
              pct != null ? `${pct}%` : null,
            ],
            needle,
          )
        ) {
          continue;
        }

        marks.push({
          submissionId: s.id,
          assignmentId: s.assignmentId,
          assignmentTitle: asg.title,
          courseId: asg.courseId,
          courseName: cName,
          studentId: st.id,
          studentName: st.displayName,
          studentEmail: st.email,
          status: s.status,
          earnedPoints: earned,
          possiblePoints: possible,
          percentage: pct,
          isLate: Boolean(s.isLate),
          returnedAt: s.returnedAt,
        });
      }
    }

    return {
      students,
      assignments: matchedAssignments,
      marks,
      totalMatches: students.length + matchedAssignments.length + marks.length,
      latencyMs: Date.now() - start,
      cached,
    };
  }

  /**
   * Low-overhead School Admin search strictly scoped to user.institutionId:
   * students, teachers, parents, classrooms, and financial records.
   */
  async adminSearch(
    user: AuthUser,
    q?: string,
    type = 'all',
    rawLimit?: number,
  ) {
    const start = Date.now();
    const needle = (q || '').trim().toLowerCase();
    const scope = (type || 'all').toLowerCase();
    const limit = this.clampLimit(rawLimit, 12);

    if (needle.length < 2) {
      return {
        students: [],
        teachers: [],
        parents: [],
        classrooms: [],
        financials: [],
        totalMatches: 0,
        latencyMs: Date.now() - start,
        cached: false,
      };
    }

    const cacheKey = user.institutionId;
    let cached = true;
    let index = this.getCache(this.adminIndexCache, cacheKey);

    if (!index) {
      cached = false;
      const [users, userRoles, courses, financials] = await Promise.all([
        this.userRepo.find({
          where: { institutionId: user.institutionId },
          select: {
            id: true,
            displayName: true,
            email: true,
            isActive: true,
            approvalStatus: true,
          },
        }),
        this.userRoleRepo.find({ where: { institutionId: user.institutionId } }),
        this.courseRepo.find({ where: { institutionId: user.institutionId } }),
        this.financialRepo.find({
          where: { institutionId: user.institutionId },
          order: { createdAt: 'DESC' },
        }),
      ]);

      const courseIds = courses.map((c) => c.id);
      const enrollments =
        courseIds.length > 0
          ? await this.enrollmentRepo.find({ where: { courseId: In(courseIds) } })
          : [];

      const rolesByUserId = new Map<string, RoleName[]>();
      for (const ur of userRoles) {
        if ((ur.roleName as string) === 'PLATFORM_SUPER_ADMIN') continue;
        const arr = rolesByUserId.get(ur.userId) || [];
        if (!arr.includes(ur.roleName)) arr.push(ur.roleName);
        rolesByUserId.set(ur.userId, arr);
      }

      const courseNameMap = new Map(courses.map((c) => [c.id, c.name]));

      index = {
        users,
        rolesByUserId,
        courses,
        courseNameMap,
        enrollments,
        financials,
      };
      this.putCache(this.adminIndexCache, cacheKey, index);
    }

    const { users, rolesByUserId, courses, courseNameMap, enrollments, financials } = index;

    const classesByUser = new Map<string, string[]>();
    for (const en of enrollments) {
      const cName = courseNameMap.get(en.courseId);
      if (!cName) continue;
      const arr = classesByUser.get(en.userId) || [];
      if (!arr.includes(cName)) arr.push(cName);
      classesByUser.set(en.userId, arr);
    }

    const buildUserMatch = (u: User) => {
      const roles = rolesByUserId.get(u.id) || [];
      const classNames = classesByUser.get(u.id) || [];
      return {
        id: u.id,
        displayName: u.displayName,
        email: u.email,
        isActive: u.isActive,
        approvalStatus: u.approvalStatus,
        roles,
        courseCount: classNames.length,
        classNames,
      };
    };

    const students: ReturnType<typeof buildUserMatch>[] = [];
    const teachers: ReturnType<typeof buildUserMatch>[] = [];
    const parents: ReturnType<typeof buildUserMatch>[] = [];

    const wantStudents = scope === 'all' || scope === 'students';
    const wantTeachers = scope === 'all' || scope === 'teachers';
    const wantParents = scope === 'all' || scope === 'parents';

    if (wantStudents || wantTeachers || wantParents) {
      for (const u of users) {
        const roles = rolesByUserId.get(u.id) || [];
        const classNames = classesByUser.get(u.id) || [];
        const hit = this.matches(
          [u.displayName, u.email, u.approvalStatus, ...roles, ...classNames],
          needle,
        );
        if (!hit) continue;

        if (wantStudents && roles.includes(RoleName.STUDENT) && students.length < limit) {
          students.push(buildUserMatch(u));
        }
        if (
          wantTeachers &&
          (roles.includes(RoleName.TEACHER) || roles.includes(RoleName.CO_TEACHER)) &&
          teachers.length < limit
        ) {
          teachers.push(buildUserMatch(u));
        }
        if (wantParents && roles.includes(RoleName.GUARDIAN) && parents.length < limit) {
          parents.push(buildUserMatch(u));
        }
        if (
          (!wantStudents || students.length >= limit) &&
          (!wantTeachers || teachers.length >= limit) &&
          (!wantParents || parents.length >= limit)
        ) {
          break;
        }
      }
    }

    const classrooms: Array<{
      id: string;
      name: string;
      section: string | null;
      subject: string | null;
      classCode: string | null;
      status: string;
    }> = [];

    if (scope === 'all' || scope === 'classrooms' || scope === 'classes') {
      for (const c of courses) {
        if (classrooms.length >= limit) break;
        const revealedCode = decryptClassCode(c.classCodeEncrypted, c.id, c.classCode);
        if (!this.matches([c.name, c.section, c.subject, revealedCode, c.status], needle)) continue;
        classrooms.push({
          id: c.id,
          name: c.name,
          section: c.section,
          subject: c.subject,
          classCode: revealedCode,
          status: c.status,
        });
      }
    }

    const matchedFinancials: Array<{
      id: string;
      partyGroup: string;
      recordType: string;
      title: string;
      amount: number;
      currency: string;
      status: string;
      category: string | null;
      userName: string | null;
      referenceNumber: string | null;
      dueDate: Date | null;
      paidAt: Date | null;
    }> = [];

    if (scope === 'all' || scope === 'financials' || scope === 'finance') {
      for (const f of financials) {
        if (matchedFinancials.length >= limit) break;
        const resolvedGroup =
          f.partyGroup ||
          (f.recordType === 'STAFF_PAYROLL'
            ? 'TEACHER'
            : f.recordType === 'EXPENSE' || f.recordType === 'OTHER_INCOME'
              ? 'INSTITUTION_MANAGEMENT'
              : 'STUDENT');
        if (
          !this.matches(
            [
              f.title,
              f.description,
              f.userName,
              f.referenceNumber,
              f.category,
              resolvedGroup,
              f.recordType,
              f.status,
              f.amount,
              'INR',
            ],
            needle,
          )
        ) {
          continue;
        }
        matchedFinancials.push({
          id: f.id,
          partyGroup: resolvedGroup,
          recordType: f.recordType,
          title: f.title,
          amount: Number(f.amount || 0),
          currency: 'INR',
          status: f.status,
          category: f.category,
          userName: f.userName,
          referenceNumber: f.referenceNumber,
          dueDate: f.dueDate,
          paidAt: f.paidAt,
        });
      }
    }

    return {
      students,
      teachers,
      parents,
      classrooms,
      financials: matchedFinancials,
      totalMatches:
        students.length +
        teachers.length +
        parents.length +
        classrooms.length +
        matchedFinancials.length,
      latencyMs: Date.now() - start,
      cached,
    };
  }
}
