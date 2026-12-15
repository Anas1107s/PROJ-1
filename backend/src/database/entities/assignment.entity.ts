import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany
} from 'typeorm';
import { Course } from './course.entity';
import { User } from './user.entity';
import { Topic } from './topic.entity';
import { AssignmentAttachment } from './assignment-attachment.entity';
import { Submission } from './submission.entity';
import { Rubric } from './rubric.entity';
import { GradingCategory } from './grading-category.entity';

export enum AssignmentType {
  ASSIGNMENT = 'ASSIGNMENT',
  QUIZ_ASSIGNMENT = 'QUIZ_ASSIGNMENT',
  QUESTION = 'QUESTION',
  MATERIAL = 'MATERIAL',
  EXAM = 'EXAM',
}

export enum AssignmentStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

@Entity('assignments')
export class Assignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Column('uuid', { nullable: true })
  topicId: string | null;

  @Column('uuid', { nullable: true })
  gradingCategoryId: string | null;

  @Column('uuid')
  createdBy: string;

  @Column({ type: 'enum', enum: AssignmentType })
  type: AssignmentType;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  instructions: string | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  points: number | null;

  @Index()
  @Column({ type: 'timestamptz', nullable: true })
  dueAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'enum', enum: AssignmentStatus, default: AssignmentStatus.DRAFT })
  status: AssignmentStatus;

  @Column({ default: true })
  assignToAll: boolean;

  @Column({ default: false })
  individualCopies: boolean;

  @Column({ default: true })
  allowUnsubmit: boolean;

  @Column({ default: true })
  allowResubmission: boolean;

  @Column({ default: false })
  allowLateSubmission: boolean;

  @Column({ type: 'int', nullable: true })
  maxAttempts: number | null;

  @Column({ type: 'jsonb', nullable: true })
  questionOptions: string[] | null; // For QUESTION type (MCQ / short answer)

  @Column({ type: 'jsonb', default: [] })
  contentHistory: Array<{
    version: number;
    title: string;
    instructions: string | null;
    dueAt: string | null;
    editedBy: string;
    editedAt: string;
  }>;

  @Column('uuid', { nullable: true })
  rubricId: string | null;

  @Column('uuid', { nullable: true })
  linkedExamId: string | null;

  @Column('uuid', { nullable: true })
  reusedFromId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Course, c => c.assignments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => Topic, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'topicId' })
  topic: Topic | null;

  @ManyToOne(() => GradingCategory, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'gradingCategoryId' })
  gradingCategory: GradingCategory | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  @ManyToOne(() => Rubric, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'rubricId' })
  rubric: Rubric | null;

  @OneToMany(() => AssignmentAttachment, aa => aa.assignment)
  attachments: AssignmentAttachment[];

  @OneToMany(() => Submission, s => s.assignment)
  submissions: Submission[];
}
