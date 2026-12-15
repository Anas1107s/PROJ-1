import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { Session } from '../../database/entities/session.entity';
import { AuditService } from '../audit/audit.service';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole) private readonly roleRepo: Repository<UserRole>,
    @Optional() @InjectRepository(Enrollment) private readonly enrollmentRepo?: Repository<Enrollment>,
    @Optional() @InjectRepository(Submission) private readonly submissionRepo?: Repository<Submission>,
    @Optional() @InjectRepository(ExamAttempt) private readonly attemptRepo?: Repository<ExamAttempt>,
    @Optional() @InjectRepository(Session) private readonly sessionRepo?: Repository<Session>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async getMe(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: { institution: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const roles = await this.roleRepo.find({
      where: { userId: user.id, institutionId: user.institutionId },
    });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      isActive: user.isActive,
      institutionId: user.institutionId,
      institutionName: user.institution?.name,
      roles: roles.map((r) => r.roleName),
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.userRepo.update(userId, {
      ...(dto.displayName != null ? { displayName: dto.displayName.trim() } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
    });
    return this.getMe(userId);
  }

  /**
   * Data portability export (profile, courses, submissions, grades, exam attempts).
   */
  async exportMyAcademicData(userId: string) {
    const profile = await this.getMe(userId);
    const enrollments = this.enrollmentRepo
      ? await this.enrollmentRepo.find({
          where: { userId },
          relations: { course: true },
        })
      : [];
    const submissions = this.submissionRepo
      ? await this.submissionRepo.find({
          where: { studentId: userId },
          relations: { assignment: true, grade: true },
        })
      : [];
    const examAttempts = this.attemptRepo
      ? await this.attemptRepo.find({
          where: { studentId: userId },
          relations: { exam: true },
        })
      : [];

    return {
      exportedAt: new Date().toISOString(),
      retentionPolicy: 'Academic & audit records are retained per institutional policy; personal session tokens expire within 7 days.',
      profile,
      courses: enrollments.map((e) => ({
        courseId: e.courseId,
        courseName: e.course?.name,
        role: e.role,
        enrolledAt: e.enrolledAt,
      })),
      submissions: submissions.map((s) => ({
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignment?.title,
        status: s.status,
        turnedInAt: s.turnedInAt,
        earnedPoints: s.grade?.earnedPoints ?? null,
        isExcused: s.grade?.isExcused ?? false,
      })),
      examAttempts: examAttempts.map((a) => ({
        examId: a.examId,
        examTitle: a.exam?.title,
        status: a.status,
        finalScore: a.finalScore,
        submittedAt: a.submittedAt,
      })),
    };
  }

  /**
   * Privacy deactivation & session revocation. Preserves anonymized academic/audit integrity.
   */
  async deleteMyAccount(userId: string, institutionId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const anonymizedEmail = `deleted+${userId.replace(/[^a-zA-Z0-9]/g, '')}@deleted.smartclass.local`;
    await this.userRepo.update(userId, {
      isActive: false,
      email: anonymizedEmail,
      displayName: `Deleted User (${userId.slice(0, 6)})`,
      phone: null,
      avatarUrl: null,
      passwordHash: null,
    });
    if (this.sessionRepo) {
      await this.sessionRepo.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
    }
    await this.auditService?.log({
      institutionId,
      actorId: userId,
      eventType: 'USER_ACCOUNT_DELETED',
      resourceType: 'user',
      resourceId: userId,
    });
    return { deactivated: true, sessionsRevoked: true };
  }
}
