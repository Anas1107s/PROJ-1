import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn
} from 'typeorm';
import { Announcement } from './announcement.entity';
import { FileObject } from './file-object.entity';

export enum AttachmentType {
  FILE = 'FILE',
  LINK = 'LINK',
  YOUTUBE = 'YOUTUBE',
}

@Entity('announcement_attachments')
export class AnnouncementAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  announcementId: string;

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

  @ManyToOne(() => Announcement, a => a.attachments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'announcementId' })
  announcement: Announcement;

  @ManyToOne(() => FileObject, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fileObjectId' })
  fileObject: FileObject;
}
