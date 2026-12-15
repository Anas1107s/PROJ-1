import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Institution } from './institution.entity';

@Entity('integration_connections')
export class IntegrationConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Column({ length: 100 })
  serviceName: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  authorizedScopes: string[];

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any> | null;

  @Column({ default: false })
  isActive: boolean;

  @Column({ length: 50, default: 'DISCONNECTED' })
  connectionStatus: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Institution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;
}
