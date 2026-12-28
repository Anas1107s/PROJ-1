import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany
} from 'typeorm';
import { Institution } from './institution.entity';
import { User } from './user.entity';
import { Department } from './department.entity';
import { AcademicTerm } from './academic-term.entity';
import { Enrollment } from './enrollment.entity';
import { Topic } from './topic.entity';
import { Assignment } from './assignment.entity';
import { Announcement } from './announcement.entity';

export enum ClassStatus {
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
  DELETED = 'DELETED',
}

export enum StreamPermission {
  STUDENTS_CAN_POST = 'STUDENTS_CAN_POST',
  STUDENTS_CAN_COMMENT = 'STUDENTS_CAN_COMMENT',
  ONLY_TEACHERS = 'ONLY_TEACHERS',
}

export enum GradingMode {
  TOTAL_POINTS = 'TOTAL_POINTS',
  WEIGHTED_CATEGORIES = 'WEIGHTED_CATEGORIES',
  NO_OVERALL_GRADE = 'NO_OVERALL_GRADE',
}

export enum MissingWorkPolicy {
  EXCLUDE_UNTIL_GRADED = 'EXCLUDE_UNTIL_GRADED',
  EXPLICIT_ZERO_BY_TEACHER = 'EXPLICIT_ZERO_BY_TEACHER',
  MARK_MISSING_NO_AUTO_ZERO = 'MARK_MISSING_NO_AUTO_ZERO',
}

@Entity('courses')
export class Course {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Column('uuid', { nullable: true })
  departmentId: string | null;

  @Column('uuid', { nullable: true })
  termId: string | null;

  @Index()
  @Column('uuid')
  ownerId: string; // primary teacher

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100, nullable: true })
  section: string | null;

  @Column({ length: 100, nullable: true })
  subject: string | null;

  @Column({ length: 100, nullable: true })
  room: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index({ unique: true })
  @Column({ length: 20, unique: true, nullable: true })
  classCode: string | null;

  @Index({ unique: true })
  @Column({ length: 64, unique: true, nullable: true })
  classCodeHash: string | null;

  @Column({ type: 'text', nullable: true })
  classCodeEncrypted: string | null;

  @Column({ default: true })
  codeEnabled: boolean;

  @Column({ type: 'enum', enum: ClassStatus, default: ClassStatus.ACTIVE })
  status: ClassStatus;

  @Column({ length: 500, nullable: true })
  meetingLink: string | null;

  @Column({
    type: 'enum',
    enum: StreamPermission,
    default: StreamPermission.STUDENTS_CAN_COMMENT,
  })
  streamPermission: StreamPermission;

  @Column({ default: true })
  showClassworkOnStream: boolean;

  @Column({ default: false })
  guardianSummariesEnabled: boolean;

  @Column({ default: false })
  showDeletedItemsToTeachers: boolean;

  @Column({ type: 'enum', enum: GradingMode, default: GradingMode.TOTAL_POINTS })
  gradingMode: GradingMode;

  @Column({ type: 'enum', enum: MissingWorkPolicy, default: MissingWorkPolicy.MARK_MISSING_NO_AUTO_ZERO })
  missingWorkPolicy: MissingWorkPolicy;

  @Column({ type: 'jsonb', default: [] })
  prerequisiteCourseIds: string[];

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, any>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Institution, i => i.courses, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'departmentId' })
  department: Department | null;

  @ManyToOne(() => AcademicTerm, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'termId' })
  term: AcademicTerm | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @OneToMany(() => Enrollment, e => e.course)
  enrollments: Enrollment[];

  @OneToMany(() => Topic, t => t.course)
  topics: Topic[];

  @OneToMany(() => Assignment, a => a.course)
  assignments: Assignment[];

  @OneToMany(() => Announcement, a => a.course)
  announcements: Announcement[];
}
