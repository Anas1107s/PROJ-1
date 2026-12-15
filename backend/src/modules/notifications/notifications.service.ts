import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Repository, IsNull } from 'typeorm';
import {
  IsBoolean, IsEnum, IsOptional, IsString, IsUUID, Matches
} from 'class-validator';
import { getMessaging } from 'firebase-admin/messaging';
import * as nodemailer from 'nodemailer';
import { ensureFirebaseAdmin } from '../../common/firebase/firebase-admin.util';

import {
  Notification,
  NotificationCategory,
  NotificationPriority,
} from '../../database/entities/notification.entity';
import { NotificationSetting } from '../../database/entities/notification-setting.entity';
import { FcmToken } from '../../database/entities/fcm-token.entity';
import { User } from '../../database/entities/user.entity';

export class RegisterFcmTokenDto {
  @IsString() token: string;
  @IsOptional() @IsString() deviceId?: string;
  @IsOptional() @IsString() platform?: string;
}

export class UpdateNotificationSettingDto {
  @IsOptional() @IsUUID() courseId?: string | null;
  @IsOptional() @IsEnum(NotificationCategory) category?: NotificationCategory | null;
  @IsOptional() @IsBoolean() pushEnabled?: boolean;
  @IsOptional() @IsBoolean() emailEnabled?: boolean;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) quietStart?: string | null;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) quietEnd?: string | null;
  @IsOptional() @IsBoolean() dailyDigest?: boolean;
}

export interface DispatchNotificationInput {
  userId: string;
  courseId?: string | null;
  category: NotificationCategory;
  priority?: NotificationPriority;
  title: string;
  body: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseReady = false;
  private mailTransporter: nodemailer.Transporter | null = null;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Notification) private readonly notifRepo: Repository<Notification>,
    @InjectRepository(NotificationSetting) private readonly settingRepo: Repository<NotificationSetting>,
    @InjectRepository(FcmToken) private readonly fcmRepo: Repository<FcmToken>,
    @Optional() @InjectRepository(User) private readonly userRepo?: Repository<User>,
  ) {
    this.initFirebase();
    this.initMailer();
  }

  private initMailer() {
    const host = this.configService.get<string>('SMTP_HOST');
    const user = this.configService.get<string>('SMTP_USER');
    const pass =
      this.configService.get<string>('SMTP_PASSWORD') ||
      this.configService.get<string>('SMTP_PASS');
    if (host && user && pass && !pass.includes('CHANGE_THIS') && !pass.includes('REPLACE_WITH')) {
      this.mailTransporter = nodemailer.createTransport({
        host,
        port: Number(this.configService.get<number>('SMTP_PORT', 587)),
        secure: this.configService.get<string>('SMTP_SECURE', 'false') === 'true',
        auth: { user, pass },
      });
    } else {
      this.logger.warn('SMTP credentials not configured; email notification fallback disabled in this environment.');
    }
  }

  private initFirebase() {
    this.firebaseReady = ensureFirebaseAdmin(this.configService, this.logger);
    if (!this.firebaseReady) {
      this.logger.warn('Firebase Admin SDK not configured; push dispatch will remain local-only until credentials are provided.');
    }
  }

  private isInQuietHours(quietStart?: string | null, quietEnd?: string | null): boolean {
    if (!quietStart || !quietEnd) return false;
    const now = new Date();
    const cur = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (quietStart <= quietEnd) {
      return cur >= quietStart && cur <= quietEnd;
    }
    // Overnight quiet hours e.g. 22:00 -> 07:00
    return cur >= quietStart || cur <= quietEnd;
  }

  /**
   * Idempotent notification dispatch respecting per-class/category settings, quiet hours, and priority.
   */
  async dispatch(input: DispatchNotificationInput): Promise<Notification | null> {
    // Idempotency check prevents duplicate notifications
    const existing = await this.notifRepo.findOne({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      return existing;
    }

    // Resolve most specific preference: (course+category) -> (course) -> (category) -> (global)
    const settings = await this.settingRepo.find({ where: { userId: input.userId } });
    const pref =
      settings.find((s) => s.courseId === input.courseId && s.category === input.category) ||
      settings.find((s) => s.courseId === input.courseId && !s.category) ||
      settings.find((s) => !s.courseId && s.category === input.category) ||
      settings.find((s) => !s.courseId && !s.category);

    const priority = input.priority ?? NotificationPriority.NORMAL;
    const notif = this.notifRepo.create({
      userId: input.userId,
      courseId: input.courseId ?? null,
      category: input.category,
      priority,
      title: input.title,
      body: input.body,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      idempotencyKey: input.idempotencyKey,
      digestSent: false,
    });
    const saved = await this.notifRepo.save(notif);

    const pushEnabled = pref ? pref.pushEnabled : true;
    const dailyDigest = pref ? pref.dailyDigest : false;
    const quiet = pref ? this.isInQuietHours(pref.quietStart, pref.quietEnd) : false;

    // High priority bypasses digest delay; quiet hours suppress push unless HIGH priority
    if (pushEnabled && (!dailyDigest || priority === NotificationPriority.HIGH) && (!quiet || priority === NotificationPriority.HIGH)) {
      await this.sendFcmPush(input.userId, input.title, input.body, {
        notificationId: saved.id,
        category: input.category,
        courseId: input.courseId || '',
        referenceType: input.referenceType || '',
        referenceId: input.referenceId || '',
      });
    }

    const emailEnabled = pref ? pref.emailEnabled : priority === NotificationPriority.HIGH;
    if (emailEnabled && (!quiet || priority === NotificationPriority.HIGH)) {
      await this.sendEmailFallback(input.userId, input.title, input.body);
    }

    return saved;
  }

  async sendEmail(
    toEmail: string,
    subject: string,
    textBody: string,
    htmlBody?: string,
  ): Promise<boolean> {
    if (!this.mailTransporter || !toEmail) return false;
    try {
      const smtpUser = this.configService.get<string>('SMTP_USER');
      const from = this.configService.get<string>(
        'EMAIL_FROM',
        smtpUser ? `SmartClass LMS <${smtpUser}>` : 'SmartClass LMS <noreply@smartclass.edu>',
      );
      await this.mailTransporter.sendMail({
        from,
        to: toEmail,
        subject: `[SmartClass] ${subject}`,
        text: textBody,
        ...(htmlBody ? { html: htmlBody } : {}),
      });
      return true;
    } catch (e) {
      this.logger.warn(`Email dispatch failed for ${toEmail}: ${e}`);
      return false;
    }
  }

  getEmailStatus() {
    return {
      smtpConfigured: Boolean(this.mailTransporter),
      host: this.configService.get<string>('SMTP_HOST') || null,
      from: this.configService.get<string>('EMAIL_FROM', 'SmartClass LMS <noreply@smartclass.edu>'),
    };
  }

  private async sendEmailFallback(userId: string, title: string, body: string) {
    if (!this.mailTransporter || !this.userRepo) return;
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (user?.email && !user.email.endsWith('.local')) {
      await this.sendEmail(user.email, title, body);
    }
  }

  private async sendFcmPush(userId: string, title: string, body: string, data: Record<string, string>) {
    if (!this.firebaseReady) return;
    const tokens = await this.fcmRepo.find({ where: { userId } });
    if (tokens.length === 0) return;

    try {
      await getMessaging().sendEachForMulticast({
        tokens: tokens.map((t) => t.token),
        notification: { title, body },
        data,
      });
    } catch (e) {
      this.logger.warn(`FCM dispatch failed for user ${userId}: ${e}`);
    }
  }

  async listForUser(userId: string, unreadOnly = false, limit = 50, offset = 0) {
    const qb = this.notifRepo
      .createQueryBuilder('n')
      .where('n.userId = :userId', { userId })
      .orderBy('n.createdAt', 'DESC');

    if (unreadOnly) {
      qb.andWhere('n.isRead = false');
    }
    const [items, total] = await qb.take(Math.min(limit, 100)).skip(offset).getManyAndCount();
    const unreadCount = await this.notifRepo.count({ where: { userId, isRead: false } });
    return { items, total, unreadCount };
  }

  async markRead(userId: string, notificationId: string, isRead = true) {
    await this.notifRepo.update({ id: notificationId, userId }, { isRead });
    return { id: notificationId, isRead };
  }

  async markAllRead(userId: string) {
    await this.notifRepo.update({ userId, isRead: false }, { isRead: true });
    return { markedAllRead: true };
  }

  async getSettings(userId: string) {
    return this.settingRepo.find({ where: { userId } });
  }

  async upsertSetting(userId: string, dto: UpdateNotificationSettingDto) {
    const existing = await this.settingRepo.findOne({
      where: {
        userId,
        courseId: dto.courseId ?? IsNull(),
        category: dto.category ?? IsNull(),
      },
    });
    if (existing) {
      if (dto.pushEnabled != null) existing.pushEnabled = dto.pushEnabled;
      if (dto.emailEnabled != null) existing.emailEnabled = dto.emailEnabled;
      if (dto.dailyDigest != null) existing.dailyDigest = dto.dailyDigest;
      if (dto.quietStart !== undefined) existing.quietStart = dto.quietStart;
      if (dto.quietEnd !== undefined) existing.quietEnd = dto.quietEnd;
      return this.settingRepo.save(existing);
    }
    const created = this.settingRepo.create({
      userId,
      courseId: dto.courseId ?? null,
      category: dto.category ?? null,
      pushEnabled: dto.pushEnabled ?? true,
      emailEnabled: dto.emailEnabled ?? true,
      quietStart: dto.quietStart ?? null,
      quietEnd: dto.quietEnd ?? null,
      dailyDigest: dto.dailyDigest ?? false,
    });
    return this.settingRepo.save(created);
  }

  async registerFcmToken(userId: string, dto: RegisterFcmTokenDto) {
    const existing = await this.fcmRepo.findOne({ where: { token: dto.token } });
    if (existing) {
      existing.userId = userId;
      existing.deviceId = dto.deviceId ?? existing.deviceId;
      return this.fcmRepo.save(existing);
    }
    return this.fcmRepo.save(
      this.fcmRepo.create({
        userId,
        token: dto.token,
        deviceId: dto.deviceId ?? null,
        platform: dto.platform ?? 'ANDROID',
      }),
    );
  }

  /**
   * Daily digest job at 18:00 server time for users who enabled dailyDigest.
   */
  @Cron('0 18 * * *')
  async processDailyDigest() {
    const digestUsers = await this.settingRepo.find({ where: { dailyDigest: true } });
    const userIds = Array.from(new Set(digestUsers.map((s) => s.userId)));
    for (const userId of userIds) {
      const pending = await this.notifRepo.find({
        where: { userId, digestSent: false, isRead: false },
      });
      if (pending.length > 0) {
        await this.sendFcmPush(
          userId,
          'SmartClass Daily Digest',
          `You have ${pending.length} unread class updates today.`,
          { category: 'DIGEST' },
        );
        await this.notifRepo.update({ userId, digestSent: false }, { digestSent: true });
      }
    }
  }
}
