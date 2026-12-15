import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Grade } from './grade.entity';
import { User } from './user.entity';

@Entity('grade_history')
export class GradeHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  gradeId: string;

  @Column('uuid')
  graderId: string;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  oldPoints: number | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  newPoints: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  changedAt: Date;

  @Column({ type: 'text', nullable: true })
  changeReason: string;

  @ManyToOne(() => Grade, g => g.history, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gradeId' })
  grade: Grade;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'graderId' })
  grader: User;
}
