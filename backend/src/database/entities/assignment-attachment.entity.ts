import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn
} from 'typeorm';
import { Assignment } from './assignment.entity';
import { FileObject } from './file-object.entity';
import { AttachmentType } from './announcement-attachment.entity';

@Entity('assignment_attachments')
export class AssignmentAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  assignmentId: string;

  @Column('uuid', { nullable: true })
  fileObjectId: string;

  @Column({ length: 500, nullable: true })
  url: string;

  @Column({ type: 'enum', enum: AttachmentType, default: AttachmentType.FILE })
  attachmentType: AttachmentType;

  @Column({ length: 255, nullable: true })
  displayName: string;

  @Column({ default: 0 })
  position: number;

  @ManyToOne(() => Assignment, a => a.attachments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Assignment;

  @ManyToOne(() => FileObject, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fileObjectId' })
  fileObject: FileObject;
}
