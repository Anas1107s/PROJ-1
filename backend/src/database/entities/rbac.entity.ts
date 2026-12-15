import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index, Unique, OneToMany
} from 'typeorm';
import { Institution } from './institution.entity';

export enum PermissionCategory {
  USER_MANAGEMENT = 'USER_MANAGEMENT',
  CLASSROOM_MANAGEMENT = 'CLASSROOM_MANAGEMENT',
  ASSIGNMENT_MANAGEMENT = 'ASSIGNMENT_MANAGEMENT',
  ATTENDANCE_MANAGEMENT = 'ATTENDANCE_MANAGEMENT',
  ACADEMIC_MANAGEMENT = 'ACADEMIC_MANAGEMENT',
  MESSAGING = 'MESSAGING',
  STUDY_MATERIALS = 'STUDY_MATERIALS',
  LIVE_CLASSES = 'LIVE_CLASSES',
  PARENT_ACCESS = 'PARENT_ACCESS',
  REPORTS_ANALYTICS = 'REPORTS_ANALYTICS',
  NOTIFICATIONS = 'NOTIFICATIONS',
  SECURITY_PRIVACY = 'SECURITY_PRIVACY',
  INSTITUTION_SETTINGS = 'INSTITUTION_SETTINGS',
}

export enum PermissionScope {
  PLATFORM = 'PLATFORM',
  INSTITUTION = 'INSTITUTION',
  CLASSROOM = 'CLASSROOM',
  LINKED_CHILDREN = 'LINKED_CHILDREN',
  SELF = 'SELF',
}

@Entity('roles')
export class RbacRole {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 64, unique: true })
  code: string;

  @Column({ length: 120 })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 32, default: PermissionScope.SELF })
  scopeLevel: PermissionScope;

  @Column({ default: true })
  isSystem: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => RolePermission, (rp) => rp.role)
  rolePermissions: RolePermission[];
}

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 120, unique: true })
  code: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  category: PermissionCategory;

  @Column({ length: 255 })
  description: string;

  @Column({ type: 'varchar', length: 32, default: PermissionScope.CLASSROOM })
  scopeLevel: PermissionScope;

  @Column({ default: false })
  isSensitive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => RolePermission, (rp) => rp.permission)
  rolePermissions: RolePermission[];
}

@Entity('role_permissions')
@Unique(['institutionId', 'roleId', 'permissionId'])
export class RolePermission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * NULL represents platform-wide default permissions for a role;
   * non-null represents an institution's customized permission override.
   */
  @Index()
  @Column('uuid', { nullable: true })
  institutionId: string | null;

  @Index()
  @Column('uuid')
  roleId: string;

  @Index()
  @Column('uuid')
  permissionId: string;

  @Column({ default: true })
  granted: boolean;

  @Column('uuid', { nullable: true })
  updatedBy: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Institution, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution | null;

  @ManyToOne(() => RbacRole, (r) => r.rolePermissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roleId' })
  role: RbacRole;

  @ManyToOne(() => Permission, (p) => p.rolePermissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'permissionId' })
  permission: Permission;
}
