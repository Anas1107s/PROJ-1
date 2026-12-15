import {
  Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn,
  ManyToOne, JoinColumn, Index, Unique
} from 'typeorm';
import { ExamAttempt } from './exam-attempt.entity';
import { Question } from './question.entity';

@Entity('exam_answers')
@Unique(['attemptId', 'questionId'])
export class ExamAnswer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  attemptId: string;

  @Column('uuid')
  questionId: string;

  @Column({ type: 'uuid', array: true, nullable: true })
  selectedOptions: string[] | null;

  @Column({ type: 'text', nullable: true })
  textAnswer: string | null;

  @Column({ type: 'boolean', nullable: true })
  isCorrect: boolean | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  awardedPoints: number | null;

  @Column({ type: 'text', nullable: true })
  graderFeedback: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  savedAt: Date;

  @ManyToOne(() => ExamAttempt, ea => ea.answers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attemptId' })
  attempt: ExamAttempt;

  @ManyToOne(() => Question, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'questionId' })
  question: Question;
}
