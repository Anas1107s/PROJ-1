import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, OneToMany, Index
} from 'typeorm';
import { Department } from './department.entity';
import { AcademicTerm } from './academic-term.entity';
import { Course } from './course.entity';

export enum InstitutionStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REJECTED = 'REJECTED',
  DEACTIVATED = 'DEACTIVATED',
}

export enum SubscriptionPlan {
  FREE = 'FREE',
  STANDARD = 'STANDARD',
  PRO = 'PRO',
  ENTERPRISE = 'ENTERPRISE',
}

export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  TRIAL = 'TRIAL',
  PAST_DUE = 'PAST_DUE',
  CANCELLED = 'CANCELLED',
}

@Entity('institutions')
export class Institution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Index({ unique: true })
  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ length: 255, nullable: true })
  domain: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contactEmail: string | null;

  @Index()
  @Column({ type: 'varchar', length: 32, default: InstitutionStatus.ACTIVE })
  status: InstitutionStatus;

  @Column({ type: 'varchar', length: 32, default: SubscriptionPlan.STANDARD })
  subscriptionPlan: SubscriptionPlan;

  @Column({ type: 'varchar', length: 32, default: SubscriptionStatus.ACTIVE })
  subscriptionStatus: SubscriptionStatus;

  @Column({ type: 'int', default: 500 })
  maxUsers: number;

  @Column({ type: 'int', default: 100 })
  maxClassrooms: number;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'text', nullable: true })
  suspendedReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  suspendedAt: Date | null;

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Department, dept => dept.institution)
  departments: Department[];

  @OneToMany(() => AcademicTerm, term => term.institution)
  academicTerms: AcademicTerm[];

  @OneToMany(() => Course, course => course.institution)
  courses: Course[];
}
