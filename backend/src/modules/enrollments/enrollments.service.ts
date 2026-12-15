import {
  Injectable, NotFoundException, ForbiddenException,
  ConflictException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Invitation, InvitationStatus } from '../../database/entities/invitation.entity';
import { User } from '../../database/entities/user.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';

export class CreateInvitationDto {
  @IsOptional() @IsEmail() email?: string;
  @IsEnum(EnrollmentRole) role: EnrollmentRole;
}

export class AcceptInvitationDto {
  @IsString() token: string;
}

export class MuteMemberDto {
  @IsBoolean() isMuted: boolean;
}

export class BulkMuteDto {
  @IsArray() @IsUUID('4', { each: true }) studentIds: string[];
  @IsBoolean() isMuted: boolean;
}

export class AddDirectMemberDto {
  @IsEmail() email: string;
}

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Invitation) private readonly invitationRepo: Repository<Invitation>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole) private readonly userRoleRepo: Repository<UserRole>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
  ) {}

  async listMembers(courseId: string, user: AuthUser) {
    const members = await this.enrollmentRepo.find({
      where: { courseId },
      relations: { user: true },
      order: { enrolledAt: 'ASC' },
    });

    return {
      teachers: members
        .filter((m) => m.role === EnrollmentRole.TEACHER || m.role === EnrollmentRole.CO_TEACHER)
        .map((m) => ({
          userId: m.userId,
          displayName: m.user?.displayName,
          email: m.user?.email,
          avatarUrl: m.user?.avatarUrl,
          role: m.role,
          enrolledAt: m.enrolledAt,
        })),
      students: members
        .filter((m) => m.role === EnrollmentRole.STUDENT)
        .map((m) => ({
          userId: m.userId,
          displayName: m.user?.displayName,
          email: m.user?.email,
          avatarUrl: m.user?.avatarUrl,
          role: m.role,
          isMuted: m.isMuted,
          enrolledAt: m.enrolledAt,
        })),
    };
  }

  async createInvitation(courseId: string, user: AuthUser, dto: CreateInvitationDto) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isPrimaryOrAdmin = course.ownerId === user.id || user.roles.includes(RoleName.ADMIN);
    const isCoTeacher = enrollment?.role === EnrollmentRole.CO_TEACHER;

    if (!isPrimaryOrAdmin && !isCoTeacher) {
      throw new ForbiddenException('Only teachers can invite members');
    }

    // Co-teachers cannot invite other teachers/co-teachers (primary teacher restriction)
    if (!isPrimaryOrAdmin && dto.role !== EnrollmentRole.STUDENT) {
      throw new ForbiddenException('Only primary teacher or admin can invite co-teachers');
    }

    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = this.invitationRepo.create({
      courseId,
      inviterId: user.id,
      email: dto.email?.toLowerCase().trim() ?? null,
      token,
      role: dto.role === EnrollmentRole.TEACHER ? EnrollmentRole.CO_TEACHER : dto.role,
      status: InvitationStatus.PENDING,
      expiresAt,
    });
    await this.invitationRepo.save(invitation);

    await this.firestoreDataset?.upsertEnrollment(user.institutionId, invitation.courseId, {
      courseId: invitation.courseId,
      userId: user.id,
      role: invitation.role,
      isMuted: false,
    });

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_INVITATION_CREATED',
      resourceType: 'invitation',
      resourceId: invitation.id,
      details: { courseId, email: dto.email, role: invitation.role },
    });

    return invitation;
  }

  async listPendingInvitations(courseId: string) {
    return this.invitationRepo.find({
      where: { courseId, status: InvitationStatus.PENDING },
      order: { createdAt: 'DESC' },
    });
  }

  async listMyInvitations(user: AuthUser) {
    return this.invitationRepo.find({
      where: { email: user.email.toLowerCase(), status: InvitationStatus.PENDING },
      relations: { course: true, inviter: true },
      order: { createdAt: 'DESC' },
    });
  }

  async acceptInvitation(token: string, user: AuthUser) {
    const invitation = await this.invitationRepo.findOne({
      where: { token, status: InvitationStatus.PENDING },
      relations: { course: true },
    });
    if (!invitation) throw new NotFoundException('Invitation not found or already used');
    if (invitation.expiresAt < new Date()) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);
      throw new BadRequestException('Invitation has expired');
    }
    if (invitation.course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cannot accept invitation from another institution');
    }
    if (invitation.course.status !== ClassStatus.ACTIVE) {
      throw new BadRequestException('Class is no longer active');
    }
    if (invitation.email && invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException('This invitation was issued for a different email address');
    }

    const existing = await this.enrollmentRepo.findOne({
      where: { courseId: invitation.courseId, userId: user.id },
    });
    if (existing) {
      throw new ConflictException('Already enrolled in this class');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(
        manager.create(Enrollment, {
          courseId: invitation.courseId,
          userId: user.id,
          role: invitation.role,
        }),
      );
      if (invitation.role === EnrollmentRole.CO_TEACHER) {
        const hasTeacherRole = await manager.findOne(UserRole, {
          where: { userId: user.id, institutionId: user.institutionId, roleName: RoleName.CO_TEACHER },
        });
        if (!hasTeacherRole) {
          await manager.save(
            manager.create(UserRole, {
              userId: user.id,
              institutionId: user.institutionId,
              roleName: RoleName.CO_TEACHER,
              grantedBy: invitation.inviterId,
            }),
          );
        }
      }
      invitation.status = InvitationStatus.ACCEPTED;
      invitation.respondedAt = new Date();
      await manager.save(invitation);
    });

    await this.firestoreDataset?.upsertEnrollment(user.institutionId, invitation.courseId, {
      courseId: invitation.courseId,
      userId: user.id,
      role: invitation.role,
      isMuted: false,
    });

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_INVITATION_ACCEPTED',
      resourceType: 'course',
      resourceId: invitation.courseId,
    });

    return { courseId: invitation.courseId, role: invitation.role };
  }

  async declineInvitation(invitationId: string, user: AuthUser) {
    const inv = await this.invitationRepo.findOne({ where: { id: invitationId } });
    if (!inv) throw new NotFoundException('Invitation not found');
    if (inv.email && inv.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException('Not your invitation');
    }
    inv.status = InvitationStatus.DECLINED;
    inv.respondedAt = new Date();
    await this.invitationRepo.save(inv);
    return { declined: true };
  }

  async muteMember(courseId: string, targetUserId: string, user: AuthUser, isMuted: boolean) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');

    const actorEnrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      actorEnrollment?.role === EnrollmentRole.TEACHER ||
      actorEnrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (!isTeacher) throw new ForbiddenException('Only teachers can mute students');

    const target = await this.enrollmentRepo.findOne({ where: { courseId, userId: targetUserId } });
    if (!target) throw new NotFoundException('Member not found in class');
    if (target.role !== EnrollmentRole.STUDENT) {
      throw new BadRequestException('Cannot mute teachers');
    }

    target.isMuted = isMuted;
    await this.enrollmentRepo.save(target);

    await this.firestoreDataset?.upsertEnrollment(user.institutionId, courseId, target);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: isMuted ? 'STUDENT_MUTED' : 'STUDENT_UNMUTED',
      resourceType: 'enrollment',
      resourceId: target.id,
      details: { courseId, targetUserId },
    });

    return { userId: targetUserId, isMuted };
  }

  async removeMember(courseId: string, targetUserId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');

    if (targetUserId === course.ownerId) {
      throw new BadRequestException('Cannot remove the primary teacher from their class');
    }

    const actorEnrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isPrimaryOrAdmin = course.ownerId === user.id || user.roles.includes(RoleName.ADMIN);
    const isCoTeacher = actorEnrollment?.role === EnrollmentRole.CO_TEACHER;
    const isSelfLeave = targetUserId === user.id;

    const target = await this.enrollmentRepo.findOne({ where: { courseId, userId: targetUserId } });
    if (!target) throw new NotFoundException('Member not found');

    if (!isPrimaryOrAdmin && !isSelfLeave) {
      if (!isCoTeacher || target.role !== EnrollmentRole.STUDENT) {
        throw new ForbiddenException('Insufficient permission to remove this member');
      }
    }

    await this.enrollmentRepo.remove(target);
    await this.firestoreDataset?.deleteEnrollment(user.institutionId, courseId, targetUserId);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_MEMBER_REMOVED',
      resourceType: 'course',
      resourceId: courseId,
      details: { targetUserId },
    });

    return { removed: true };
  }

  async bulkMuteMembers(courseId: string, user: AuthUser, dto: BulkMuteDto) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const actorEnrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      actorEnrollment?.role === EnrollmentRole.TEACHER ||
      actorEnrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);
    if (!isTeacher) throw new ForbiddenException('Only teachers can bulk-mute students');

    let updated = 0;
    for (const sid of dto.studentIds || []) {
      const target = await this.enrollmentRepo.findOne({
        where: { courseId, userId: sid, role: EnrollmentRole.STUDENT },
      });
      if (target) {
        target.isMuted = dto.isMuted;
        await this.enrollmentRepo.save(target);
        await this.firestoreDataset?.upsertEnrollment(user.institutionId, courseId, target);
        updated++;
      }
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: dto.isMuted ? 'BULK_STUDENTS_MUTED' : 'BULK_STUDENTS_UNMUTED',
      resourceType: 'course',
      resourceId: courseId,
      details: { count: updated },
    });
    return { updated, isMuted: dto.isMuted };
  }

  /**
   * Section 3: Teacher directly adds a verified institution student to an assigned classroom
   * when permitted (`classrooms.members.add`).
   */
  async addStudentDirect(courseId: string, user: AuthUser, emailInput: string) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    const myEnrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      user.roles.includes(RoleName.ADMIN) ||
      myEnrollment?.role === EnrollmentRole.TEACHER ||
      myEnrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) {
      throw new ForbiddenException('Only assigned classroom teachers can add students');
    }

    const cleanEmail = emailInput.trim().toLowerCase();
    const targetUser = await this.userRepo.findOne({
      where: { email: cleanEmail, institutionId: user.institutionId },
    });
    if (!targetUser) {
      throw new NotFoundException('Student not found in your institution');
    }

    const existing = await this.enrollmentRepo.findOne({
      where: { courseId, userId: targetUser.id },
    });
    if (existing) {
      throw new ConflictException('User is already enrolled in this classroom');
    }

    const created = await this.enrollmentRepo.save(
      this.enrollmentRepo.create({
        courseId,
        userId: targetUser.id,
        role: EnrollmentRole.STUDENT,
      }),
    );

    await this.firestoreDataset?.upsertEnrollment(user.institutionId, courseId, created);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'TEACHER_ADDED_STUDENT_DIRECT',
      resourceType: 'course',
      resourceId: courseId,
      details: { studentId: targetUser.id, email: targetUser.email },
    });

    return {
      enrolled: true,
      courseId,
      userId: targetUser.id,
      displayName: targetUser.displayName,
      email: targetUser.email,
    };
  }
}
