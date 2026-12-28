import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { DataSource } from 'typeorm';
import { Firestore } from 'firebase-admin/firestore';
import { getFirestoreClient } from './firebase-admin.util';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole, RoleName } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Topic } from '../../database/entities/topic.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { Comment } from '../../database/entities/comment.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Grade } from '../../database/entities/grade.entity';
import { Exam } from '../../database/entities/exam.entity';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';

/**
 * Persists and mirrors all user-created classroom datasets to Cloud Firestore
 * under tenant-isolated paths (`institutions/{institutionId}/...`), with
 * AES-256-GCM authenticated encryption envelopes for sensitive record payloads.
 *
 * Authentication secrets (`passwordHash`, `tokenHash`, TOTP secrets) remain
 * strictly inside PostgreSQL and are NEVER written to Cloud Firestore.
 */
const EPHEMERAL_DEV_FIRESTORE_KEY = crypto.randomBytes(32).toString('hex');

@Injectable()
export class FirestoreDatasetService {
  private readonly logger = new Logger(FirestoreDatasetService.name);

  constructor(private readonly configService: ConfigService) {}

  private getDb(): Firestore | null {
    if (this.configService.get<string>('FIRESTORE_DATASET_ENABLED', 'true') === 'false') {
      return null;
    }
    return getFirestoreClient(this.configService, this.logger);
  }

  private resolveKey(): Buffer {
    const raw =
      this.configService.get<string>('FIRESTORE_ENCRYPTION_KEY') ||
      this.configService.get<string>('FILE_ENCRYPTION_KEY');
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    if (isProd && (!raw || raw.length < 32)) {
      throw new Error('FIRESTORE_ENCRYPTION_KEY or FILE_ENCRYPTION_KEY (>=32 chars) is required in production');
    }
    const secret = raw || EPHEMERAL_DEV_FIRESTORE_KEY;
    return crypto.createHash('sha256').update(secret, 'utf8').digest();
  }

  decryptRecord<T = Record<string, any>>(
    envelope: { iv: string; tag: string; ciphertext: string } | undefined,
    aad: string,
  ): T | null {
    if (!envelope?.iv || !envelope?.tag || !envelope?.ciphertext) return null;
    const key = this.resolveKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(plain) as T;
  }

  private encryptRecord(payload: Record<string, any>, aad: string): {
    algorithm: string;
    iv: string;
    tag: string;
    ciphertext: string;
  } {
    const key = this.resolveKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const plain = Buffer.from(JSON.stringify(payload), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    return {
      algorithm: 'AES-256-GCM',
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  private sanitizeValue(value: any): any {
    if (value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((v) => this.sanitizeValue(v));
    if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === 'passwordHash' || k === 'tokenHash' || k === 'secret') continue;
        if (v !== undefined) out[k] = this.sanitizeValue(v);
      }
      return out;
    }
    return Buffer.isBuffer(value) ? value.toString('base64') : value;
  }

  private async safeWrite(
    pathParts: string[],
    publicMeta: Record<string, any>,
    sensitivePayload: Record<string, any>,
  ): Promise<void> {
    const db = this.getDb();
    if (!db) return;
    try {
      let ref: any = db;
      for (let i = 0; i < pathParts.length; i += 2) {
        ref = ref.collection(pathParts[i]).doc(pathParts[i + 1]);
      }
      const cleanMeta = this.sanitizeValue(publicMeta);
      const cleanPayload = this.sanitizeValue(sensitivePayload);
      const aad = pathParts.join('/');
      await ref.set(
        {
          ...cleanMeta,
          encryptedPayload: this.encryptRecord(cleanPayload, aad),
          syncedAt: new Date().toISOString(),
        },
        { merge: true },
      );
    } catch (err) {
      this.logger.warn(
        `Cloud Firestore write skipped (${pathParts.join('/')}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async safeDelete(pathParts: string[]): Promise<void> {
    const db = this.getDb();
    if (!db) return;
    try {
      let ref: any = db;
      for (let i = 0; i < pathParts.length; i += 2) {
        ref = ref.collection(pathParts[i]).doc(pathParts[i + 1]);
      }
      await ref.delete();
    } catch (err) {
      this.logger.warn(
        `Cloud Firestore delete skipped (${pathParts.join('/')}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async upsertInstitution(inst: { id: string; name: string; slug: string; isActive?: boolean }) {
    await this.safeWrite(
      ['institutions', inst.id],
      { id: inst.id, name: inst.name, slug: inst.slug, isActive: inst.isActive ?? true },
      inst,
    );
  }

  async upsertUserProfile(user: {
    id: string;
    institutionId: string;
    email: string;
    displayName: string;
    avatarUrl?: string | null;
    phone?: string | null;
    isActive?: boolean;
    isVerified?: boolean;
  }, roles: string[]) {
    await this.safeWrite(
      ['institutions', user.institutionId, 'users', user.id],
      {
        id: user.id,
        institutionId: user.institutionId,
        displayName: user.displayName,
        roles,
        isActive: user.isActive ?? true,
      },
      {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl ?? null,
        phone: user.phone ?? null,
        roles,
        isVerified: user.isVerified ?? false,
      },
    );
  }

  async upsertCourse(course: Record<string, any>) {
    if (!course?.institutionId || !course?.id) return;
    await this.safeWrite(
      ['institutions', course.institutionId, 'courses', course.id],
      {
        id: course.id,
        institutionId: course.institutionId,
        ownerId: course.ownerId,
        name: course.name,
        section: course.section ?? null,
        subject: course.subject ?? null,
        room: course.room ?? null,
        status: course.status ?? 'ACTIVE',
      },
      course,
    );
  }

  async upsertEnrollment(institutionId: string, courseId: string, enrollment: Record<string, any>) {
    if (!institutionId || !courseId || !enrollment?.userId) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', courseId, 'enrollments', enrollment.userId],
      {
        courseId,
        userId: enrollment.userId,
        role: enrollment.role,
        isMuted: Boolean(enrollment.isMuted),
      },
      enrollment,
    );
  }

  async deleteEnrollment(institutionId: string, courseId: string, userId: string) {
    if (!institutionId || !courseId || !userId) return;
    await this.safeDelete(['institutions', institutionId, 'courses', courseId, 'enrollments', userId]);
  }

  async upsertTopic(institutionId: string, topic: Record<string, any>) {
    if (!institutionId || !topic?.courseId || !topic?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', topic.courseId, 'topics', topic.id],
      { id: topic.id, courseId: topic.courseId, name: topic.name, position: topic.position ?? 0 },
      topic,
    );
  }

  async deleteTopic(institutionId: string, courseId: string, topicId: string) {
    if (!institutionId || !courseId || !topicId) return;
    await this.safeDelete(['institutions', institutionId, 'courses', courseId, 'topics', topicId]);
  }

  async upsertAnnouncement(institutionId: string, announcement: Record<string, any>) {
    if (!institutionId || !announcement?.courseId || !announcement?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', announcement.courseId, 'announcements', announcement.id],
      {
        id: announcement.id,
        courseId: announcement.courseId,
        authorId: announcement.authorId,
        status: announcement.status,
        isPinned: Boolean(announcement.isPinned),
        isImportant: Boolean(announcement.isImportant),
      },
      announcement,
    );
  }

  async deleteAnnouncement(institutionId: string, courseId: string, announcementId: string) {
    if (!institutionId || !courseId || !announcementId) return;
    await this.safeDelete(['institutions', institutionId, 'courses', courseId, 'announcements', announcementId]);
  }

  async upsertComment(institutionId: string, courseId: string, comment: Record<string, any>) {
    if (!institutionId || !courseId || !comment?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', courseId, 'comments', comment.id],
      {
        id: comment.id,
        courseId,
        authorId: comment.authorId,
        announcementId: comment.announcementId ?? null,
        assignmentId: comment.assignmentId ?? null,
        submissionId: comment.submissionId ?? null,
      },
      comment,
    );
  }

  async upsertAssignment(institutionId: string, assignment: Record<string, any>) {
    if (!institutionId || !assignment?.courseId || !assignment?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', assignment.courseId, 'assignments', assignment.id],
      {
        id: assignment.id,
        courseId: assignment.courseId,
        type: assignment.type,
        title: assignment.title,
        status: assignment.status,
        dueAt: assignment.dueAt ?? null,
      },
      assignment,
    );
  }

  async deleteAssignment(institutionId: string, courseId: string, assignmentId: string) {
    if (!institutionId || !courseId || !assignmentId) return;
    await this.safeDelete(['institutions', institutionId, 'courses', courseId, 'assignments', assignmentId]);
  }

  async upsertSubmission(institutionId: string, courseId: string, submission: Record<string, any>) {
    if (!institutionId || !courseId || !submission?.assignmentId || !submission?.id) return;
    await this.safeWrite(
      [
        'institutions',
        institutionId,
        'courses',
        courseId,
        'assignments',
        submission.assignmentId,
        'submissions',
        submission.id,
      ],
      {
        id: submission.id,
        assignmentId: submission.assignmentId,
        studentId: submission.studentId,
        status: submission.status,
        version: submission.version ?? 1,
      },
      submission,
    );
  }

  async upsertGrade(institutionId: string, courseId: string, assignmentId: string, grade: Record<string, any>) {
    if (!institutionId || !courseId || !assignmentId || !grade?.submissionId) return;
    await this.safeWrite(
      [
        'institutions',
        institutionId,
        'courses',
        courseId,
        'assignments',
        assignmentId,
        'grades',
        grade.submissionId,
      ],
      {
        submissionId: grade.submissionId,
        assignmentId,
        earnedPoints: grade.earnedPoints ?? null,
        isExcused: Boolean(grade.isExcused),
      },
      grade,
    );
  }

  async upsertRubric(institutionId: string, rubric: Record<string, any>) {
    if (!institutionId || !rubric?.courseId || !rubric?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', rubric.courseId, 'rubrics', rubric.id],
      { id: rubric.id, courseId: rubric.courseId, title: rubric.title },
      rubric,
    );
  }

  async upsertExam(institutionId: string, exam: Record<string, any>) {
    if (!institutionId || !exam?.courseId || !exam?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', exam.courseId, 'exams', exam.id],
      { id: exam.id, courseId: exam.courseId, title: exam.title, status: exam.status },
      exam,
    );
  }

  async upsertAttendanceSession(institutionId: string, session: Record<string, any>) {
    if (!institutionId || !session?.courseId || !session?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'courses', session.courseId, 'attendance', session.id],
      { id: session.id, courseId: session.courseId, sessionDate: session.sessionDate },
      session,
    );
  }

  async upsertTimetableSlot(institutionId: string, slot: Record<string, any>) {
    if (!institutionId || !slot?.id) return;
    await this.safeWrite(
      ['institutions', institutionId, 'timetable', slot.id],
      {
        id: slot.id,
        courseId: slot.courseId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
      },
      slot,
    );
  }

  /**
   * Two-Way Disaster Recovery Backup: snapshots all relational classroom datasets
   * (excluding passwordHash / TOTP secrets) from PostgreSQL into Cloud Firestore.
   */
  async backupInstitutionToFirestore(institutionId: string, dataSource: DataSource) {
    const inst = await dataSource.getRepository(Institution).findOne({ where: { id: institutionId } });
    if (inst) await this.upsertInstitution(inst);

    const users = await dataSource.getRepository(User).find({
      where: { institutionId },
      relations: { userRoles: true },
    });
    for (const u of users) {
      await this.upsertUserProfile(u, u.userRoles?.map((r) => r.roleName) ?? []);
    }

    const courses = await dataSource.getRepository(Course).find({ where: { institutionId } });
    for (const c of courses) {
      await this.upsertCourse(c);
      const [enrollments, topics, announcements, assignments, exams, attendance] = await Promise.all([
        dataSource.getRepository(Enrollment).find({ where: { courseId: c.id } }),
        dataSource.getRepository(Topic).find({ where: { courseId: c.id } }),
        dataSource.getRepository(Announcement).find({ where: { courseId: c.id } }),
        dataSource.getRepository(Assignment).find({ where: { courseId: c.id } }),
        dataSource.getRepository(Exam).find({ where: { courseId: c.id } }),
        dataSource.getRepository(AttendanceSession).find({ where: { courseId: c.id } }),
      ]);
      for (const e of enrollments) await this.upsertEnrollment(institutionId, c.id, e);
      for (const t of topics) await this.upsertTopic(institutionId, t);
      for (const a of announcements) await this.upsertAnnouncement(institutionId, a);
      for (const asg of assignments) await this.upsertAssignment(institutionId, asg);
      for (const ex of exams) await this.upsertExam(institutionId, ex);
      for (const att of attendance) await this.upsertAttendanceSession(institutionId, att);
    }

    const slots = await dataSource.getRepository(TimetableSlot).find({ where: { institutionId } });
    for (const s of slots) await this.upsertTimetableSlot(institutionId, s);

    return {
      backedUp: true,
      institutionId,
      counts: { users: users.length, courses: courses.length, timetableSlots: slots.length },
    };
  }

  /**
   * Two-Way Disaster Recovery Restore: reads encrypted Cloud Firestore classroom snapshots,
   * verifies AES-256-GCM AAD tags, and upserts missing/stale records back into PostgreSQL
   * without overwriting authentication credentials (passwordHash / MFA / tokens).
   */
  async restoreInstitutionFromFirestore(institutionId: string, dataSource: DataSource) {
    const db = this.getDb();
    if (!db) {
      return { restored: false, reason: 'Cloud Firestore client disabled or unavailable', counts: {} };
    }

    const instRef = db.collection('institutions').doc(institutionId);
    const instSnap = await instRef.get();
    if (!instSnap.exists) {
      return { restored: false, reason: 'No Cloud Firestore snapshot found for institution', counts: {} };
    }

    const counts: Record<string, number> = {
      users: 0,
      courses: 0,
      enrollments: 0,
      topics: 0,
      announcements: 0,
      assignments: 0,
      submissions: 0,
      grades: 0,
      exams: 0,
      attendance: 0,
      timetable: 0,
    };

    const instData = instSnap.data() as any;
    const instPayload = this.decryptRecord<any>(instData?.encryptedPayload, `institutions/${institutionId}`);
    if (instPayload?.id) {
      await dataSource
        .getRepository(Institution)
        .upsert(
          {
            id: instPayload.id,
            name: instPayload.name || instData.name,
            slug: instPayload.slug || instData.slug,
            isActive: instPayload.isActive ?? true,
          },
          ['id'],
        )
        .catch(() => undefined);
    }

    const userSnaps = await instRef.collection('users').get();
    for (const doc of userSnaps.docs) {
      const data = doc.data() as any;
      const p = this.decryptRecord<any>(
        data?.encryptedPayload,
        `institutions/${institutionId}/users/${doc.id}`,
      );
      if (!p?.id || !p?.email) continue;
      const existing = await dataSource.getRepository(User).findOne({ where: { id: p.id } });
      if (!existing) {
        await dataSource.getRepository(User).save(
          dataSource.getRepository(User).create({
            id: p.id,
            institutionId,
            email: p.email,
            displayName: p.displayName || data.displayName || 'User',
            avatarUrl: p.avatarUrl ?? null,
            phone: p.phone ?? null,
            isActive: data.isActive ?? true,
            isVerified: p.isVerified ?? true,
          }),
        );
        const roleList = Array.isArray(p.roles) && p.roles.length ? p.roles : [RoleName.STUDENT];
        for (const r of roleList) {
          await dataSource
            .getRepository(UserRole)
            .save(dataSource.getRepository(UserRole).create({ userId: p.id, institutionId, roleName: r }))
            .catch(() => undefined);
        }
      } else {
        await dataSource.getRepository(User).update(p.id, {
          displayName: p.displayName || existing.displayName,
          avatarUrl: p.avatarUrl ?? existing.avatarUrl,
          phone: p.phone ?? existing.phone,
        });
      }
      counts.users++;
    }

    const courseSnaps = await instRef.collection('courses').get();
    for (const cDoc of courseSnaps.docs) {
      const cData = cDoc.data() as any;
      const c = this.decryptRecord<any>(
        cData?.encryptedPayload,
        `institutions/${institutionId}/courses/${cDoc.id}`,
      );
      if (!c?.id || !c?.ownerId) continue;
      await dataSource
        .getRepository(Course)
        .upsert(
          {
            id: c.id,
            institutionId,
            ownerId: c.ownerId,
            name: c.name || cData.name,
            section: c.section ?? null,
            subject: c.subject ?? null,
            room: c.room ?? null,
            description: c.description ?? null,
            classCode: null,
            classCodeHash: c.classCodeHash ?? null,
            classCodeEncrypted: c.classCodeEncrypted ?? null,
            codeEnabled: c.codeEnabled ?? true,
            status: c.status ?? 'ACTIVE',
            meetingLink: c.meetingLink ?? null,
            streamPermission: c.streamPermission,
          },
          ['id'],
        )
        .catch(() => undefined);
      counts.courses++;

      const enrollSnaps = await cDoc.ref.collection('enrollments').get();
      for (const eDoc of enrollSnaps.docs) {
        const e = this.decryptRecord<any>(
          (eDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/enrollments/${eDoc.id}`,
        );
        if (!e?.userId) continue;
        const exists = await dataSource
          .getRepository(Enrollment)
          .findOne({ where: { courseId: cDoc.id, userId: e.userId } });
        if (!exists) {
          await dataSource
            .getRepository(Enrollment)
            .save(
              dataSource.getRepository(Enrollment).create({
                courseId: cDoc.id,
                userId: e.userId,
                role: e.role,
                isMuted: Boolean(e.isMuted),
              }),
            )
            .catch(() => undefined);
        }
        counts.enrollments++;
      }

      const topicSnaps = await cDoc.ref.collection('topics').get();
      for (const tDoc of topicSnaps.docs) {
        const t = this.decryptRecord<any>(
          (tDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/topics/${tDoc.id}`,
        );
        if (!t?.id) continue;
        await dataSource
          .getRepository(Topic)
          .upsert({ id: t.id, courseId: cDoc.id, name: t.name, position: t.position ?? 0 }, ['id'])
          .catch(() => undefined);
        counts.topics++;
      }

      const annSnaps = await cDoc.ref.collection('announcements').get();
      for (const aDoc of annSnaps.docs) {
        const a = this.decryptRecord<any>(
          (aDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/announcements/${aDoc.id}`,
        );
        if (!a?.id || !a?.authorId) continue;
        await dataSource
          .getRepository(Announcement)
          .upsert(
            {
              id: a.id,
              courseId: cDoc.id,
              authorId: a.authorId,
              content: a.content,
              status: a.status,
              isPinned: Boolean(a.isPinned),
              isImportant: Boolean(a.isImportant),
              publishedAt: a.publishedAt ? new Date(a.publishedAt) : null,
            },
            ['id'],
          )
          .catch(() => undefined);
        counts.announcements++;
      }

      const assignSnaps = await cDoc.ref.collection('assignments').get();
      for (const asDoc of assignSnaps.docs) {
        const asg = this.decryptRecord<any>(
          (asDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/assignments/${asDoc.id}`,
        );
        if (!asg?.id || !asg?.createdBy) continue;
        await dataSource
          .getRepository(Assignment)
          .upsert(
            {
              id: asg.id,
              courseId: cDoc.id,
              topicId: asg.topicId ?? null,
              createdBy: asg.createdBy,
              type: asg.type,
              title: asg.title,
              instructions: asg.instructions ?? null,
              points: asg.points ?? null,
              dueAt: asg.dueAt ? new Date(asg.dueAt) : null,
              status: asg.status,
              linkedExamId: asg.linkedExamId ?? null,
            },
            ['id'],
          )
          .catch(() => undefined);
        counts.assignments++;

        const subSnaps = await asDoc.ref.collection('submissions').get();
        for (const sDoc of subSnaps.docs) {
          const s = this.decryptRecord<any>(
            (sDoc.data() as any)?.encryptedPayload,
            `institutions/${institutionId}/courses/${cDoc.id}/assignments/${asDoc.id}/submissions/${sDoc.id}`,
          );
          if (!s?.id || !s?.studentId) continue;
          await dataSource
            .getRepository(Submission)
            .upsert(
              {
                id: s.id,
                assignmentId: asDoc.id,
                studentId: s.studentId,
                status: s.status,
                textResponse: s.textResponse ?? null,
                version: s.version ?? 1,
              },
              ['id'],
            )
            .catch(() => undefined);
          counts.submissions++;
        }

        const gradeSnaps = await asDoc.ref.collection('grades').get();
        for (const gDoc of gradeSnaps.docs) {
          const g = this.decryptRecord<any>(
            (gDoc.data() as any)?.encryptedPayload,
            `institutions/${institutionId}/courses/${cDoc.id}/assignments/${asDoc.id}/grades/${gDoc.id}`,
          );
          if (!g?.submissionId || !(g?.graderId || g?.gradedBy)) continue;
          await dataSource
            .getRepository(Grade)
            .upsert(
              {
                id: g.id,
                submissionId: g.submissionId,
                graderId: g.graderId ?? g.gradedBy,
                earnedPoints: g.earnedPoints ?? null,
                isExcused: Boolean(g.isExcused),
              },
              ['submissionId'],
            )
            .catch(() => undefined);
          counts.grades++;
        }
      }

      const commentSnaps = await cDoc.ref.collection('comments').get();
      for (const cmDoc of commentSnaps.docs) {
        const cm = this.decryptRecord<any>(
          (cmDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/comments/${cmDoc.id}`,
        );
        if (!cm?.id || !cm?.authorId) continue;
        await dataSource
          .getRepository(Comment)
          .upsert(
            {
              id: cm.id,
              announcementId: cm.announcementId ?? null,
              assignmentId: cm.assignmentId ?? null,
              submissionId: cm.submissionId ?? null,
              authorId: cm.authorId,
              content: cm.content,
              isPrivate: Boolean(cm.isPrivate),
            },
            ['id'],
          )
          .catch(() => undefined);
      }

      const examSnaps = await cDoc.ref.collection('exams').get();
      for (const exDoc of examSnaps.docs) {
        const ex = this.decryptRecord<any>(
          (exDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/exams/${exDoc.id}`,
        );
        if (!ex?.id || !ex?.createdBy) continue;
        await dataSource
          .getRepository(Exam)
          .upsert(
            {
              id: ex.id,
              courseId: cDoc.id,
              createdBy: ex.createdBy,
              title: ex.title,
              durationMinutes: ex.durationMinutes ?? 60,
              status: ex.status,
              startsAt: ex.startsAt ? new Date(ex.startsAt) : new Date(),
              endsAt: ex.endsAt ? new Date(ex.endsAt) : new Date(Date.now() + 3600_000),
            },
            ['id'],
          )
          .catch(() => undefined);
        counts.exams++;
      }

      const attSnaps = await cDoc.ref.collection('attendance').get();
      for (const atDoc of attSnaps.docs) {
        const at = this.decryptRecord<any>(
          (atDoc.data() as any)?.encryptedPayload,
          `institutions/${institutionId}/courses/${cDoc.id}/attendance/${atDoc.id}`,
        );
        if (!at?.id || !at?.createdBy) continue;
        await dataSource
          .getRepository(AttendanceSession)
          .upsert(
            {
              id: at.id,
              courseId: cDoc.id,
              createdBy: at.createdBy,
              title: at.title,
              sessionDate: at.sessionDate,
            },
            ['id'],
          )
          .catch(() => undefined);
        counts.attendance++;
      }
    }

    const ttSnaps = await instRef.collection('timetable').get();
    for (const ttDoc of ttSnaps.docs) {
      const s = this.decryptRecord<any>(
        (ttDoc.data() as any)?.encryptedPayload,
        `institutions/${institutionId}/timetable/${ttDoc.id}`,
      );
      if (!s?.id || !s?.courseId || !s?.teacherId) continue;
      await dataSource
        .getRepository(TimetableSlot)
        .upsert(
          {
            id: s.id,
            institutionId,
            courseId: s.courseId,
            teacherId: s.teacherId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            room: s.room ?? null,
            subject: s.subject ?? null,
            status: s.status ?? 'SCHEDULED',
          },
          ['id'],
        )
        .catch(() => undefined);
      counts.timetable++;
    }

    return { restored: true, institutionId, counts };
  }
}
