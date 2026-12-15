import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, OneToMany, Index
} from 'typeorm';
import { Institution } from './institution.entity';
import { UserRole } from './user-role.entity';
import { Session } from './session.entity';
import { MfaCredential } from './mfa-credential.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ length: 255, unique: true })
  email: string;

  @Column({ length: 255, nullable: true, select: false })
  passwordHash: string;

  @Column({ length: 255 })
  displayName: string;

  @Column({ length: 500, nullable: true })
  avatarUrl: string;

  @Column({ length: 30, nullable: true })
  phone: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isVerified: boolean;

  @Column({ type: 'varchar', length: 24, default: 'APPROVED' })
  approvalStatus: string;

  @Column({ default: false })
  isMessagingRestricted: boolean;

  @Column({ nullable: true, type: 'timestamptz' })
  lastLoginAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Institution FK
  @Index()
  @Column('uuid')
  institutionId: string;

  @ManyToOne(() => Institution, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;

  @OneToMany(() => UserRole, ur => ur.user)
  userRoles: UserRole[];

  @OneToMany(() => Session, s => s.user)
  sessions: Session[];

  @OneToMany(() => MfaCredential, m => m.user)
  mfaCredentials: MfaCredential[];
}
