import {
  Injectable, ConflictException, UnauthorizedException,
  NotFoundException, BadRequestException, ForbiddenException, Optional,
  OnModuleInit, ServiceUnavailableException
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, IsNull } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';

import { User } from '../../database/entities/user.entity';
import { UserRole, RoleName } from '../../database/entities/user-role.entity';
import { Session } from '../../database/entities/session.entity';
import { MfaCredential, MfaType } from '../../database/entities/mfa-credential.entity';
import { PasswordResetToken } from '../../database/entities/password-reset-token.entity';
import { Institution, InstitutionStatus } from '../../database/entities/institution.entity';
import {
  InstitutionRegistrationMode,
  PlatformSetting,
} from '../../database/entities/platform-setting.entity';
import { EmailOtpChallenge } from '../../database/entities/email-otp-challenge.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { verifyFirebaseIdToken } from '../../common/firebase/firebase-admin.util';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { validateAndNormalizeEmail } from '../../common/config/security-config.util';
import {
  RegisterDto, BootstrapInstitutionDto, LoginDto,
  ResetPasswordDto, ChangePasswordDto, SelfRegisterRole, FirebaseAuthDto,
  EmailOtpPurpose, SendEmailOtpDto, VerifyEmailOtpDto, EmailOtpLoginDto,
  LoginRoleFilter
} from './dto/auth.dto';

interface MemoryOtpChallenge {
  id: string;
  email: string;
  purpose: EmailOtpPurpose;
  otpHash: string;
  verificationTokenHash: string | null;
  attempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  usedAt: Date | null;
  createdAt: Date;
}

const EPHEMERAL_DEV_MFA_KEY = crypto.randomBytes(32).toString('hex');

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly memoryOtpStore: MemoryOtpChallenge[] = [];
  constructor(
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole) private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(Session) private readonly sessionRepo: Repository<Session>,
    @InjectRepository(MfaCredential) private readonly mfaRepo: Repository<MfaCredential>,
    @InjectRepository(PasswordResetToken) private readonly prtRepo: Repository<PasswordResetToken>,
    @InjectRepository(Institution) private readonly instRepo: Repository<Institution>,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional()
    @InjectRepository(PlatformSetting)
    private readonly platformSettingRepo?: Repository<PlatformSetting>,
  ) {}

  async onModuleInit() {
    // EmailOtpChallenge persistence is managed directly via Cloud Firestore repository.
  }

  private getOtpRepo(): Repository<EmailOtpChallenge> | null {
    return typeof this.dataSource?.getRepository === 'function'
      ? this.dataSource.getRepository(EmailOtpChallenge)
      : null;
  }

  private hashOtp(email: string, purpose: EmailOtpPurpose, otp: string): string {
    return this.hashToken(`email-otp:${email}:${purpose}:${otp}`);
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: this.configService.get<number>('ARGON2_MEMORY_COST', 65536),
      timeCost: this.configService.get<number>('ARGON2_TIME_COST', 3),
      parallelism: this.configService.get<number>('ARGON2_PARALLELISM', 4),
    });
  }

  private getEncryptionKey(secretEnvVar: 'MFA_ENCRYPTION_KEY' | 'MFA_ENCRYPTION_KEY_PREV' = 'MFA_ENCRYPTION_KEY'): Buffer | null {
    const keySecret = this.configService.get<string>(secretEnvVar);
    const jwtAccess = this.configService.get<string>('JWT_ACCESS_SECRET');
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    if (secretEnvVar === 'MFA_ENCRYPTION_KEY') {
      if (isProd && (!keySecret || keySecret.length < 32 || keySecret === jwtAccess)) {
        throw new Error('MFA_ENCRYPTION_KEY must be independently configured (32+ chars, distinct from JWT_ACCESS_SECRET) in production');
      }
      const effective =
        keySecret && keySecret !== jwtAccess
          ? keySecret
          : EPHEMERAL_DEV_MFA_KEY;
      return crypto.createHash('sha256').update(effective).digest();
    }

    if (!keySecret) return null;
    return crypto.createHash('sha256').update(keySecret).digest();
  }

  private encryptSecret(plain: string): Buffer {
    const key = this.getEncryptionKey('MFA_ENCRYPTION_KEY')!;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]);
  }

  private decryptWithKey(blob: Buffer, key: Buffer): string {
    const iv = blob.subarray(0, 12);
    const tag = blob.subarray(12, 28);
    const encrypted = blob.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  }

  private decryptSecret(blob: Buffer): string {
    const primaryKey = this.getEncryptionKey('MFA_ENCRYPTION_KEY')!;
    try {
      return this.decryptWithKey(blob, primaryKey);
    } catch {
      const prevKey = this.getEncryptionKey('MFA_ENCRYPTION_KEY_PREV');
      if (prevKey) {
        return this.decryptWithKey(blob, prevKey);
      }
      throw new UnauthorizedException('Unable to decrypt MFA credential');
    }
  }

  private generateTotpCode(secretHex: string, timeStepOffset = 0): string {
    const counter = Math.floor(Date.now() / 1000 / 30) + timeStepOffset;
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', Buffer.from(secretHex, 'hex')).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      (((hmac[offset] & 0x7f) << 24) |
        ((hmac[offset + 1] & 0xff) << 16) |
        ((hmac[offset + 2] & 0xff) << 8) |
        (hmac[offset + 3] & 0xff)) %
      1000000;
    return code.toString().padStart(6, '0');
  }

  private verifyTotp(secretHex: string, code: string): boolean {
    for (const offset of [-1, 0, 1]) {
      const expected = this.generateTotpCode(secretHex, offset);
      if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code.padStart(6, '0').slice(0, 6)))) {
        return true;
      }
    }
    return false;
  }

  /**
   * Bootstrap a new institution and its initial administrator account.
   * Rejects duplicate slugs so existing institutions cannot be hijacked.
   */
  async bootstrapInstitution(dto: BootstrapInstitutionDto, ip?: string) {
    const platformSettings = this.platformSettingRepo
      ? await this.platformSettingRepo.findOne({ where: { key: 'global' } }).catch(() => null)
      : null;

    if (platformSettings?.institutionRegistrationMode === InstitutionRegistrationMode.INVITE_ONLY) {
      throw new ForbiddenException(
        'Public institution registration is disabled. Contact an administrator.',
      );
    }

    const requiresApproval =
      platformSettings?.institutionRegistrationMode === InstitutionRegistrationMode.APPROVAL_REQUIRED;

    const adminEmail = validateAndNormalizeEmail(dto.adminEmail);
    const normalizedSlug =
      (dto.institutionSlug?.trim() || dto.institutionName)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'school-workspace';

    const existingInst = await this.instRepo.findOne({ where: { slug: normalizedSlug } });
    if (existingInst) {
      throw new ConflictException('Institution slug already exists');
    }
    const existingUser = await this.userRepo.findOne({ where: { email: adminEmail } });
    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    if (dto.emailVerificationToken || dto.emailOtp) {
      await this.consumeRegistrationVerification(adminEmail, dto);
    }

    const passwordHash = await this.hashPassword(dto.adminPassword);

    const { institution, user } = await this.dataSource.transaction(async (manager) => {
      const inst = manager.create(Institution, {
        name: dto.institutionName.trim(),
        slug: normalizedSlug,
        status: requiresApproval ? InstitutionStatus.PENDING : InstitutionStatus.ACTIVE,
        isActive: !requiresApproval,
        settings: { allowSelfRegistration: true, maxFileSizeBytes: 104857600 },
      });
      await manager.save(inst);

      const admin = manager.create(User, {
        institutionId: inst.id,
        email: adminEmail,
        passwordHash,
        displayName: dto.adminDisplayName.trim(),
        isActive: true,
        isVerified: true,
      });
      await manager.save(admin);

      const role = manager.create(UserRole, {
        userId: admin.id,
        institutionId: inst.id,
        roleName: RoleName.ADMIN,
        grantedBy: admin.id,
      });
      await manager.save(role);

      return { institution: inst, user: admin };
    });

    await this.auditService.log({
      institutionId: institution.id,
      actorId: user.id,
      actorEmail: user.email,
      eventType: requiresApproval ? 'INSTITUTION_REGISTRATION_PENDING' : 'INSTITUTION_BOOTSTRAPPED',
      resourceType: 'institution',
      resourceId: institution.id,
      ipAddress: ip,
    });

    await this.firestoreDataset?.upsertInstitution(institution);
    await this.firestoreDataset?.upsertUserProfile(user, [RoleName.ADMIN]);

    if (requiresApproval) {
      return {
        pendingApproval: true,
        institutionId: institution.id,
        message: 'Institution registration submitted and awaiting administrator approval.',
      };
    }

    return this.issueTokensForUser(user, [RoleName.ADMIN], ip, 'Initial Setup');
  }

  private async createUserWithRole(params: {
    institutionId: string;
    email: string;
    passwordHash: string | null;
    displayName: string;
    assignedRole: RoleName;
    isVerified: boolean;
    phone?: string | null;
    avatarUrl?: string | null;
  }): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const newUser = manager.create(User, {
        institutionId: params.institutionId,
        email: params.email,
        passwordHash: params.passwordHash ?? undefined,
        displayName: params.displayName,
        phone: params.phone ?? undefined,
        avatarUrl: params.avatarUrl ?? undefined,
        isActive: true,
        isVerified: params.isVerified,
      });
      await manager.save(newUser);

      const userRole = manager.create(UserRole, {
        userId: newUser.id,
        institutionId: params.institutionId,
        roleName: params.assignedRole,
      });
      await manager.save(userRole);

      return newUser;
    });
  }

  private async resolveWorkspace(rawSlug?: string): Promise<Institution> {
    const slug = (rawSlug || 'smartclass-workspace').toLowerCase().trim();
    let institution = await this.instRepo.findOne({
      where: { slug, isActive: true },
    });
    if (!institution && slug === 'smartclass-workspace') {
      const created = this.instRepo.create({
        name: 'SmartClass Workspace',
        slug: 'smartclass-workspace',
        settings: { allowSelfRegistration: true, maxFileSizeBytes: 104857600 },
        isActive: true,
      });
      institution = await this.instRepo.save(created);
      await this.firestoreDataset?.upsertInstitution(institution);
    }
    if (!institution) {
      throw new NotFoundException('Institution not found or inactive');
    }
    return institution;
  }

  /**
   * Sends a cryptographic 6-digit OTP to a strictly validated email address via Nodemailer SMTP.
   */
  async sendEmailOtp(dto: SendEmailOtpDto, ip?: string) {
    const email = validateAndNormalizeEmail(dto.email);
    const purpose = dto.purpose ?? EmailOtpPurpose.REGISTER;

    const existing = await this.userRepo.findOne({ where: { email } });
    if (purpose === EmailOtpPurpose.REGISTER && existing) {
      throw new ConflictException('Email already registered. Please sign in instead.');
    }
    if (purpose === EmailOtpPurpose.LOGIN && (!existing || !existing.isActive)) {
      throw new UnauthorizedException('No active SmartClass account found for that email address.');
    }

    const otpRepo = this.getOtpRepo();
    const now = new Date();

    if (otpRepo) {
      const recent = await otpRepo.findOne({
        where: { email, purpose, usedAt: IsNull() },
        order: { createdAt: 'DESC' },
      });
      if (recent && now.getTime() - new Date(recent.createdAt).getTime() < 30_000) {
        throw new BadRequestException('Please wait 30 seconds before requesting another OTP code.');
      }
    } else {
      const recent = [...this.memoryOtpStore]
        .reverse()
        .find((c) => c.email === email && c.purpose === purpose && !c.usedAt);
      if (recent && now.getTime() - recent.createdAt.getTime() < 30_000) {
        throw new BadRequestException('Please wait 30 seconds before requesting another OTP code.');
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = this.hashOtp(email, purpose, otp);
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
    const challengeId = crypto.randomUUID();

    if (otpRepo) {
      await otpRepo.save(
        otpRepo.create({
          id: challengeId,
          email,
          purpose,
          otpHash,
          verificationTokenHash: null,
          attempts: 0,
          expiresAt,
          verifiedAt: null,
          usedAt: null,
          createdAt: now,
        }),
      );
    } else {
      this.memoryOtpStore.push({
        id: challengeId,
        email,
        purpose,
        otpHash,
        verificationTokenHash: null,
        attempts: 0,
        expiresAt,
        verifiedAt: null,
        usedAt: null,
        createdAt: now,
      });
    }

    const actionLabel = purpose === EmailOtpPurpose.REGISTER ? 'account registration' : 'sign-in';
    const textBody = `Your SmartClass verification code for ${actionLabel} is: ${otp}\n\nThis code expires in 10 minutes. Never share this code with anyone.`;
    const htmlBody = `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="color:#1e293b;margin-top:0;">SmartClass Email Verification</h2>
        <p style="color:#475569;">Use the 6-digit code below to complete your ${actionLabel}:</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:6px;color:#0f766e;background:#f0fdfa;padding:16px;text-align:center;border-radius:8px;margin:16px 0;">
          ${otp}
        </div>
        <p style="color:#64748b;font-size:13px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `;

    const sent =
      (await this.notificationsService?.sendEmail(
        email,
        `Verification Code: ${otp}`,
        textBody,
        htmlBody,
      )) ?? false;

    const allowUnconfigured = this.configService.get<string>('ALLOW_DEV_EMAIL_OTP') === 'true';
    if (!sent && !allowUnconfigured) {
      if (otpRepo) {
        await otpRepo.delete(challengeId);
      } else {
        const idx = this.memoryOtpStore.findIndex((c) => c.id === challengeId);
        if (idx >= 0) this.memoryOtpStore.splice(idx, 1);
      }
      throw new ServiceUnavailableException(
        'Email OTP delivery is not configured on the server yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD in backend/.env.',
      );
    }

    await this.auditService.log({
      institutionId: existing?.institutionId ?? '00000000-0000-0000-0000-000000000000',
      actorId: existing?.id ?? null,
      actorEmail: email,
      eventType: 'EMAIL_OTP_SENT',
      resourceType: 'email_otp',
      resourceId: challengeId,
      details: { purpose, deliveredViaSmtp: sent },
      ipAddress: ip,
    }).catch(() => undefined);

    return {
      message: `6-digit verification code sent to ${email}. Valid for 10 minutes.`,
      email,
      purpose,
      expiresInSeconds: 600,
    };
  }

  private async validateChallengeOtp(email: string, purpose: EmailOtpPurpose, otp: string): Promise<string> {
    const otpRepo = this.getOtpRepo();
    const now = new Date();
    const challenge = otpRepo
      ? await otpRepo.findOne({
          where: { email, purpose, usedAt: IsNull() },
          order: { createdAt: 'DESC' },
        })
      : [...this.memoryOtpStore].reverse().find((c) => c.email === email && c.purpose === purpose && !c.usedAt);

    if (!challenge) {
      throw new UnauthorizedException('No pending OTP found for this email. Request a new code.');
    }
    if (new Date(challenge.expiresAt) <= now) {
      throw new UnauthorizedException('Verification code has expired. Please request a new code.');
    }
    if (Number(challenge.attempts) >= 5) {
      throw new UnauthorizedException('Too many invalid OTP attempts. Request a new verification code.');
    }

    const expectedHash = this.hashOtp(email, purpose, otp.trim());
    const a = Buffer.from(expectedHash, 'hex');
    const b = Buffer.from(String(challenge.otpHash), 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      if (otpRepo) {
        await otpRepo.update(challenge.id, { attempts: Number(challenge.attempts) + 1 });
      } else {
        challenge.attempts += 1;
      }
      throw new UnauthorizedException('Invalid 6-digit verification code');
    }

    return challenge.id;
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, ip?: string) {
    const email = validateAndNormalizeEmail(dto.email);
    const purpose = dto.purpose ?? EmailOtpPurpose.REGISTER;
    const challengeId = await this.validateChallengeOtp(email, purpose, dto.otp);

    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(verificationToken);
    const now = new Date();
    const otpRepo = this.getOtpRepo();

    if (otpRepo) {
      await otpRepo.update(challengeId, { verifiedAt: now, verificationTokenHash: tokenHash });
    } else {
      const ch = this.memoryOtpStore.find((c) => c.id === challengeId);
      if (ch) {
        ch.verifiedAt = now;
        ch.verificationTokenHash = tokenHash;
      }
    }

    await this.auditService.log({
      institutionId: '00000000-0000-0000-0000-000000000000',
      actorEmail: email,
      eventType: 'EMAIL_OTP_VERIFIED',
      resourceType: 'email_otp',
      resourceId: challengeId,
      details: { purpose },
      ipAddress: ip,
    }).catch(() => undefined);

    return {
      verified: true,
      email,
      verificationToken,
    };
  }

  async loginWithEmailOtp(dto: EmailOtpLoginDto, ip?: string) {
    const email = validateAndNormalizeEmail(dto.email);
    const challengeId = await this.validateChallengeOtp(email, EmailOtpPurpose.LOGIN, dto.otp);

    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Account not found');
    }

    const now = new Date();
    const otpRepo = this.getOtpRepo();
    if (otpRepo) {
      const existingCh = await otpRepo.findOne({ where: { id: challengeId } });
      await otpRepo.update(challengeId, {
        verifiedAt: existingCh?.verifiedAt ?? now,
        usedAt: now,
      });
    } else {
      const ch = this.memoryOtpStore.find((c) => c.id === challengeId);
      if (ch) {
        ch.verifiedAt = ch.verifiedAt ?? now;
        ch.usedAt = now;
      }
    }

    return this.completeUserSignIn(user, {
      mfaCode: dto.mfaCode,
      deviceName: dto.deviceName,
      ip,
      eventType: 'EMAIL_OTP_LOGIN_SUCCESS',
    });
  }

  private async consumeRegistrationVerification(
    email: string,
    dto: { emailVerificationToken?: string; emailOtp?: string },
  ): Promise<void> {
    const otpRepo = this.getOtpRepo();
    const now = new Date();

    if (dto.emailVerificationToken) {
      const tokenHash = this.hashToken(dto.emailVerificationToken);
      const challenge = otpRepo
        ? await otpRepo.findOne({
            where: {
              email,
              purpose: EmailOtpPurpose.REGISTER,
              verificationTokenHash: tokenHash,
              usedAt: IsNull(),
            },
            order: { createdAt: 'DESC' },
          })
        : this.memoryOtpStore.find(
            (c) =>
              c.email === email &&
              c.purpose === EmailOtpPurpose.REGISTER &&
              c.verificationTokenHash === tokenHash &&
              !c.usedAt,
          );

      if (!challenge || !challenge.verifiedAt || new Date(challenge.expiresAt) <= now) {
        throw new UnauthorizedException('Email verification token is invalid or expired. Verify your OTP again.');
      }

      if (otpRepo) {
        await otpRepo.update(challenge.id, { usedAt: now });
      } else {
        challenge.usedAt = now;
      }
      return;
    }

    if (dto.emailOtp) {
      const challengeId = await this.validateChallengeOtp(email, EmailOtpPurpose.REGISTER, dto.emailOtp);
      if (otpRepo) {
        await otpRepo.update(challengeId, { verifiedAt: now, usedAt: now });
      } else {
        const ch = this.memoryOtpStore.find((c) => c.id === challengeId);
        if (ch) {
          ch.verifiedAt = now;
          ch.usedAt = now;
        }
      }
      return;
    }

    throw new BadRequestException(
      'Email verification is required. Verify the 6-digit OTP sent to your email before creating an account.',
    );
  }

  /**
   * Public user registration: requires strict email validation + verified Nodemailer OTP.
   * Users can create classes (as teacher of that class) or join classes by code (as student).
   */
  async register(dto: RegisterDto, ip?: string) {
    const platformSettings = this.platformSettingRepo
      ? await this.platformSettingRepo.findOne({ where: { key: 'global' } }).catch(() => null)
      : null;
    if (platformSettings && platformSettings.allowUserSelfRegistration === false) {
      throw new ForbiddenException('Self-registration is currently disabled by platform administrators');
    }

    const email = validateAndNormalizeEmail(dto.email);
    const institution = await this.resolveWorkspace(dto.institutionSlug);

    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    await this.consumeRegistrationVerification(email, dto);

    const assignedRole =
      dto.role === SelfRegisterRole.GUARDIAN
        ? RoleName.GUARDIAN
        : dto.role === SelfRegisterRole.TEACHER
          ? RoleName.TEACHER
          : RoleName.STUDENT;

    const requireTeacherApproval = Boolean(institution.settings?.requireTeacherApproval);
    const pendingTeacher = assignedRole === RoleName.TEACHER && requireTeacherApproval;

    const passwordHash = await this.hashPassword(dto.password);

    const user = await this.dataSource.transaction(async (manager) => {
      const createdUser = manager.create(User, {
        institutionId: institution.id,
        email,
        passwordHash,
        displayName: dto.displayName.trim(),
        isActive: !pendingTeacher,
        isVerified: true,
        approvalStatus: pendingTeacher ? 'PENDING' : 'APPROVED',
      });
      await manager.save(createdUser);

      const userRole = manager.create(UserRole, {
        userId: createdUser.id,
        institutionId: institution.id,
        roleName: assignedRole,
      });
      await manager.save(userRole);
      return createdUser;
    });

    await this.firestoreDataset?.upsertUserProfile(user, [assignedRole]);

    await this.auditService.log({
      institutionId: institution.id,
      actorId: user.id,
      actorEmail: user.email,
      eventType: pendingTeacher ? 'TEACHER_REGISTRATION_PENDING' : 'USER_REGISTERED',
      resourceType: 'user',
      resourceId: user.id,
      details: { role: assignedRole, approvalStatus: user.approvalStatus },
      ipAddress: ip,
    });

    if (pendingTeacher) {
      return {
        pendingApproval: true,
        userId: user.id,
        message: 'Teacher registration submitted and awaiting School Administrator approval.',
      };
    }

    return this.issueTokensForUser(user, [assignedRole], ip);
  }

  async validateCredentials(email: string, password: string): Promise<User | null> {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: email.toLowerCase().trim() })
      .getOne();

    if (!user || !user.passwordHash) {
      return null;
    }
    const valid = await argon2.verify(user.passwordHash, password);
    return valid ? user : null;
  }

  private async completeUserSignIn(
    user: User,
    options: {
      expectedRole?: LoginRoleFilter | RoleName;
      mfaCode?: string;
      deviceName?: string;
      ip?: string;
      eventType: string;
      auditDetails?: Record<string, any>;
    },
  ) {
    if (!user.isActive) {
      if (user.approvalStatus === 'PENDING') {
        throw new ForbiddenException('Account is pending School Administrator approval');
      }
      throw new ForbiddenException('Account has been suspended by an administrator');
    }

    // Check active MFA
    const mfa = await this.mfaRepo.findOne({
      where: { userId: user.id, type: MfaType.TOTP, isActive: true },
    });
    if (mfa) {
      if (!options.mfaCode) {
        return { mfaRequired: true };
      }
      const secretHex = this.decryptSecret(mfa.secret);
      if (!this.verifyTotp(secretHex, options.mfaCode)) {
        await this.auditService.log({
          institutionId: user.institutionId,
          actorId: user.id,
          actorEmail: user.email,
          eventType: 'MFA_FAILURE',
          ipAddress: options.ip,
        });
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    const roles = await this.userRoleRepo.find({
      where: { userId: user.id, institutionId: user.institutionId },
    });
    const roleNames = roles
      .map((r) => r.roleName)
      .filter((r) => (r as string) !== 'PLATFORM_SUPER_ADMIN');

    if (roleNames.length === 0) {
      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        actorEmail: user.email,
        eventType: 'DISABLED_ROLE_LOGIN_BLOCKED',
        resourceType: 'user',
        resourceId: user.id,
        details: { actualRoles: roles.map((r) => r.roleName) },
        ipAddress: options.ip,
      });
      throw new ForbiddenException(
        'This account role is no longer supported. Sign in with a Student, Teacher, Parent, or Admin account.',
      );
    }

    if (options.expectedRole && !roleNames.includes(options.expectedRole as unknown as RoleName)) {
      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        actorEmail: user.email,
        eventType: 'ROLE_LOGIN_MISMATCH',
        resourceType: 'user',
        resourceId: user.id,
        details: { expectedRole: options.expectedRole, actualRoles: roleNames },
        ipAddress: options.ip,
      });
      throw new ForbiddenException(
        `This account is assigned ${roleNames.join(', ')}, not ${options.expectedRole}. Please select the matching role.`,
      );
    }

    if (typeof this.instRepo?.findOne === 'function') {
      const inst = await this.instRepo.findOne({ where: { id: user.institutionId } });
      if (inst && !inst.isActive) {
        throw new ForbiddenException('Your institution is currently suspended, pending approval, or deactivated');
      }
    }

    await this.userRepo.update(user.id, { lastLoginAt: new Date() });

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: options.eventType,
      resourceType: 'user',
      resourceId: user.id,
      details: options.auditDetails,
      ipAddress: options.ip,
    });

    return this.issueTokensForUser(
      user,
      roleNames,
      options.ip,
      options.deviceName,
    );
  }

  async login(dto: LoginDto, ip?: string) {
    const email = validateAndNormalizeEmail(dto.email);
    const user = await this.validateCredentials(email, dto.password);

    if (!user) {
      // Log failure if user exists for security monitoring
      const known = await this.userRepo.findOne({ where: { email } });
      if (known) {
        await this.auditService.log({
          institutionId: known.institutionId,
          actorId: known.id,
          actorEmail: email,
          eventType: 'LOGIN_FAILURE',
          resourceType: 'user',
          resourceId: known.id,
          ipAddress: ip,
        });
      }
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.completeUserSignIn(user, {
      expectedRole: dto.expectedRole,
      mfaCode: dto.mfaCode,
      deviceName: dto.deviceName,
      ip,
      eventType: 'LOGIN_SUCCESS',
    });
  }

  /**
   * Exchanges a verified Firebase ID token (Email/Password, Phone OTP, or Google Sign-In)
   * for SmartClass JWT/refresh session tokens.
   * Existing users (including Teachers/Admins) are matched by verified email or phone number.
   * New users are auto-provisioned only as STUDENT or GUARDIAN when institutionSlug is given.
   */
  async firebaseAuth(dto: FirebaseAuthDto, ip?: string) {
    const decoded = await verifyFirebaseIdToken(dto.idToken, this.configService);
    const email = decoded.email?.toLowerCase().trim();
    const phone = decoded.phone_number?.trim();
    if (!email && !phone) {
      throw new UnauthorizedException(
        'Firebase account does not include an email address or phone number',
      );
    }
    if (decoded.firebase?.sign_in_provider === 'password' && !decoded.email_verified) {
      const existingByEmail = email ? await this.userRepo.findOne({ where: { email } }) : null;
      if (!existingByEmail) {
        throw new UnauthorizedException(
          'Email address is not verified. Register with Email OTP verification first.',
        );
      }
    }

    let user = email ? await this.userRepo.findOne({ where: { email } }) : null;
    if (!user && phone) {
      user = await this.userRepo.findOne({ where: { phone } });
    }

    if (!user) {
      if (!dto.institutionSlug) {
        throw new UnauthorizedException(
          'No SmartClass account found for this credential. Enter your institution code to register first.',
        );
      }

      const institution = await this.resolveWorkspace(dto.institutionSlug);

      let assignedRole: RoleName;
      if (dto.expectedRole === LoginRoleFilter.ADMIN) {
        const existingAdminCount =
          typeof this.userRoleRepo.count === 'function'
            ? await this.userRoleRepo.count({
                where: { institutionId: institution.id, roleName: RoleName.ADMIN },
              })
            : 0;
        if (existingAdminCount > 0) {
          throw new ForbiddenException(
            'No Admin account found for this credential. Contact an existing Admin or select Student, Teacher, or Parent.',
          );
        }
        assignedRole = RoleName.ADMIN;
      } else {
        assignedRole =
          dto.role === SelfRegisterRole.GUARDIAN || dto.expectedRole === LoginRoleFilter.GUARDIAN
            ? RoleName.GUARDIAN
            : dto.role === SelfRegisterRole.TEACHER || dto.expectedRole === LoginRoleFilter.TEACHER
              ? RoleName.TEACHER
              : RoleName.STUDENT;
      }
      const accountEmail = email || `${decoded.uid}@phone.smartclass.local`;
      const resolvedName =
        dto.displayName?.trim() ||
        decoded.name?.trim() ||
        (email ? email.split('@')[0] : phone || 'SmartClass User');

      user = await this.createUserWithRole({
        institutionId: institution.id,
        email: accountEmail,
        passwordHash: null,
        displayName: resolvedName,
        assignedRole,
        isVerified: Boolean(decoded.email_verified || phone),
        phone: phone ?? null,
        avatarUrl: decoded.picture ?? null,
      });

      await this.firestoreDataset?.upsertUserProfile(user, [assignedRole]);

      await this.auditService.log({
        institutionId: institution.id,
        actorId: user.id,
        actorEmail: user.email,
        eventType: 'USER_REGISTERED',
        resourceType: 'user',
        resourceId: user.id,
        details: { provider: 'firebase', firebaseUid: decoded.uid, role: assignedRole },
        ipAddress: ip,
      });

      return this.issueTokensForUser(user, [assignedRole], ip, dto.deviceName);
    }

    const patch: Partial<User> = {};
    if ((decoded.email_verified || phone) && !user.isVerified) {
      patch.isVerified = true;
    }
    if (phone && !user.phone) {
      patch.phone = phone;
    }
    if (decoded.picture && !user.avatarUrl) {
      patch.avatarUrl = decoded.picture;
    }
    if (Object.keys(patch).length > 0) {
      await this.userRepo.update(user.id, patch);
    }

    return this.completeUserSignIn(user, {
      expectedRole: dto.expectedRole,
      mfaCode: dto.mfaCode,
      deviceName: dto.deviceName,
      ip,
      eventType: 'FIREBASE_LOGIN_SUCCESS',
      auditDetails: { firebaseUid: decoded.uid },
    });
  }

  private async issueTokensForUser(
    user: User,
    roles: RoleName[],
    ip?: string,
    deviceName?: string,
  ) {
    const rawRefreshToken = crypto.randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = this.sessionRepo.create({
      userId: user.id,
      tokenHash,
      ipAddress: ip ?? null,
      deviceInfo: deviceName ? { deviceName } : null,
      expiresAt,
    });
    await this.sessionRepo.save(session);

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      institutionId: user.institutionId,
      sessionId: session.id,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      sessionId: session.id,
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        institutionId: user.institutionId,
        roles,
      },
    };
  }

  /**
   * Session rotation: invalidates presented refresh token and issues a fresh pair.
   */
  async refreshTokens(rawRefreshToken: string, ip?: string) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    const tokenHash = this.hashToken(rawRefreshToken);
    const existingSession = await this.sessionRepo.findOne({
      where: { tokenHash },
      relations: { user: true },
    });

    if (!existingSession) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    // Refresh token theft / reuse detection: revoke ALL sessions for this user if a revoked token is re-presented
    if (existingSession.revokedAt) {
      await this.sessionRepo.update(
        { userId: existingSession.userId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      await this.auditService.log({
        institutionId: existingSession.user.institutionId,
        actorId: existingSession.userId,
        eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'session',
        resourceId: existingSession.id,
        ipAddress: ip,
      });
      throw new UnauthorizedException('Refresh token reuse detected; all sessions revoked');
    }

    if (existingSession.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    if (!existingSession.user.isActive) {
      throw new ForbiddenException('Account is suspended');
    }

    // Revoke old session (rotation)
    existingSession.revokedAt = new Date();
    await this.sessionRepo.save(existingSession);

    const roles = await this.userRoleRepo.find({
      where: {
        userId: existingSession.user.id,
        institutionId: existingSession.user.institutionId,
      },
    });

    return this.issueTokensForUser(
      existingSession.user,
      roles.map((r) => r.roleName),
      ip,
    );
  }

  async logout(userId: string, sessionId: string, institutionId: string, ip?: string) {
    await this.sessionRepo.update(
      { id: sessionId, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.auditService.log({
      institutionId,
      actorId: userId,
      eventType: 'LOGOUT',
      resourceType: 'session',
      resourceId: sessionId,
      ipAddress: ip,
    });
  }

  async listSessions(userId: string) {
    return this.sessionRepo.find({
      where: { userId, revokedAt: IsNull() },
      select: { id: true, deviceInfo: true, ipAddress: true, createdAt: true, expiresAt: true },
      order: { createdAt: 'DESC' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const res = await this.sessionRepo.update(
      { id: sessionId, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!res.affected) {
      throw new NotFoundException('Active session not found');
    }
  }

  async setupMfa(userId: string) {
    const secretHex = crypto.randomBytes(20).toString('hex');
    const encrypted = this.encryptSecret(secretHex);

    await this.mfaRepo.delete({ userId, type: MfaType.TOTP, isActive: false });
    const cred = this.mfaRepo.create({
      userId,
      type: MfaType.TOTP,
      secret: encrypted,
      isActive: false,
    });
    await this.mfaRepo.save(cred);

    return {
      mfaId: cred.id,
      secretHex,
      note: 'Use an authenticator app or verify with generated TOTP code to activate MFA.',
    };
  }

  async activateMfa(userId: string, institutionId: string, code: string) {
    const cred = await this.mfaRepo.findOne({
      where: { userId, type: MfaType.TOTP },
      order: { createdAt: 'DESC' },
    });
    if (!cred) {
      throw new NotFoundException('MFA setup not initiated');
    }
    const secretHex = this.decryptSecret(cred.secret);
    if (!this.verifyTotp(secretHex, code)) {
      throw new BadRequestException('Invalid verification code');
    }
    cred.isActive = true;
    await this.mfaRepo.save(cred);

    await this.auditService.log({
      institutionId,
      actorId: userId,
      eventType: 'MFA_ENABLED',
      resourceType: 'user',
      resourceId: userId,
    });
    return { enabled: true };
  }

  async forgotPassword(email: string, ip?: string) {
    const normalized = validateAndNormalizeEmail(email);
    const user = await this.userRepo.findOne({ where: { email: normalized } });
    // Always return uniform message to prevent user enumeration
    if (!user) {
      return { message: 'If an account with that email exists, a reset link has been generated.' };
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    const prt = this.prtRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt,
    });
    await this.prtRepo.save(prt);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'PASSWORD_RESET_REQUESTED',
      ipAddress: ip,
    });

    // In production SMTP sends rawToken; in local development only include devResetToken if SMTP failed/disabled and explicitly allowed
    const sentViaSmtp =
      (await this.notificationsService?.sendEmail(
        user.email,
        'SmartClass Password Reset Request',
        `Use this single-use token within 1 hour to reset your password:\n\n${rawToken}`,
      )) ?? false;
    const isDev = this.configService.get<string>('NODE_ENV') === 'development';
    const allowDevToken = this.configService.get<string>('ALLOW_DEV_RESET_TOKEN', 'true') === 'true';
    return {
      message: 'If an account with that email exists, a reset link has been generated.',
      ...(isDev && allowDevToken && !sentViaSmtp ? { devResetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, ip?: string) {
    const tokenHash = this.hashToken(dto.token);
    const prt = await this.prtRepo.findOne({
      where: { tokenHash, usedAt: IsNull() },
      relations: { user: true },
    });

    if (!prt || prt.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await this.hashPassword(dto.newPassword);

    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, prt.userId, { passwordHash });
      await manager.update(PasswordResetToken, prt.id, { usedAt: new Date() });
      // Revoke all active sessions on password reset
      await manager.update(Session, { userId: prt.userId, revokedAt: IsNull() }, { revokedAt: new Date() });
    });

    await this.auditService.log({
      institutionId: prt.user.institutionId,
      actorId: prt.userId,
      actorEmail: prt.user.email,
      eventType: 'PASSWORD_RESET_COMPLETED',
      ipAddress: ip,
    });

    return { message: 'Password successfully reset. Please sign in again.' };
  }

  async changePassword(userId: string, institutionId: string, dto: ChangePasswordDto) {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!user.passwordHash) {
      throw new BadRequestException('Password is managed by Firebase Authentication');
    }

    const valid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await this.hashPassword(dto.newPassword);
    await this.userRepo.update(userId, { passwordHash: newHash });

    await this.auditService.log({
      institutionId,
      actorId: userId,
      actorEmail: user.email,
      eventType: 'PASSWORD_CHANGED',
    });

    return { message: 'Password updated successfully' };
  }
}
