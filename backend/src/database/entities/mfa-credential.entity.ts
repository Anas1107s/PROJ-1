import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn
} from 'typeorm';
import { User } from './user.entity';

export enum MfaType {
  TOTP = 'TOTP',
  PASSKEY = 'PASSKEY',
}

@Entity('mfa_credentials')
export class MfaCredential {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'enum', enum: MfaType })
  type: MfaType;

  @Column({ type: 'bytea' })  // encrypted secret
  secret: Buffer;

  @Column({ default: false })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => User, u => u.mfaCredentials, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;
}
