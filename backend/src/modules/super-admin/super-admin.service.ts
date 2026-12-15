import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, MoreThanOrEqual, Repository } from 'typeorm';
import * as argon2 from 'argon2';
import {
  Institution,
  InstitutionStatus,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../database/entities/institution.entity';
import {
  InstitutionRegistrationMode,
  PlatformSetting,
} from '../../database/entities/platform-setting.entity';
import { User } from '../../database/entities/user.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Session } from '../../database/entities/session.entity';
import { MfaCredential } from '../../database/entities/mfa-credential.entity';
import { FileObject, FileStatus } from '../../database/entities/file-object.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { validateAndNormalizeEmail } from '../../common/config/security-config.util';
import {
  CreatePlatformInstitutionDto,
  CreateSuperAdminAccountDto,
  ProvisionInstitutionAdminDto,
  UpdatePlatformInstitutionDto,
  UpdatePlatformSettingsDto,
} from './dto/super-admin.dto';

@Injectable()
export class SuperAdminService implements OnModuleInit {
  private readonly logger = new Logger(SuperAdminService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Institution)
    private readonly instRepo: Repository<Institution>,
    @InjectRepository(PlatformSetting)
    private readonly settingRepo: Repository<PlatformSetting>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole)
    private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(Course)
    private readonly courseRepo: Repository<Course>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(MfaCredential)
    private readonly mfaRepo: Repository<MfaCredential>,
    @InjectRepository(FileObject)
    private readonly fileRepo: Repository<FileObject>,
    @InjectRepository(AuditEvent)
    private readonly auditRepo: Repository<AuditEvent>,
    @Optional()
    private readonly auditService?: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultSettings();
    } catch (err) {
      this.logger.warn(`Platform settings seed deferred: ${(err as Error).message}`);
    }
  }

  async ensureDefaultSettings(): Promise<PlatformSetting> {
    let existing = await this.settingRepo.findOne({ where: { key: 'global' } });
    if (!existing) {
      existing = await this.settingRepo.save(
        this.settingRepo.create({
          key: 'global',
          platformName: 'SmartClass Global Platform',
          supportEmail: 'support@smartclass.edu',
          maintenanceMode: false,
          allowUserSelfRegistration: true,
          requireEmailVerification: true,
          defaultUserRole: 'STUDENT',
          enforceMfaForAdmins: false,
          minPasswordLength: 10,
          sessionTimeoutMinutes: 10080,
          maxLoginAttempts: 10,
          emailNotificationsEnabled: true,
          pushNotificationsEnabled: true,
          institutionRegistrationMode: InstitutionRegistrationMode.OPEN,
          defaultTrialDays: 14,
          defaultSubscriptionPlan: SubscriptionPlan.STANDARD,
          paidSubscriptionsEnabled: false,
          billingCurrency: 'USD',
          extraConfig: {},
        }),
      );
    }
    return existing;
  }

  /**
   * 1. Platform Super Admin Dashboard — real PostgreSQL telemetry across all institutions.
   */
  async getDashboard() {
    const institutions = await this.instRepo.find();
    const totalInstitutions = institutions.length;
    const activeInstitutions = institutions.filter((i) => i.status === InstitutionStatus.ACTIVE && i.isActive).length;
    const pendingInstitutions = institutions.filter((i) => i.status === InstitutionStatus.PENDING).length;
    const suspendedInstitutions = institutions.filter((i) => i.status === InstitutionStatus.SUSPENDED).length;
    const deactivatedInstitutions = institutions.filter((i) => i.status === InstitutionStatus.DEACTIVATED).length;
    const rejectedInstitutions = institutions.filter((i) => i.status === InstitutionStatus.REJECTED).length;

    const totalUsers = await this.userRepo.count();
    const allUserRoles = await this.userRoleRepo.find();

    const distinctByRole = (targets: RoleName[]) =>
      new Set(allUserRoles.filter((ur) => targets.includes(ur.roleName)).map((ur) => ur.userId)).size;

    const totalTeachers = distinctByRole([RoleName.TEACHER, RoleName.CO_TEACHER]);
    const totalStudents = distinctByRole([RoleName.STUDENT]);
    const totalParents = distinctByRole([RoleName.GUARDIAN]);
    const totalAdmins = distinctByRole([RoleName.ADMIN]);
    const totalSuperAdmins = distinctByRole([RoleName.PLATFORM_SUPER_ADMIN]);

    const totalClassrooms = await this.courseRepo.count();
    const activeClassrooms = await this.courseRepo.count({
      where: { status: ClassStatus.ACTIVE },
    });

    const now = Date.now();
    const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const activeSessions24h = await this.sessionRepo.count({
      where: { revokedAt: IsNull(), createdAt: MoreThanOrEqual(oneDayAgo) },
    });
    const activeUsersLast7d = await this.userRepo.count({
      where: { lastLoginAt: MoreThanOrEqual(sevenDaysAgo) },
    });
    const totalStorageFiles = await this.fileRepo.count({
      where: { status: FileStatus.AVAILABLE },
    });
    const newInstitutionsLast30d = institutions.filter(
      (i) => i.createdAt && new Date(i.createdAt) >= thirtyDaysAgo,
    ).length;
    const auditEventsLast24h = await this.auditRepo.count({
      where: { createdAt: MoreThanOrEqual(oneDayAgo) },
    });

    const recentAudit = await this.auditRepo.find({
      order: { createdAt: 'DESC' },
      take: 25,
    });
    const instNameMap = new Map(institutions.map((i) => [i.id, i.name]));

    return {
      totalInstitutions,
      activeInstitutions,
      pendingInstitutions,
      suspendedInstitutions,
      deactivatedInstitutions,
      rejectedInstitutions,
      totalUsers,
      totalTeachers,
      totalStudents,
      totalParents,
      totalAdmins,
      totalSuperAdmins,
      totalClassrooms,
      activeClassrooms,
      platformUsage: {
        activeSessions24h,
        activeUsersLast7d,
        totalStorageFiles,
        newInstitutionsLast30d,
        auditEventsLast24h,
      },
      recentActivities: recentAudit.map((ev) => ({
        id: ev.id,
        institutionId: ev.institutionId,
        institutionName: instNameMap.get(ev.institutionId) || 'Platform',
        actorEmail: ev.actorEmail || 'System',
        eventType: ev.eventType,
        resourceType: ev.resourceType,
        resourceId: ev.resourceId,
        details: ev.details,
        createdAt: ev.createdAt,
      })),
    };
  }

  /**
   * 2. Institution Management (Directory + Search/Filtering)
   */
  async listInstitutions(params: {
    search?: string;
    status?: string;
    plan?: string;
  }) {
    const institutions = await this.instRepo.find({
      order: { createdAt: 'DESC' },
    });
    const users = await this.userRepo.find({
      select: { id: true, institutionId: true, isActive: true },
    });
    const userRoles = await this.userRoleRepo.find();
    const courses = await this.courseRepo.find({
      select: { id: true, institutionId: true, status: true },
    });

    const searchTerm = params.search?.trim().toLowerCase();
    const statusFilter = params.status?.trim().toUpperCase();
    const planFilter = params.plan?.trim().toUpperCase();

    const filtered = institutions.filter((inst) => {
      if (statusFilter && statusFilter !== 'ALL' && inst.status !== statusFilter) {
        return false;
      }
      if (planFilter && planFilter !== 'ALL' && inst.subscriptionPlan !== planFilter) {
        return false;
      }
      if (searchTerm) {
        const hay = `${inst.name} ${inst.slug} ${inst.domain || ''} ${inst.contactEmail || ''}`.toLowerCase();
        if (!hay.includes(searchTerm)) return false;
      }
      return true;
    });

    const items = filtered.map((inst) => {
      const instUsers = users.filter((u) => u.institutionId === inst.id);
      const instRoles = userRoles.filter((ur) => ur.institutionId === inst.id);
      const instCourses = courses.filter((c) => c.institutionId === inst.id);

      const distinctRoleCount = (roleNames: RoleName[]) =>
        new Set(instRoles.filter((r) => roleNames.includes(r.roleName)).map((r) => r.userId)).size;

      return {
        id: inst.id,
        name: inst.name,
        slug: inst.slug,
        domain: inst.domain,
        contactEmail: inst.contactEmail,
        status: inst.status,
        isActive: inst.isActive,
        subscriptionPlan: inst.subscriptionPlan,
        subscriptionStatus: inst.subscriptionStatus,
        maxUsers: inst.maxUsers,
        maxClassrooms: inst.maxClassrooms,
        rejectionReason: inst.rejectionReason,
        suspendedReason: inst.suspendedReason,
        createdAt: inst.createdAt,
        updatedAt: inst.updatedAt,
        stats: {
          userCount: instUsers.length,
          activeUsersCount: instUsers.filter((u) => u.isActive).length,
          adminCount: distinctRoleCount([RoleName.ADMIN]),
          teacherCount: distinctRoleCount([RoleName.TEACHER, RoleName.CO_TEACHER]),
          studentCount: distinctRoleCount([RoleName.STUDENT]),
          parentCount: distinctRoleCount([RoleName.GUARDIAN]),
          classroomCount: instCourses.length,
          activeClassroomCount: instCourses.filter((c) => c.status === ClassStatus.ACTIVE).length,
        },
      };
    });

    return { items, total: items.length };
  }

  async createInstitution(
    actor: AuthUser,
    dto: CreatePlatformInstitutionDto,
    ipAddress?: string | null,
  ) {
    const cleanSlug = dto.slug.trim().toLowerCase();
    const existingSlug = await this.instRepo.findOne({ where: { slug: cleanSlug } });
    if (existingSlug) {
      throw new ConflictException(`Institution slug "${cleanSlug}" already exists`);
    }

    let initialAdminEmail: string | null = null;
    if (dto.initialAdminEmail) {
      initialAdminEmail = validateAndNormalizeEmail(dto.initialAdminEmail);
      const existingUser = await this.userRepo.findOne({ where: { email: initialAdminEmail } });
      if (existingUser) {
        throw new ConflictException(`User email "${initialAdminEmail}" already exists`);
      }
      if (!dto.initialAdminPassword) {
        throw new BadRequestException('Initial admin password is required when provisioning an initial admin');
      }
    }

    const settings = await this.ensureDefaultSettings();
    const passwordHash = dto.initialAdminPassword
      ? await argon2.hash(dto.initialAdminPassword, { type: argon2.argon2id })
      : null;

    const result = await this.dataSource.transaction(async (manager) => {
      const inst = manager.create(Institution, {
        name: dto.name.trim(),
        slug: cleanSlug,
        domain: dto.domain?.trim() || undefined,
        contactEmail: dto.contactEmail?.trim().toLowerCase() || initialAdminEmail || null,
        status: InstitutionStatus.ACTIVE,
        isActive: true,
        subscriptionPlan:
          dto.subscriptionPlan ||
          (settings.defaultSubscriptionPlan as SubscriptionPlan) ||
          SubscriptionPlan.STANDARD,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        maxUsers: dto.maxUsers ?? 500,
        maxClassrooms: dto.maxClassrooms ?? 100,
        approvedAt: new Date(),
        approvedBy: actor.id,
        settings: { allowSelfRegistration: settings.allowUserSelfRegistration },
      });
      await manager.save(inst);

      let adminSummary: { id: string; email: string; displayName: string } | null = null;
      if (initialAdminEmail && passwordHash) {
        const adminUser = manager.create(User, {
          institutionId: inst.id,
          email: initialAdminEmail,
          passwordHash,
          displayName: dto.initialAdminName?.trim() || 'School Administrator',
          isActive: true,
          isVerified: true,
        });
        await manager.save(adminUser);

        const role = manager.create(UserRole, {
          userId: adminUser.id,
          institutionId: inst.id,
          roleName: RoleName.ADMIN,
          grantedBy: actor.id,
        });
        await manager.save(role);

        adminSummary = {
          id: adminUser.id,
          email: adminUser.email,
          displayName: adminUser.displayName,
        };
      }

      return { institution: inst, initialAdmin: adminSummary };
    });

    await this.safeAuditLog({
      institutionId: result.institution.id,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_INSTITUTION_CREATED',
      resourceType: 'institution',
      resourceId: result.institution.id,
      details: {
        name: result.institution.name,
        slug: result.institution.slug,
        plan: result.institution.subscriptionPlan,
        initialAdminEmail,
      },
      ipAddress,
    });

    return result;
  }

  async getInstitutionDetail(institutionId: string) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) {
      throw new NotFoundException('Institution not found');
    }

    const instUsers = await this.userRepo.find({
      where: { institutionId },
      select: {
        id: true,
        email: true,
        displayName: true,
        isActive: true,
        isVerified: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    const instRoles = await this.userRoleRepo.find({ where: { institutionId } });
    const instCourses = await this.courseRepo.find({
      where: { institutionId },
      select: { id: true, status: true },
    });
    const recentAudits = await this.auditRepo.find({
      where: { institutionId },
      order: { createdAt: 'DESC' },
      take: 15,
    });

    const rolesByUser = new Map<string, RoleName[]>();
    for (const ur of instRoles) {
      const list = rolesByUser.get(ur.userId) || [];
      list.push(ur.roleName);
      rolesByUser.set(ur.userId, list);
    }

    const administrators = instUsers
      .filter((u) => (rolesByUser.get(u.id) || []).includes(RoleName.ADMIN))
      .map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        isActive: u.isActive,
        isVerified: u.isVerified,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        roles: rolesByUser.get(u.id) || [],
      }));

    const distinctCount = (targets: RoleName[]) =>
      new Set(instRoles.filter((r) => targets.includes(r.roleName)).map((r) => r.userId)).size;

    return {
      institution: {
        id: inst.id,
        name: inst.name,
        slug: inst.slug,
        domain: inst.domain,
        contactEmail: inst.contactEmail,
        status: inst.status,
        isActive: inst.isActive,
        subscriptionPlan: inst.subscriptionPlan,
        subscriptionStatus: inst.subscriptionStatus,
        maxUsers: inst.maxUsers,
        maxClassrooms: inst.maxClassrooms,
        rejectionReason: inst.rejectionReason,
        suspendedReason: inst.suspendedReason,
        approvedAt: inst.approvedAt,
        suspendedAt: inst.suspendedAt,
        settings: inst.settings,
        createdAt: inst.createdAt,
        updatedAt: inst.updatedAt,
      },
      stats: {
        totalUsers: instUsers.length,
        activeUsers: instUsers.filter((u) => u.isActive).length,
        adminCount: administrators.length,
        teacherCount: distinctCount([RoleName.TEACHER, RoleName.CO_TEACHER]),
        studentCount: distinctCount([RoleName.STUDENT]),
        parentCount: distinctCount([RoleName.GUARDIAN]),
        totalClassrooms: instCourses.length,
        activeClassrooms: instCourses.filter((c) => c.status === ClassStatus.ACTIVE).length,
      },
      administrators,
      recentActivities: recentAudits.map((a) => ({
        id: a.id,
        actorEmail: a.actorEmail || 'System',
        eventType: a.eventType,
        resourceType: a.resourceType,
        createdAt: a.createdAt,
      })),
    };
  }

  async updateInstitution(
    actor: AuthUser,
    institutionId: string,
    dto: UpdatePlatformInstitutionDto,
    ipAddress?: string | null,
  ) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) {
      throw new NotFoundException('Institution not found');
    }

    if (dto.name !== undefined) inst.name = dto.name.trim();
    if (dto.domain !== undefined) inst.domain = dto.domain.trim();
    if (dto.contactEmail !== undefined) inst.contactEmail = validateAndNormalizeEmail(dto.contactEmail);
    if (dto.subscriptionPlan !== undefined) inst.subscriptionPlan = dto.subscriptionPlan;
    if (dto.subscriptionStatus !== undefined) inst.subscriptionStatus = dto.subscriptionStatus;
    if (dto.maxUsers !== undefined) inst.maxUsers = dto.maxUsers;
    if (dto.maxClassrooms !== undefined) inst.maxClassrooms = dto.maxClassrooms;
    if (dto.settings !== undefined) inst.settings = { ...inst.settings, ...dto.settings };

    const saved = await this.instRepo.save(inst);

    await this.safeAuditLog({
      institutionId: saved.id,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_INSTITUTION_UPDATED',
      resourceType: 'institution',
      resourceId: saved.id,
      details: dto as Record<string, any>,
      ipAddress,
    });

    return saved;
  }

  async transitionInstitutionStatus(
    actor: AuthUser,
    institutionId: string,
    targetStatus: InstitutionStatus,
    eventType: string,
    reason?: string,
    ipAddress?: string | null,
  ) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) {
      throw new NotFoundException('Institution not found');
    }

    inst.status = targetStatus;
    inst.isActive = targetStatus === InstitutionStatus.ACTIVE;

    if (targetStatus === InstitutionStatus.ACTIVE) {
      inst.approvedAt = inst.approvedAt || new Date();
      inst.approvedBy = inst.approvedBy || actor.id;
      inst.rejectionReason = null;
      inst.suspendedReason = null;
      inst.suspendedAt = null;
    } else if (targetStatus === InstitutionStatus.REJECTED) {
      inst.rejectionReason = reason?.trim() || 'Rejected by Platform Super Admin';
    } else if (targetStatus === InstitutionStatus.SUSPENDED) {
      inst.suspendedAt = new Date();
      inst.suspendedReason = reason?.trim() || 'Suspended by Platform Super Admin';
    } else if (targetStatus === InstitutionStatus.DEACTIVATED) {
      inst.suspendedReason = reason?.trim() || 'Deactivated by Platform Super Admin';
    }

    const saved = await this.instRepo.save(inst);

    // Revoke active user sessions in suspended/rejected/deactivated institution
    if (!saved.isActive) {
      await this.revokeSessionsForInstitution(institutionId);
    }

    await this.safeAuditLog({
      institutionId: saved.id,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType,
      resourceType: 'institution',
      resourceId: saved.id,
      details: {
        status: targetStatus,
        isActive: saved.isActive,
        reason: reason || null,
      },
      ipAddress,
    });

    return saved;
  }

  private async revokeSessionsForInstitution(institutionId: string): Promise<void> {
    const instUsers = await this.userRepo.find({
      where: { institutionId },
      select: { id: true },
    });
    const userIds = instUsers.map((u) => u.id);
    if (userIds.length === 0) return;

    // Preserve active sessions for PLATFORM_SUPER_ADMIN users even if an institution is suspended
    const superAdminRoles = await this.userRoleRepo.find({
      where: { userId: In(userIds), roleName: RoleName.PLATFORM_SUPER_ADMIN },
    });
    const superAdminIds = new Set(superAdminRoles.map((r) => r.userId));
    const targetIds = userIds.filter((id) => !superAdminIds.has(id));
    if (targetIds.length === 0) return;

    await this.sessionRepo.update(
      { userId: In(targetIds), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async provisionInstitutionAdmin(
    actor: AuthUser,
    institutionId: string,
    dto: ProvisionInstitutionAdminDto,
    ipAddress?: string | null,
  ) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) {
      throw new NotFoundException('Institution not found');
    }

    const email = validateAndNormalizeEmail(dto.email);
    const existing = await this.userRepo.findOne({ where: { email } });

    if (existing) {
      if (existing.institutionId !== institutionId) {
        throw new ConflictException(
          'User belongs to a different institution; use a dedicated school administrator email',
        );
      }

      const alreadyAdmin = await this.userRoleRepo.findOne({
        where: { userId: existing.id, institutionId, roleName: RoleName.ADMIN },
      });
      if (!alreadyAdmin) {
        await this.userRoleRepo.save(
          this.userRoleRepo.create({
            userId: existing.id,
            institutionId,
            roleName: RoleName.ADMIN,
            grantedBy: actor.id,
          }),
        );
      }

      await this.safeAuditLog({
        institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'SUPER_ADMIN_ADMIN_PROVISIONED',
        resourceType: 'user',
        resourceId: existing.id,
        details: { email: existing.email, promotedExisting: true },
        ipAddress,
      });

      return {
        id: existing.id,
        email: existing.email,
        displayName: existing.displayName,
        institutionId,
        role: RoleName.ADMIN,
      };
    }

    if (!dto.password) {
      throw new BadRequestException('Password is required when creating a new School Administrator account');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.dataSource.transaction(async (manager) => {
      const user = manager.create(User, {
        institutionId,
        email,
        passwordHash,
        displayName: dto.displayName?.trim() || 'School Administrator',
        isActive: true,
        isVerified: true,
      });
      await manager.save(user);

      const ur = manager.create(UserRole, {
        userId: user.id,
        institutionId,
        roleName: RoleName.ADMIN,
        grantedBy: actor.id,
      });
      await manager.save(ur);
      return user;
    });

    await this.safeAuditLog({
      institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_ADMIN_PROVISIONED',
      resourceType: 'user',
      resourceId: created.id,
      details: { email: created.email, createdNew: true },
      ipAddress,
    });

    return {
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      institutionId,
      role: RoleName.ADMIN,
    };
  }

  async revokeInstitutionAdmin(
    actor: AuthUser,
    institutionId: string,
    targetUserId: string,
    ipAddress?: string | null,
  ) {
    if (targetUserId === actor.id) {
      throw new BadRequestException('Cannot revoke your own roles from this screen');
    }
    const target = await this.userRepo.findOne({
      where: { id: targetUserId, institutionId },
      select: { id: true, email: true, institutionId: true },
    });
    if (!target) {
      throw new NotFoundException('Administrator not found in institution');
    }

    await this.userRoleRepo.delete({
      userId: targetUserId,
      institutionId,
      roleName: RoleName.ADMIN,
    });
    await this.sessionRepo.update(
      { userId: targetUserId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.safeAuditLog({
      institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_ADMIN_REVOKED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { email: target.email },
      ipAddress,
    });

    return { revoked: true, userId: targetUserId };
  }

  /**
   * 3. Platform User Management (Admins, Super Admins, & Account Suspension — NEVER passwordHash or private student work)
   */
  async listPlatformUsers(params: {
    search?: string;
    role?: string;
    status?: string;
    institutionId?: string;
  }) {
    const institutions = await this.instRepo.find({
      select: { id: true, name: true, slug: true },
    });
    const instMap = new Map(institutions.map((i) => [i.id, i]));

    const users = await this.userRepo.find({
      select: {
        id: true,
        email: true,
        displayName: true,
        institutionId: true,
        isActive: true,
        isVerified: true,
        lastLoginAt: true,
        createdAt: true,
      },
      order: { createdAt: 'DESC' },
    });
    const userRoles = await this.userRoleRepo.find();
    const mfaActive = await this.mfaRepo.find({ where: { isActive: true } });

    const mfaSet = new Set(mfaActive.map((m) => m.userId));
    const roleMap = new Map<string, RoleName[]>();
    for (const ur of userRoles) {
      const list = roleMap.get(ur.userId) || [];
      if (!list.includes(ur.roleName)) list.push(ur.roleName);
      roleMap.set(ur.userId, list);
    }

    const searchTerm = params.search?.trim().toLowerCase();
    const roleFilter = params.role?.trim().toUpperCase() || 'ADMINS';
    const statusFilter = params.status?.trim().toUpperCase();

    const items = users
      .map((u) => {
        const roles = roleMap.get(u.id) || [];
        const inst = instMap.get(u.institutionId);
        return {
          id: u.id,
          email: u.email,
          displayName: u.displayName,
          institutionId: u.institutionId,
          institutionName: inst?.name || 'Unknown Institution',
          institutionSlug: inst?.slug || '',
          roles,
          isActive: u.isActive,
          isVerified: u.isVerified,
          mfaEnabled: mfaSet.has(u.id),
          lastLoginAt: u.lastLoginAt,
          createdAt: u.createdAt,
        };
      })
      .filter((u) => {
        if (params.institutionId && u.institutionId !== params.institutionId) {
          return false;
        }
        if (statusFilter === 'ACTIVE' && !u.isActive) return false;
        if (statusFilter === 'SUSPENDED' && u.isActive) return false;

        if (roleFilter === 'ADMINS') {
          const isAdminOrSuper =
            u.roles.includes(RoleName.ADMIN) ||
            u.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
          if (!isAdminOrSuper) return false;
        } else if (roleFilter !== 'ALL') {
          if (!u.roles.includes(roleFilter as RoleName)) return false;
        }

        if (searchTerm) {
          const hay = `${u.displayName} ${u.email} ${u.institutionName}`.toLowerCase();
          if (!hay.includes(searchTerm)) return false;
        }
        return true;
      });

    return { items, total: items.length };
  }

  async createSuperAdminAccount(
    actor: AuthUser,
    dto: CreateSuperAdminAccountDto,
    ipAddress?: string | null,
  ) {
    const email = validateAndNormalizeEmail(dto.email);
    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.dataSource.transaction(async (manager) => {
      const user = manager.create(User, {
        institutionId: actor.institutionId,
        email,
        passwordHash,
        displayName: dto.displayName.trim(),
        isActive: true,
        isVerified: true,
      });
      await manager.save(user);

      const ur = manager.create(UserRole, {
        userId: user.id,
        institutionId: actor.institutionId,
        roleName: RoleName.PLATFORM_SUPER_ADMIN,
        grantedBy: actor.id,
      });
      await manager.save(ur);
      return user;
    });

    await this.safeAuditLog({
      institutionId: actor.institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_ACCOUNT_CREATED',
      resourceType: 'user',
      resourceId: created.id,
      details: { email: created.email },
      ipAddress,
    });

    return {
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      roles: [RoleName.PLATFORM_SUPER_ADMIN],
      isActive: true,
    };
  }

  async setUserActiveStatus(
    actor: AuthUser,
    targetUserId: string,
    isActive: boolean,
    ipAddress?: string | null,
  ) {
    if (targetUserId === actor.id && !isActive) {
      throw new BadRequestException('Cannot suspend your own Platform Super Admin account');
    }

    const target = await this.userRepo.findOne({
      where: { id: targetUserId },
      select: { id: true, email: true, institutionId: true, isActive: true },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    await this.userRepo.update(targetUserId, { isActive });
    if (!isActive) {
      await this.sessionRepo.update(
        { userId: targetUserId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    }

    await this.safeAuditLog({
      institutionId: target.institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: isActive ? 'SUPER_ADMIN_USER_ACTIVATED' : 'SUPER_ADMIN_USER_SUSPENDED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { email: target.email, isActive },
      ipAddress,
    });

    return { id: targetUserId, isActive };
  }

  async getSecurityIssues() {
    const securityEventTypes = [
      'RBAC_ACCESS_DENIED',
      'RBAC_ESCALATION_BLOCKED',
      'RBAC_CROSS_TENANT_DENIED',
      'RBAC_CLASSROOM_SCOPE_DENIED',
      'LOGIN_FAILURE',
      'MFA_FAILURE',
    ];

    const recentAlerts = await this.auditRepo.find({
      where: { eventType: In(securityEventTypes) },
      order: { createdAt: 'DESC' },
      take: 40,
    });

    const suspendedUsers = await this.userRepo.find({
      where: { isActive: false },
      select: { id: true, email: true, displayName: true, institutionId: true, updatedAt: true },
      take: 30,
    });

    const adminRoles = await this.userRoleRepo.find({
      where: { roleName: In([RoleName.ADMIN, RoleName.PLATFORM_SUPER_ADMIN]) },
    });
    const adminUserIds = Array.from(new Set(adminRoles.map((r) => r.userId)));
    const activeMfa = adminUserIds.length > 0
      ? await this.mfaRepo.find({ where: { userId: In(adminUserIds), isActive: true } })
      : [];
    const mfaEnabledIds = new Set(activeMfa.map((m) => m.userId));
    const adminsWithoutMfaCount = adminUserIds.filter((id) => !mfaEnabledIds.has(id)).length;

    return {
      summary: {
        recentSecurityAlertsCount: recentAlerts.length,
        suspendedAccountsCount: suspendedUsers.length,
        adminsWithoutMfaCount,
      },
      alerts: recentAlerts.map((a) => ({
        id: a.id,
        institutionId: a.institutionId,
        actorEmail: a.actorEmail || 'Unknown',
        eventType: a.eventType,
        resourceType: a.resourceType,
        details: a.details,
        ipAddress: a.ipAddress,
        createdAt: a.createdAt,
      })),
      suspendedAccounts: suspendedUsers,
    };
  }

  /**
   * 4. Platform Settings
   */
  async getPlatformSettings() {
    return this.ensureDefaultSettings();
  }

  async updatePlatformSettings(
    actor: AuthUser,
    dto: UpdatePlatformSettingsDto,
    ipAddress?: string | null,
  ) {
    const settings = await this.ensureDefaultSettings();
    const changedKeys: string[] = [];

    for (const [k, value] of Object.entries(dto)) {
      if (value !== undefined && (settings as any)[k] !== value) {
        (settings as any)[k] = value;
        changedKeys.push(k);
      }
    }
    settings.updatedBy = actor.id;
    const saved = await this.settingRepo.save(settings);

    await this.safeAuditLog({
      institutionId: actor.institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'SUPER_ADMIN_SETTINGS_UPDATED',
      resourceType: 'platform_settings',
      resourceId: saved.id,
      details: { changedKeys },
      ipAddress,
    });

    return saved;
  }

  /**
   * 5. Platform-wide Audit Logs
   */
  async listPlatformAuditLogs(params: {
    eventType?: string;
    institutionId?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    const limit = Math.min(Math.max(params.limit || 60, 1), 200);
    const offset = Math.max(params.offset || 0, 0);

    const institutions = await this.instRepo.find({ select: { id: true, name: true } });
    const instMap = new Map(institutions.map((i) => [i.id, i.name]));

    const qb = this.auditRepo
      .createQueryBuilder('a')
      .orderBy('a.createdAt', 'DESC');

    if (params.institutionId) {
      qb.andWhere('a.institutionId = :institutionId', { institutionId: params.institutionId });
    }
    if (params.eventType && params.eventType !== 'ALL') {
      qb.andWhere('a.eventType = :eventType', { eventType: params.eventType });
    }
    if (params.search?.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(COALESCE(a.actorEmail, \'\')) LIKE :q OR LOWER(a.eventType) LIKE :q)', { q });
    }

    const [items, total] = await qb.skip(offset).take(limit).getManyAndCount();

    return {
      items: items.map((a) => ({
        id: a.id,
        institutionId: a.institutionId,
        institutionName: instMap.get(a.institutionId) || 'Platform',
        actorId: a.actorId,
        actorEmail: a.actorEmail || 'System',
        eventType: a.eventType,
        resourceType: a.resourceType,
        resourceId: a.resourceId,
        details: a.details,
        ipAddress: a.ipAddress,
        createdAt: a.createdAt,
      })),
      total,
      limit,
      offset,
    };
  }

  private async safeAuditLog(params: {
    institutionId: string;
    actorId?: string | null;
    actorEmail?: string | null;
    eventType: string;
    resourceType?: string | null;
    resourceId?: string | null;
    details?: Record<string, any> | null;
    ipAddress?: string | null;
  }): Promise<void> {
    if (!this.auditService || !params.institutionId) return;
    try {
      await this.auditService.log(params);
    } catch (err) {
      this.logger.warn(`Audit log skipped for ${params.eventType}: ${(err as Error).message}`);
    }
  }
}
