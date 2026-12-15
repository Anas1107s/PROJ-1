import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, OneToMany, Check
} from 'typeorm';
import { Course } from './course.entity';
import { Topic } from './topic.entity';
import { User } from './user.entity';
import { ExamQuestion } from './exam-question.entity';
import { ExamAttempt } from './exam-attempt.entity';

export enum ExamStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
  RESULTS_RELEASED = 'RESULTS_RELEASED',
}

@Entity('exams')
@Check('"endsAt" > "startsAt"')
export class Exam {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Column('uuid', { nullable: true })
  topicId: string;

  @Column('uuid')
  createdBy: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  instructions: string;

  @Column()
  durationMinutes: number;

  @Index()
  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  @Column({ type: 'enum', enum: ExamStatus, default: ExamStatus.DRAFT })
  status: ExamStatus;

  @Column({ default: false })
  randomizeQuestions: boolean;

  @Column({ default: false })
  randomizeOptions: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => Topic, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'topicId' })
  topic: Topic;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  @OneToMany(() => ExamQuestion, eq => eq.exam, { cascade: true })
  examQuestions: ExamQuestion[];

  @OneToMany(() => ExamAttempt, ea => ea.exam)
  attempts: ExamAttempt[];
}
