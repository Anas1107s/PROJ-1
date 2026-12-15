import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, Unique
} from 'typeorm';
import { User } from './user.entity';
import { Institution } from './institution.entity';

export enum GuardianStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REVOKED = 'REVOKED',
}

@Entity('guardian_relationships')
@Unique(['guardianId', 'studentId'])
export class GuardianRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  guardianId: string;

  @Index()
  @Column('uuid')
  studentId: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Column({ type: 'enum', enum: GuardianStatus, default: GuardianStatus.PENDING })
  status: GuardianStatus;

  @Column('uuid', { nullable: true })
  approvedBy: string | null;

  @Column({ default: 'WEEKLY' })
  summaryFrequency: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'guardianId' })
  guardian: User;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student: User;

  @ManyToOne(() => Institution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;
}
