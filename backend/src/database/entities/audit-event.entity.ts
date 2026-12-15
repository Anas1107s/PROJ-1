import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Institution } from './institution.entity';
import { User } from './user.entity';

@Entity('audit_events')
@Index(['institutionId', 'createdAt'])
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Index()
  @Column('uuid', { nullable: true })
  actorId: string | null;

  @Column({ length: 255, nullable: true })
  actorEmail: string | null;

  @Index()
  @Column({ length: 100 })
  eventType: string;

  @Column({ length: 50, nullable: true })
  resourceType: string | null;

  @Column('uuid', { nullable: true })
  resourceId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any> | null;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @Column({ length: 64, nullable: true })
  prevHash: string | null;

  @Column({ length: 64, nullable: true })
  eventHash: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Institution, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actorId' })
  actor: User | null;
}
