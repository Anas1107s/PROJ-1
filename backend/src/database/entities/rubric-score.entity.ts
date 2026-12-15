import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Unique
} from 'typeorm';
import { Submission } from './submission.entity';
import { RubricCriterion } from './rubric-criterion.entity';
import { RubricLevel } from './rubric-level.entity';

@Entity('rubric_scores')
@Unique(['submissionId', 'criterionId'])
export class RubricScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  submissionId: string;

  @Column('uuid')
  criterionId: string;

  @Column('uuid', { nullable: true })
  levelId: string | null;

  @Column({ type: 'decimal', precision: 8, scale: 2 })
  score: number;

  @ManyToOne(() => Submission, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submissionId' })
  submission: Submission;

  @ManyToOne(() => RubricCriterion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'criterionId' })
  criterion: RubricCriterion;

  @ManyToOne(() => RubricLevel, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'levelId' })
  level: RubricLevel;
}
