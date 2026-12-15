import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Institution } from './institution.entity';
import { User } from './user.entity';

export enum FileStatus {
  PENDING_SCAN = 'PENDING_SCAN',
  AVAILABLE = 'AVAILABLE',
  QUARANTINED = 'QUARANTINED',
  DELETED = 'DELETED',
}

@Entity('file_objects')
export class FileObject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Index()
  @Column('uuid')
  uploadedBy: string;

  @Column({ length: 500 })
  originalName: string;

  @Column({ length: 100 })
  mimeType: string;

  @Column({ type: 'bigint' })
  sizeBytes: number;

  @Column({ length: 64 })
  sha256Hash: string;

  @Column({ length: 500, unique: true })
  storageKey: string;  // private object storage key - NEVER exposed publicly

  @Column({ type: 'enum', enum: FileStatus, default: FileStatus.PENDING_SCAN })
  status: FileStatus;

  @CreateDateColumn()
  uploadedAt: Date;

  @ManyToOne(() => Institution, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploadedBy' })
  uploader: User;
}
