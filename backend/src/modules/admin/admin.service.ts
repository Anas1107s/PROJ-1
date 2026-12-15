import {
  Injectable, NotFoundException, ConflictException, BadRequestException, ForbiddenException, Optional
} from '@nestjs/common';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { User } from '../../database/entities/user.entity';
import { UserRole, RoleName } from '../../database/entities/user-role.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Department } from '../../database/entities/department.entity';
import { Session } from '../../database/entities/session.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { AuditService } from '../audit/audit.service';

export class CreateInstitutionUserDto {
  @IsEmail() email: string;
  @IsString() @MinLength(10) @MaxLength(128) password: string;
  @IsString() @MinLength(2) @MaxLength(255) displayName: string;
  @IsEnum(RoleName) role: RoleName;
}

export class AssignRoleDto {
  @IsEnum(RoleName) role: RoleName;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole) private readonly roleRepo: Repository<UserRole>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Department) private readonly deptRepo: Repository<Department>,
    @InjectRepository(Session) private readonly sessionRepo: Repository<Session>,
    @InjectRepository(AuditEvent) private readonly auditRepo: Repository<AuditEvent>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
  ) {}

  async listUsers(
    institutionId: string,
    search?: string,
    limit = 50,
    offset = 0,
    roleFilter?: string,
    approvalStatus?: string,
  ) {
    const qb = this.userRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.userRoles', 'ur')
      .where('u.institutionId = :institutionId', { institutionId })
      .orderBy('u.createdAt', 'DESC');

    if (search) {
      qb.andWhere('(u.email ILIKE :q OR u.displayName ILIKE :q)', { q: `%${search}%` });
    }
    if (approvalStatus && approvalStatus !== 'ALL') {
      qb.andWhere('u.approvalStatus = :approvalStatus', { approvalStatus });
    }

    const [items, total] = await qb.take(Math.min(limit, 100)).skip(offset).getManyAndCount();
    const mapped = items
      .map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        phone: u.phone ?? null,
        isActive: u.isActive,
        approvalStatus: u.approvalStatus ?? 'APPROVED',
        isMessagingRestricted: Boolean(u.isMessagingRestricted),
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        roles: u.userRoles?.map((r) => r.roleName) ?? [],
      }))
      .filter((u) => !roleFilter || roleFilter === 'ALL' || u.roles.includes(roleFilter as RoleName));

    return {
      items: mapped,
      total: roleFilter && roleFilter !== 'ALL' ? mapped.length : total,
      limit,
      offset,
    };
  }

  async createUser(institutionId: string, adminId: string, dto: CreateInstitutionUserDto) {
    if (dto.role === RoleName.PLATFORM_SUPER_ADMIN) {
      const callerSuperAdmin = await this.roleRepo.findOne({
        where: { userId: adminId, roleName: RoleName.PLATFORM_SUPER_ADMIN },
      });
      if (!callerSuperAdmin) {
        throw new ForbiddenException('Only Platform Super Admin can provision a Platform Super Admin');
      }
    }

    const email = dto.email.toLowerCase().trim();
    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing) throw new ConflictException('Email already exists');

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.dataSource.transaction(async (manager) => {
      const user = manager.create(User, {
        institutionId,
        email,
        passwordHash,
        displayName: dto.displayName.trim(),
        isActive: true,
        isVerified: true,
        approvalStatus: 'APPROVED',
      });
      await manager.save(user);

      const ur = manager.create(UserRole, {
        userId: user.id,
        institutionId,
        roleName: dto.role,
        grantedBy: adminId,
      });
      await manager.save(ur);
      return user;
    });

    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_USER_CREATED',
      resourceType: 'user',
      resourceId: created.id,
      details: { email, role: dto.role },
    });

    return {
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      roles: [dto.role],
    };
  }

  async assignRole(institutionId: string, adminId: string, targetUserId: string, role: RoleName) {
    if (targetUserId === adminId) {
      throw new ForbiddenException('Privilege escalation denied: cannot assign roles to yourself');
    }
    if (role === RoleName.PLATFORM_SUPER_ADMIN) {
      const callerSuperAdmin = await this.roleRepo.findOne({
        where: { userId: adminId, roleName: RoleName.PLATFORM_SUPER_ADMIN },
      });
      if (!callerSuperAdmin) {
        throw new ForbiddenException('Privilege escalation denied: only Platform Super Admin can grant Platform Super Admin');
      }
    }

    const target = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!target) throw new NotFoundException('User not found in institution');

    const existing = await this.roleRepo.findOne({
      where: { userId: targetUserId, institutionId, roleName: role },
    });
    if (!existing) {
      await this.roleRepo.save(
        this.roleRepo.create({ userId: targetUserId, institutionId, roleName: role, grantedBy: adminId }),
      );
    }

    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: 'ROLE_GRANTED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { role },
    });

    return { assigned: true, userId: targetUserId, role };
  }

  async revokeRole(institutionId: string, adminId: string, targetUserId: string, role: RoleName) {
    if (targetUserId === adminId && (role === RoleName.ADMIN || role === RoleName.PLATFORM_SUPER_ADMIN)) {
      throw new BadRequestException('Cannot revoke your own administrative role');
    }
    if (role === RoleName.PLATFORM_SUPER_ADMIN) {
      const callerSuperAdmin = await this.roleRepo.findOne({
        where: { userId: adminId, roleName: RoleName.PLATFORM_SUPER_ADMIN },
      });
      if (!callerSuperAdmin) {
        throw new ForbiddenException('Privilege escalation denied: only Platform Super Admin can revoke Platform Super Admin');
      }
    }
    const target = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!target) throw new NotFoundException('User not found in institution');

    await this.roleRepo.delete({ userId: targetUserId, institutionId, roleName: role });
    await this.sessionRepo.update(
      { userId: targetUserId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: 'ROLE_REVOKED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { role },
    });
    return { revoked: true };
  }

  async setUserActive(institutionId: string, adminId: string, targetUserId: string, isActive: boolean) {
    if (targetUserId === adminId && !isActive) {
      throw new BadRequestException('Cannot suspend your own account');
    }
    const target = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!target) throw new NotFoundException('User not found in institution');

    target.isActive = isActive;
    await this.userRepo.save(target);

    if (!isActive) {
      await this.sessionRepo.update(
        { userId: targetUserId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    }

    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: isActive ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
      resourceType: 'user',
      resourceId: targetUserId,
    });
    return { userId: targetUserId, isActive };
  }

  async getDashboard(institutionId: string) {
    const [totalUsers, activeUsers, totalCourses, activeCourses, totalDepartments, recentSecurityEvents] =
      await Promise.all([
        this.userRepo.count({ where: { institutionId } }),
        this.userRepo.count({ where: { institutionId, isActive: true } }),
        this.courseRepo.count({ where: { institutionId } }),
        this.courseRepo.count({ where: { institutionId, status: ClassStatus.ACTIVE } }),
        this.deptRepo.count({ where: { institutionId } }),
        this.auditRepo.find({
          where: { institutionId },
          order: { createdAt: 'DESC' },
          take: 15,
        }),
      ]);

    return {
      totalUsers,
      activeUsers,
      suspendedUsers: totalUsers - activeUsers,
      totalCourses,
      activeCourses,
      totalDepartments,
      recentSecurityEvents,
    };
  }

  async syncToFirestore(institutionId: string, adminId: string) {
    if (!this.firestoreDataset) {
      throw new BadRequestException('Firestore dataset service unavailable');
    }
    const result = await this.firestoreDataset.backupInstitutionToFirestore(institutionId, this.dataSource);
    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: 'FIRESTORE_BACKUP_SYNC',
      resourceType: 'institution',
      resourceId: institutionId,
      details: result.counts,
    });
    return result;
  }

  async restoreFromFirestore(institutionId: string, adminId: string) {
    if (!this.firestoreDataset) {
      throw new BadRequestException('Firestore dataset service unavailable');
    }
    const result = await this.firestoreDataset.restoreInstitutionFromFirestore(institutionId, this.dataSource);
    await this.auditService.log({
      institutionId,
      actorId: adminId,
      eventType: 'FIRESTORE_RESTORE_EXECUTED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: result.counts,
    });
    return result;
  }
}
