import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Unique
} from 'typeorm';
import { Exam } from './exam.entity';
import { Question } from './question.entity';

@Entity('exam_questions')
@Unique(['examId', 'questionId'])
export class ExamQuestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  examId: string;

  @Column('uuid')
  questionId: string;

  @Column({ default: 0 })
  position: number;

  @ManyToOne(() => Exam, e => e.examQuestions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examId' })
  exam: Exam;

  @ManyToOne(() => Question, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'questionId' })
  question: Question;
}
