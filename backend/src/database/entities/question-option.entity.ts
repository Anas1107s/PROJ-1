import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Question } from './question.entity';

@Entity('question_options')
export class QuestionOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  questionId: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ default: false })
  isCorrect: boolean;

  @Column({ default: 0 })
  position: number;

  @ManyToOne(() => Question, q => q.options, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'questionId' })
  question: Question;
}
