import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, OneToOne, OneToMany
} from 'typeorm';
import { Submission } from './submission.entity';
import { User } from './user.entity';
import { GradeHistory } from './grade-history.entity';

@Entity('grades')
export class Grade {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid', { unique: true })
  submissionId: string;

  @Column('uuid')
  graderId: string;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  earnedPoints: number | null;

  @Column({ default: false })
  isExcused: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  gradedAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => Submission, s => s.grade, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submissionId' })
  submission: Submission;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'graderId' })
  grader: User;

  @OneToMany(() => GradeHistory, gh => gh.grade)
  history: GradeHistory[];
}
