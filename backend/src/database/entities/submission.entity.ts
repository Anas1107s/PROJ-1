import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, VersionColumn, ManyToOne, JoinColumn, Index, Unique, OneToOne, OneToMany
} from 'typeorm';
import { Assignment } from './assignment.entity';
import { User } from './user.entity';
import { SubmissionVersion } from './submission-version.entity';
import { SubmissionAttachment } from './submission-attachment.entity';
import { Grade } from './grade.entity';
import { Comment } from './comment.entity';

export enum SubmissionStatus {
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  TO_REVIEW = 'TO_REVIEW',
  GRADED = 'GRADED',
  RETURNED = 'RETURNED',
  RECLAIMED = 'RECLAIMED',
  MISSING = 'MISSING',
  RESUBMITTED = 'RESUBMITTED',
}

@Entity('submissions')
@Unique(['assignmentId', 'studentId'])
export class Submission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  assignmentId: string;

  @Index()
  @Column('uuid')
  studentId: string;

  @Column({ type: 'enum', enum: SubmissionStatus, default: SubmissionStatus.ASSIGNED })
  status: SubmissionStatus;

  @Column({ type: 'text', nullable: true })
  textResponse: string | null;

  @Column({ default: false })
  isMarkedDone: boolean;

  @Column({ default: false })
  isLate: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  similarityScore: number | null; // Advisory only, never triggers auto-discipline

  @Column({ length: 128, nullable: true })
  lastIdempotencyKey: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  turnedInAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  returnedAt: Date | null;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Assignment, a => a.submissions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Assignment;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'studentId' })
  student: User;

  @OneToMany(() => SubmissionVersion, sv => sv.submission)
  versions: SubmissionVersion[];

  @OneToMany(() => SubmissionAttachment, sa => sa.submission)
  attachments: SubmissionAttachment[];

  @OneToOne(() => Grade, g => g.submission)
  grade: Grade | null;

  @OneToMany(() => Comment, c => c.submission)
  comments: Comment[];
}
