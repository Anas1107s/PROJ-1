import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Assignment } from './assignment.entity';
import { User } from './user.entity';

@Entity('assignment_students')
export class AssignmentStudent {
  @PrimaryColumn('uuid')
  assignmentId: string;

  @PrimaryColumn('uuid')
  studentId: string;

  @Column({ type: 'timestamptz', nullable: true })
  extendedDueAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  extensionReason: string | null;

  @ManyToOne(() => Assignment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Assignment;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student: User;
}
