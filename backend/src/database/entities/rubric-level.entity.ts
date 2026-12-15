import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn
} from 'typeorm';
import { RubricCriterion } from './rubric-criterion.entity';

@Entity('rubric_levels')
export class RubricLevel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  criterionId: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 8, scale: 2 })
  points: number;

  @Column({ default: 0 })
  position: number;

  @ManyToOne(() => RubricCriterion, rc => rc.levels, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'criterionId' })
  criterion: RubricCriterion;
}
