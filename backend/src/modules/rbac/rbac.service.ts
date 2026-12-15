import {
  Injectable,
  OnModuleInit,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  Permission,
  PermissionCategory,
  PermissionScope,
  RbacRole,
  RolePermission,
} from '../../database/entities/rbac.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { User } from '../../database/entities/user.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import {
  GuardianRelationship,
  GuardianStatus,
} from '../../database/entities/guardian-relationship.entity';
import { Session } from '../../database/entities/session.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
} from './rbac.constants';

export interface PermissionCheckOptions {
  mode?: 'ALL' | 'ANY';
  ipAddress?: string | null;
  resourcePath?: string | null;
}

export interface RolePermissionToggle {
  code: string;
  granted: boolean;
}

@Injectable()
export class RbacService implements OnModuleInit {
  private readonly logger = new Logger(RbacService.name);
  private readonly permissionCache = new Map<string, Set<string>>();

  constructor(
    @InjectRepository(RbacRole)
    private readonly roleRepo: Repository<RbacRole>,
    @InjectRepository(Permission)
    private readonly permissionRepo: Repository<Permission>,
    @InjectRepository(RolePermission)
    private readonly rolePermRepo: Repository<RolePermission>,
    @InjectRepository(UserRole)
    private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Institution)
    private readonly institutionRepo: Repository<Institution>,
    @InjectRepository(Course)
    private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(GuardianRelationship)
    private readonly guardianRepo: Repository<GuardianRelationship>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @Optional()
    private readonly auditService?: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedCatalog();
    } catch (err) {
      this.logger.warn(`RBAC seed skipped/deferred during startup: ${(err as Error).message}`);
    }
  }

  /**
   * Idempotently seeds canonical 5 roles (+ CO_TEACHER compat),
   * centralized permissions across all 13 categories, and default role-permission grants.
   */
  async seedCatalog(): Promise<void> {
    const roleMap = new Map<string, RbacRole>();
    for (const def of SYSTEM_ROLE_DEFINITIONS) {
      let existing = await this.roleRepo.findOne({ where: { code: def.code } });
      if (!existing) {
        existing = await this.roleRepo.save(
          this.roleRepo.create({
            code: def.code,
            displayName: def.displayName,
            description: def.description,
            scopeLevel: def.scopeLevel,
            isSystem: true,
          }),
        );
      } else if (
        existing.displayName !== def.displayName ||
        existing.description !== def.description ||
        existing.scopeLevel !== def.scopeLevel
      ) {
        existing.displayName = def.displayName;
        existing.description = def.description;
        existing.scopeLevel = def.scopeLevel;
        existing = await this.roleRepo.save(existing);
      }
      roleMap.set(def.code, existing);
    }

    const permMap = new Map<string, Permission>();
    for (const p of PERMISSION_CATALOG) {
      let existing = await this.permissionRepo.findOne({ where: { code: p.code } });
      if (!existing) {
        existing = await this.permissionRepo.save(
          this.permissionRepo.create({
            code: p.code,
            category: p.category,
            description: p.description,
            scopeLevel: p.scopeLevel,
            isSensitive: Boolean(p.isSensitive),
          }),
        );
      } else if (
        existing.category !== p.category ||
        existing.description !== p.description ||
        existing.scopeLevel !== p.scopeLevel ||
        existing.isSensitive !== Boolean(p.isSensitive)
      ) {
        existing.category = p.category;
        existing.description = p.description;
        existing.scopeLevel = p.scopeLevel;
        existing.isSensitive = Boolean(p.isSensitive);
        existing = await this.permissionRepo.save(existing);
      }
      permMap.set(p.code, existing);
    }

    // Seed platform default role_permissions (institutionId = null) only if missing
    for (const [roleCode, grantedCodes] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      const role = roleMap.get(roleCode);
      if (!role) continue;

      const existingDefaults = await this.rolePermRepo.find({
        where: { roleId: role.id, institutionId: IsNull() },
      });
      const existingPermIds = new Set(existingDefaults.map((rp) => rp.permissionId));

      const toInsert: Partial<RolePermission>[] = [];
      for (const permCode of grantedCodes) {
        const perm = permMap.get(permCode);
        if (!perm || existingPermIds.has(perm.id)) continue;
        toInsert.push({
          institutionId: null,
          roleId: role.id,
          permissionId: perm.id,
          granted: true,
          updatedBy: null,
        });
      }
      if (toInsert.length > 0) {
        await this.rolePermRepo.save(toInsert);
      }
    }

    this.permissionCache.clear();
  }

  private getCacheKey(institutionId: string | null | undefined, roleCode: string): string {
    return `${institutionId || 'platform'}:${roleCode}`;
  }

  invalidateCache(institutionId?: string | null, roleCode?: string): void {
    if (!institutionId && !roleCode) {
      this.permissionCache.clear();
      return;
    }
    if (institutionId && roleCode) {
      this.permissionCache.delete(this.getCacheKey(institutionId, roleCode));
      return;
    }
    for (const key of Array.from(this.permissionCache.keys())) {
      if (institutionId && key.startsWith(`${institutionId}:`)) {
        this.permissionCache.delete(key);
      } else if (roleCode && key.endsWith(`:${roleCode}`)) {
        this.permissionCache.delete(key);
      }
    }
  }

  /**
   * Computes effective permissions for a single role within an institution.
   * Implements default-deny: only permissions explicitly granted by platform defaults
   * or institution override (`granted = true`) are included.
   */
  async getEffectivePermissionsForRole(
    institutionId: string | null | undefined,
    roleCode: string,
  ): Promise<Set<string>> {
    const cacheKey = this.getCacheKey(institutionId, roleCode);
    const cached = this.permissionCache.get(cacheKey);
    if (cached) {
      return new Set(cached);
    }

    const role = await this.roleRepo.findOne({ where: { code: roleCode } });
    if (!role) {
      return new Set();
    }

    const defaultRows = await this.rolePermRepo.find({
      where: { roleId: role.id, institutionId: IsNull() },
      relations: { permission: true },
    });

    const effective = new Set<string>();
    for (const row of defaultRows) {
      if (row.granted && row.permission?.code) {
        effective.add(row.permission.code);
      }
    }

    // Platform Super Admin cannot be restricted by tenant-level overrides
    if (institutionId && roleCode !== RoleName.PLATFORM_SUPER_ADMIN) {
      const overrideRows = await this.rolePermRepo.find({
        where: { roleId: role.id, institutionId },
        relations: { permission: true },
      });
      for (const row of overrideRows) {
        const code = row.permission?.code;
        if (!code) continue;
        if (row.granted) {
          effective.add(code);
        } else {
          effective.delete(code);
        }
      }
    }

    this.permissionCache.set(cacheKey, new Set(effective));
    return effective;
  }

  async getEffectivePermissionsForUser(
    user: Pick<AuthUser, 'id' | 'institutionId' | 'roles'>,
  ): Promise<Set<string>> {
    if (!user || !Array.isArray(user.roles) || user.roles.length === 0) {
      return new Set();
    }

    const union = new Set<string>();
    for (const roleCode of user.roles) {
      const rolePerms = await this.getEffectivePermissionsForRole(user.institutionId, roleCode);
      for (const code of rolePerms) {
        union.add(code);
      }
    }
    return union;
  }

  /**
   * Centralized default-deny permission verification with audit logging on denial.
   */
  async assertUserHasPermissions(
    user: AuthUser,
    requiredPermissions: string[],
    options: PermissionCheckOptions = {},
  ): Promise<Set<string>> {
    if (!user || !user.id || !user.isActive || !Array.isArray(user.roles) || user.roles.length === 0) {
      throw new ForbiddenException('Access denied: missing active security context');
    }

    const mode = options.mode || 'ALL';
    const effective = await this.getEffectivePermissionsForUser(user);

    const allowed =
      requiredPermissions.length === 0 ||
      (mode === 'ANY'
        ? requiredPermissions.some((code) => effective.has(code))
        : requiredPermissions.every((code) => effective.has(code)));

    if (!allowed) {
      const missingPermissions = requiredPermissions.filter((code) => !effective.has(code));
      await this.safeAuditLog({
        institutionId: user.institutionId,
        actorId: user.id,
        actorEmail: user.email,
        eventType: 'RBAC_ACCESS_DENIED',
        resourceType: 'permission',
        resourceId: missingPermissions.join(','),
        details: {
          requiredPermissions,
          missingPermissions,
          mode,
          roles: user.roles,
          resourcePath: options.resourcePath || null,
        },
        ipAddress: options.ipAddress || null,
      });

      throw new ForbiddenException(
        `Access denied: missing required permission(s): ${missingPermissions.join(', ')}`,
      );
    }

    return effective;
  }

  /**
   * Scope check #1: Institution boundary isolation.
   * Only PLATFORM_SUPER_ADMIN can cross institution boundaries.
   */
  async assertInstitutionScope(
    actor: AuthUser,
    targetInstitutionId: string,
    contextLabel = 'institution_resource',
    ipAddress?: string | null,
  ): Promise<void> {
    if (actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN)) {
      return;
    }

    if (!targetInstitutionId || actor.institutionId !== targetInstitutionId) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_CROSS_TENANT_DENIED',
        resourceType: 'institution',
        resourceId: targetInstitutionId || null,
        details: { contextLabel, actorInstitutionId: actor.institutionId, targetInstitutionId },
        ipAddress: ipAddress || null,
      });
      throw new ForbiddenException('Access denied: cross-institution access is forbidden');
    }
  }

  /**
   * Scope check #2: Classroom boundary isolation.
   * - Teacher / Co-Teacher: can access/manage assigned/owned classrooms only.
   * - Student: can access enrolled classrooms only (and never manage).
   * - School Admin: own institution classrooms only.
   * - Platform Super Admin: platform-wide.
   */
  async assertClassroomScope(
    actor: AuthUser,
    courseId: string,
    options: { requireManage?: boolean; ipAddress?: string | null } = {},
  ): Promise<{ course: Course; enrollment: Enrollment | null }> {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) {
      throw new NotFoundException('Classroom not found');
    }

    await this.assertInstitutionScope(actor, course.institutionId, 'classroom', options.ipAddress);

    if (
      actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN) ||
      actor.roles.includes(RoleName.ADMIN)
    ) {
      return { course, enrollment: null };
    }

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: actor.id },
    });

    const isOwner = course.ownerId === actor.id;
    const isTeachingMember =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    if (options.requireManage) {
      if (!isOwner && !isTeachingMember) {
        await this.safeAuditLog({
          institutionId: actor.institutionId,
          actorId: actor.id,
          actorEmail: actor.email,
          eventType: 'RBAC_CLASSROOM_SCOPE_DENIED',
          resourceType: 'course',
          resourceId: courseId,
          details: { action: 'manage', enrollmentRole: enrollment?.role || null },
          ipAddress: options.ipAddress || null,
        });
        throw new ForbiddenException('Access denied: you may only manage assigned classrooms');
      }
      return { course, enrollment };
    }

    if (!isOwner && !enrollment) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_CLASSROOM_SCOPE_DENIED',
        resourceType: 'course',
        resourceId: courseId,
        details: { action: 'access' },
        ipAddress: options.ipAddress || null,
      });
      throw new ForbiddenException('Access denied: you are not a member of this classroom');
    }

    return { course, enrollment };
  }

  /**
   * Scope check #3: Linked-child / student record isolation.
   * - Parent/Guardian: approved linked children only.
   * - Teacher/Co-Teacher: students enrolled in teacher's classroom only.
   * - Student: self only.
   * - School Admin: students in own institution only.
   * - Platform Super Admin: platform-wide.
   */
  async assertStudentRecordScope(
    actor: AuthUser,
    studentId: string,
    ipAddress?: string | null,
  ): Promise<User> {
    const student = await this.userRepo.findOne({ where: { id: studentId } });
    if (!student) {
      throw new NotFoundException('Student not found');
    }

    await this.assertInstitutionScope(actor, student.institutionId, 'student_record', ipAddress);

    if (
      actor.id === studentId ||
      actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN) ||
      actor.roles.includes(RoleName.ADMIN)
    ) {
      return student;
    }

    if (actor.roles.includes(RoleName.GUARDIAN)) {
      const link = await this.guardianRepo.findOne({
        where: {
          guardianId: actor.id,
          studentId,
          institutionId: actor.institutionId,
          status: GuardianStatus.APPROVED,
        },
      });
      if (link) {
        return student;
      }
    }

    if (
      actor.roles.includes(RoleName.TEACHER) ||
      actor.roles.includes(RoleName.CO_TEACHER)
    ) {
      const sharedCourse = await this.enrollmentRepo
        .createQueryBuilder('te')
        .innerJoin(
          Enrollment,
          'se',
          'se.courseId = te.courseId AND se.userId = :studentId',
          { studentId },
        )
        .where('te.userId = :teacherId', { teacherId: actor.id })
        .andWhere('te.role IN (:...roles)', {
          roles: [EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER],
        })
        .getOne();

      if (sharedCourse) {
        return student;
      }
    }

    await this.safeAuditLog({
      institutionId: actor.institutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'RBAC_STUDENT_SCOPE_DENIED',
      resourceType: 'user',
      resourceId: studentId,
      details: { actorRoles: actor.roles },
      ipAddress: ipAddress || null,
    });

    throw new ForbiddenException(
      'Access denied: you can only access records within your authorized scope',
    );
  }

  /**
   * Returns complete centralized permission catalog grouped by category.
   */
  async getPermissionCatalog(): Promise<{
    categories: PermissionCategory[];
    permissions: Permission[];
  }> {
    const permissions = await this.permissionRepo.find({
      order: { category: 'ASC', code: 'ASC' },
    });
    return {
      categories: Object.values(PermissionCategory),
      permissions,
    };
  }

  /**
   * Returns all roles with both platform default permissions and institution-effective grants.
   */
  async getRolePermissionsMatrix(
    actor: AuthUser,
    requestedInstitutionId?: string,
  ): Promise<{
    institutionId: string;
    roles: Array<{
      code: string;
      displayName: string;
      description: string | null;
      scopeLevel: PermissionScope;
      isCustomizable: boolean;
      defaultPermissions: string[];
      effectivePermissions: string[];
      overridesCount: number;
    }>;
  }> {
    const targetInstitutionId = requestedInstitutionId || actor.institutionId;
    await this.assertInstitutionScope(actor, targetInstitutionId, 'rbac_matrix');

    const roles = await this.roleRepo.find({ order: { code: 'ASC' } });
    const allDefaults = await this.rolePermRepo.find({
      where: { institutionId: IsNull() },
      relations: { permission: true },
    });
    const allOverrides = await this.rolePermRepo.find({
      where: { institutionId: targetInstitutionId },
      relations: { permission: true },
    });

    const isSuperAdmin = actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);

    const matrix = await Promise.all(
      roles.map(async (role) => {
        const defaults = allDefaults
          .filter((rp) => rp.roleId === role.id && rp.granted && rp.permission?.code)
          .map((rp) => rp.permission.code)
          .sort();
        const overrides = allOverrides.filter((rp) => rp.roleId === role.id);
        const effective = Array.from(
          await this.getEffectivePermissionsForRole(targetInstitutionId, role.code),
        ).sort();

        const isCustomizable =
          role.code !== RoleName.PLATFORM_SUPER_ADMIN &&
          (isSuperAdmin ||
            (role.code !== RoleName.ADMIN && !actor.roles.includes(role.code as RoleName)));

        return {
          code: role.code,
          displayName: role.displayName,
          description: role.description,
          scopeLevel: role.scopeLevel,
          isCustomizable,
          defaultPermissions: defaults,
          effectivePermissions: effective,
          overridesCount: overrides.length,
        };
      }),
    );

    return {
      institutionId: targetInstitutionId,
      roles: matrix,
    };
  }

  /**
   * Customizes permissions for a role inside an institution.
   * Enforces strict privilege escalation prevention & change-diff audit logging.
   */
  async updateInstitutionRolePermissions(
    actor: AuthUser,
    roleCode: string,
    updates: RolePermissionToggle[],
    requestedInstitutionId?: string,
    ipAddress?: string | null,
  ) {
    if (!Array.isArray(updates) || updates.length === 0) {
      throw new BadRequestException('At least one permission update must be provided');
    }

    const targetInstitutionId = requestedInstitutionId || actor.institutionId;
    await this.assertInstitutionScope(actor, targetInstitutionId, 'rbac_customize', ipAddress);

    const role = await this.roleRepo.findOne({ where: { code: roleCode } });
    if (!role) {
      throw new NotFoundException(`Role ${roleCode} not found`);
    }

    const isSuperAdmin = actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);

    // Anti-escalation Rule 1: Never allow modifying PLATFORM_SUPER_ADMIN via tenant override
    if (role.code === RoleName.PLATFORM_SUPER_ADMIN) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_ESCALATION_BLOCKED',
        resourceType: 'role',
        resourceId: role.code,
        details: { reason: 'Attempt to alter PLATFORM_SUPER_ADMIN permissions' },
        ipAddress,
      });
      throw new ForbiddenException('Platform Super Admin permissions cannot be modified');
    }

    // Anti-escalation Rule 2: Prevent self-privilege escalation (actor modifying their own role or ADMIN without super-admin)
    if (!isSuperAdmin && (actor.roles.includes(role.code as RoleName) || role.code === RoleName.ADMIN)) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_ESCALATION_BLOCKED',
        resourceType: 'role',
        resourceId: role.code,
        details: {
          reason: 'Self-role or peer-admin permission modification attempted',
          actorRoles: actor.roles,
        },
        ipAddress,
      });
      throw new ForbiddenException(
        'Access denied: you cannot modify permissions for your own role or School Administrator role',
      );
    }

    // Validate all requested permission codes exist in centralized catalog
    const requestedCodes = updates.map((u) => u.code);
    const catalogPermissions = await this.permissionRepo.find({
      where: { code: In(requestedCodes) },
    });
    const permByCode = new Map(catalogPermissions.map((p) => [p.code, p]));
    const unknownCodes = requestedCodes.filter((c) => !permByCode.has(c));
    if (unknownCodes.length > 0) {
      throw new BadRequestException(`Unknown permission code(s): ${unknownCodes.join(', ')}`);
    }

    // Anti-escalation Rule 3: Actor cannot grant permissions they themselves do not hold
    const actorEffective = await this.getEffectivePermissionsForUser(actor);
    const disallowedGrants = updates
      .filter((u) => u.granted && !actorEffective.has(u.code))
      .map((u) => u.code);

    if (disallowedGrants.length > 0) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_ESCALATION_BLOCKED',
        resourceType: 'role',
        resourceId: role.code,
        details: {
          reason: 'Attempted to grant permissions not held by actor',
          disallowedGrants,
        },
        ipAddress,
      });
      throw new ForbiddenException(
        `Privilege escalation denied: you cannot grant permissions you do not possess (${disallowedGrants.join(', ')})`,
      );
    }

    // Capture "before" state for change tracking
    const beforeEffective = await this.getEffectivePermissionsForRole(targetInstitutionId, role.code);

    for (const item of updates) {
      const perm = permByCode.get(item.code)!;
      const existing = await this.rolePermRepo.findOne({
        where: {
          institutionId: targetInstitutionId,
          roleId: role.id,
          permissionId: perm.id,
        },
      });
      if (existing) {
        existing.granted = item.granted;
        existing.updatedBy = actor.id;
        await this.rolePermRepo.save(existing);
      } else {
        await this.rolePermRepo.save(
          this.rolePermRepo.create({
            institutionId: targetInstitutionId,
            roleId: role.id,
            permissionId: perm.id,
            granted: item.granted,
            updatedBy: actor.id,
          }),
        );
      }
    }

    this.invalidateCache(targetInstitutionId, role.code);
    const afterEffective = await this.getEffectivePermissionsForRole(targetInstitutionId, role.code);

    const added = Array.from(afterEffective).filter((c) => !beforeEffective.has(c));
    const removed = Array.from(beforeEffective).filter((c) => !afterEffective.has(c));

    await this.safeAuditLog({
      institutionId: targetInstitutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'RBAC_PERMISSIONS_UPDATED',
      resourceType: 'role',
      resourceId: role.code,
      details: {
        roleCode: role.code,
        targetInstitutionId,
        updates,
        added,
        removed,
      },
      ipAddress,
    });

    return {
      institutionId: targetInstitutionId,
      roleCode: role.code,
      added,
      removed,
      effectivePermissions: Array.from(afterEffective).sort(),
    };
  }

  /**
   * Resets an institution's role permission overrides back to platform defaults.
   */
  async resetInstitutionRolePermissions(
    actor: AuthUser,
    roleCode: string,
    requestedInstitutionId?: string,
    ipAddress?: string | null,
  ) {
    const targetInstitutionId = requestedInstitutionId || actor.institutionId;
    await this.assertInstitutionScope(actor, targetInstitutionId, 'rbac_reset', ipAddress);

    const role = await this.roleRepo.findOne({ where: { code: roleCode } });
    if (!role) {
      throw new NotFoundException(`Role ${roleCode} not found`);
    }

    const isSuperAdmin = actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (
      role.code === RoleName.PLATFORM_SUPER_ADMIN ||
      (!isSuperAdmin && (actor.roles.includes(role.code as RoleName) || role.code === RoleName.ADMIN))
    ) {
      throw new ForbiddenException(
        'Access denied: you cannot reset permissions for this role',
      );
    }

    const deleteResult = await this.rolePermRepo.delete({
      institutionId: targetInstitutionId,
      roleId: role.id,
    });

    this.invalidateCache(targetInstitutionId, role.code);
    const effective = Array.from(
      await this.getEffectivePermissionsForRole(targetInstitutionId, role.code),
    ).sort();

    await this.safeAuditLog({
      institutionId: targetInstitutionId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'RBAC_PERMISSIONS_RESET',
      resourceType: 'role',
      resourceId: role.code,
      details: {
        roleCode: role.code,
        targetInstitutionId,
        removedOverridesCount: deleteResult.affected || 0,
      },
      ipAddress,
    });

    return {
      institutionId: targetInstitutionId,
      roleCode: role.code,
      removedOverridesCount: deleteResult.affected || 0,
      effectivePermissions: effective,
    };
  }

  /**
   * Centralized secure role assignment enforcing anti-escalation and tenant isolation.
   */
  async assignUserRoleSecure(
    actor: AuthUser,
    targetUserId: string,
    role: RoleName,
    requestedInstitutionId?: string,
    ipAddress?: string | null,
  ) {
    if (targetUserId === actor.id) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_ESCALATION_BLOCKED',
        resourceType: 'user_role',
        resourceId: targetUserId,
        details: { reason: 'Self role assignment attempted', role },
        ipAddress,
      });
      throw new ForbiddenException('Privilege escalation denied: cannot assign roles to yourself');
    }

    const isSuperAdmin = actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (role === RoleName.PLATFORM_SUPER_ADMIN && !isSuperAdmin) {
      await this.safeAuditLog({
        institutionId: actor.institutionId,
        actorId: actor.id,
        actorEmail: actor.email,
        eventType: 'RBAC_ESCALATION_BLOCKED',
        resourceType: 'user_role',
        resourceId: targetUserId,
        details: { reason: 'Non-super-admin attempted to grant PLATFORM_SUPER_ADMIN' },
        ipAddress,
      });
      throw new ForbiddenException(
        'Privilege escalation denied: only Platform Super Admin can assign Platform Super Admin',
      );
    }

    const target = await this.userRepo.findOne({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Target user not found');
    }

    const effectiveInstId = requestedInstitutionId || target.institutionId;
    await this.assertInstitutionScope(actor, effectiveInstId, 'assign_role', ipAddress);
    if (target.institutionId !== effectiveInstId && !isSuperAdmin) {
      throw new ForbiddenException('Cannot assign role across institution boundaries');
    }

    const existing = await this.userRoleRepo.findOne({
      where: { userId: targetUserId, institutionId: effectiveInstId, roleName: role },
    });
    if (existing) {
      return { message: 'Role already assigned', userId: targetUserId, role, institutionId: effectiveInstId };
    }

    await this.userRoleRepo.save(
      this.userRoleRepo.create({
        userId: targetUserId,
        institutionId: effectiveInstId,
        roleName: role,
        grantedBy: actor.id,
      }),
    );

    await this.safeAuditLog({
      institutionId: effectiveInstId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'RBAC_ROLE_ASSIGNED',
      resourceType: 'user_role',
      resourceId: targetUserId,
      details: { targetUserId, targetEmail: target.email, role, institutionId: effectiveInstId },
      ipAddress,
    });

    return { message: 'Role assigned securely', userId: targetUserId, role, institutionId: effectiveInstId };
  }

  /**
   * Centralized secure role revocation. Revokes active refresh sessions on downgrade.
   */
  async revokeUserRoleSecure(
    actor: AuthUser,
    targetUserId: string,
    role: RoleName,
    requestedInstitutionId?: string,
    ipAddress?: string | null,
  ) {
    if (targetUserId === actor.id && (role === RoleName.ADMIN || role === RoleName.PLATFORM_SUPER_ADMIN)) {
      throw new BadRequestException('Cannot revoke your own administrative role');
    }

    const isSuperAdmin = actor.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (role === RoleName.PLATFORM_SUPER_ADMIN && !isSuperAdmin) {
      throw new ForbiddenException(
        'Privilege escalation denied: only Platform Super Admin can revoke Platform Super Admin',
      );
    }

    const target = await this.userRepo.findOne({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Target user not found');
    }

    const effectiveInstId = requestedInstitutionId || target.institutionId;
    await this.assertInstitutionScope(actor, effectiveInstId, 'revoke_role', ipAddress);

    await this.userRoleRepo.delete({
      userId: targetUserId,
      institutionId: effectiveInstId,
      roleName: role,
    });

    // Invalidate refresh sessions so privilege downgrade takes effect reliably
    await this.sessionRepo.update(
      { userId: targetUserId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.safeAuditLog({
      institutionId: effectiveInstId,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'RBAC_ROLE_REVOKED',
      resourceType: 'user_role',
      resourceId: targetUserId,
      details: { targetUserId, role, institutionId: effectiveInstId, sessionsRevoked: true },
      ipAddress,
    });

    return { message: 'Role revoked and active sessions invalidated', userId: targetUserId, role };
  }

  /**
   * Platform Super Admin: manage institutions across the platform.
   */
  async listAllInstitutions() {
    return this.institutionRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createInstitutionAsSuperAdmin(
    actor: AuthUser,
    dto: { name: string; slug: string; domain?: string },
    ipAddress?: string | null,
  ) {
    const cleanSlug = dto.slug.trim().toLowerCase();
    const existing = await this.institutionRepo.findOne({ where: { slug: cleanSlug } });
    if (existing) {
      throw new ConflictException(`Institution slug "${cleanSlug}" already exists`);
    }

    const institution = await this.institutionRepo.save(
      this.institutionRepo.create({
        name: dto.name.trim(),
        slug: cleanSlug,
        domain: dto.domain?.trim() || undefined,
        isActive: true,
        settings: {},
      }),
    );

    await this.safeAuditLog({
      institutionId: institution.id,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'PLATFORM_INSTITUTION_CREATED',
      resourceType: 'institution',
      resourceId: institution.id,
      details: { name: institution.name, slug: institution.slug, domain: institution.domain || null },
      ipAddress,
    });

    return institution;
  }

  async updateInstitutionStatusAsSuperAdmin(
    actor: AuthUser,
    institutionId: string,
    isActive: boolean,
    ipAddress?: string | null,
  ) {
    const institution = await this.institutionRepo.findOne({ where: { id: institutionId } });
    if (!institution) {
      throw new NotFoundException('Institution not found');
    }

    institution.isActive = isActive;
    const saved = await this.institutionRepo.save(institution);

    await this.safeAuditLog({
      institutionId: saved.id,
      actorId: actor.id,
      actorEmail: actor.email,
      eventType: 'PLATFORM_INSTITUTION_STATUS_UPDATED',
      resourceType: 'institution',
      resourceId: saved.id,
      details: { isActive },
      ipAddress,
    });

    return saved;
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
    if (!this.auditService || !params.institutionId) {
      return;
    }
    try {
      await this.auditService.log(params);
    } catch (err) {
      this.logger.warn(`Audit log skipped for ${params.eventType}: ${(err as Error).message}`);
    }
  }
}
