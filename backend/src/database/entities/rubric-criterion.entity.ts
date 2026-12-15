import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, OneToMany
} from 'typeorm';
import { Rubric } from './rubric.entity';
import { RubricLevel } from './rubric-level.entity';

@Entity('rubric_criteria')
export class RubricCriterion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  rubricId: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 8, scale: 2 })
  maxPoints: number;

  @Column({ default: 0 })
  position: number;

  @ManyToOne(() => Rubric, r => r.criteria, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rubricId' })
  rubric: Rubric;

  @OneToMany(() => RubricLevel, rl => rl.criterion, { cascade: true })
  levels: RubricLevel[];
}
