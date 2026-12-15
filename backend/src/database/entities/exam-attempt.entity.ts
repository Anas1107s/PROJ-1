import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, Unique, OneToMany
} from 'typeorm';
import { Exam } from './exam.entity';
import { User } from './user.entity';
import { ExamAnswer } from './exam-answer.entity';

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  TIMED_OUT = 'TIMED_OUT',
  GRADED = 'GRADED',
  RETURNED = 'RETURNED',
}

@Entity('exam_attempts')
@Unique(['examId', 'studentId'])
export class ExamAttempt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  examId: string;

  @Index()
  @Column('uuid')
  studentId: string;

  @Column({ type: 'enum', enum: AttemptStatus, default: AttemptStatus.IN_PROGRESS })
  status: AttemptStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt: Date;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  autoScore: number | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  finalScore: number | null;

  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  questionOrder: string[];

  @ManyToOne(() => Exam, e => e.attempts, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'examId' })
  exam: Exam;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'studentId' })
  student: User;

  @OneToMany(() => ExamAnswer, ea => ea.attempt)
  answers: ExamAnswer[];
}
