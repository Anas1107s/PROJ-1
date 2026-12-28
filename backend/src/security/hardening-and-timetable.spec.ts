import { ConflictException, BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { AuthService } from '../modules/auth/auth.service';
import { SubmissionsService } from '../modules/submissions/submissions.service';
import { TimetableService } from '../modules/timetable/timetable.service';
import { FilesService } from '../modules/files/files.service';
import { ExamsService } from '../modules/exams/exams.service';
import { ClassesService } from '../modules/classes/classes.service';
import { AssignmentsService } from '../modules/assignments/assignments.service';
import { GuardianService } from '../modules/guardian/guardian.service';
import { UsersService } from '../modules/users/users.service';
import { SecureChannelService } from './secure-channel.service';
import { InputSanitizationMiddleware } from './input-sanitization.middleware';
import { GradingService } from '../modules/grading/grading.service';
import { IntegrationsService } from '../modules/integrations/integrations.service';
import * as firebaseAdminUtil from '../common/firebase/firebase-admin.util';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as crypto from 'crypto';
import { AttemptStatus } from '../database/entities/exam-attempt.entity';
import { ClassStatus } from '../database/entities/course.entity';
import { GuardianStatus } from '../database/entities/guardian-relationship.entity';
import { SubmissionStatus } from '../database/entities/submission.entity';
import { AssignmentStatus } from '../database/entities/assignment.entity';
import { EnrollmentRole } from '../database/entities/enrollment.entity';
import { RoleName } from '../database/entities/user-role.entity';
import { TimetableStatus } from '../database/entities/timetable-slot.entity';

describe('Security Hardening, Offline Conflict & Academic Timetable', () => {
  it('supports independent MFA_ENCRYPTION_KEY and MFA_ENCRYPTION_KEY_PREV zero-downtime rotation', () => {
    const cfgOld: any = {
      get: (k: string, d?: any) => {
        if (k === 'JWT_ACCESS_SECRET') return 'jwt-secret-distinct-32-characters!';
        if (k === 'MFA_ENCRYPTION_KEY') return 'old-independent-mfa-key-32-chars!!';
        if (k === 'NODE_ENV') return 'production';
        return d;
      },
    };
    const svcOld = new AuthService(
      {} as any,
      {} as any,
      cfgOld,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const cipherBlob = (svcOld as any).encryptSecret('0123456789abcdef0123456789abcdef01234567');

    const cfgRotated: any = {
      get: (k: string, d?: any) => {
        if (k === 'JWT_ACCESS_SECRET') return 'jwt-secret-distinct-32-characters!';
        if (k === 'MFA_ENCRYPTION_KEY') return 'new-independent-mfa-key-32-chars!!';
        if (k === 'MFA_ENCRYPTION_KEY_PREV') return 'old-independent-mfa-key-32-chars!!';
        if (k === 'NODE_ENV') return 'production';
        return d;
      },
    };
    const svcRotated = new AuthService(
      {} as any,
      {} as any,
      cfgRotated,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const plain = (svcRotated as any).decryptSecret(cipherBlob);
    expect(plain).toBe('0123456789abcdef0123456789abcdef01234567');
  });

  it('detects offline submission version and stale assignment conflicts cleanly', async () => {
    const assignObj: any = {
      id: 'a1',
      courseId: 'c1',
      status: AssignmentStatus.PUBLISHED,
      dueAt: null,
      allowLateSubmission: true,
      updatedAt: new Date('2026-12-05T10:00:00Z'),
      course: { id: 'c1', institutionId: 'inst-1' },
    };
    const subObj: any = {
      id: 'sub1',
      assignmentId: 'a1',
      studentId: 's1',
      status: SubmissionStatus.IN_PROGRESS,
      version: 3,
    };
    const manager = {
      findOne: jest.fn().mockResolvedValue(subObj),
      save: jest.fn(),
      create: jest.fn(),
    };
    const svc = new SubmissionsService(
      { transaction: async (cb: any) => cb(manager) } as any,
      { log: jest.fn() } as any,
      { dispatch: jest.fn() } as any,
      { findOne: jest.fn() } as any,
      {} as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue(assignObj) } as any,
      { findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.STUDENT }) } as any,
      {} as any,
      {} as any,
    );

    const user: any = { id: 's1', institutionId: 'inst-1', roles: [RoleName.STUDENT] };
    await expect(
      svc.turnIn('c1', 'a1', user, { textResponse: 'Stale', expectedVersion: 1 }),
    ).rejects.toThrow(ConflictException);

    await expect(
      svc.turnIn('c1', 'a1', user, {
        textResponse: 'Stale assignment',
        expectedAssignmentUpdatedAt: '2026-12-04T10:00:00Z',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('detects teacher and classroom schedule conflicts in TimetableService', async () => {
    const existingSlot: any = {
      id: 'slot-1',
      institutionId: 'inst-1',
      courseId: 'c-other',
      teacherId: 't1',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:00',
      room: 'Room 101',
      status: TimetableStatus.SCHEDULED,
      course: { name: 'Mathematics' },
    };
    const timetableSvc = new TimetableService(
      {
        find: jest.fn().mockResolvedValue([existingSlot]),
        create: jest.fn((x) => x),
        save: jest.fn(async (x) => ({ id: 'slot-2', ...x })),
      } as any,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'c2',
          institutionId: 'inst-1',
          ownerId: 't1',
          name: 'Physics',
          room: 'Room 101',
        }),
      } as any,
      { findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.TEACHER }) } as any,
      { log: jest.fn() } as any,
    );

    const teacher: any = { id: 't1', institutionId: 'inst-1', roles: [RoleName.TEACHER] };
    await expect(
      timetableSvc.createSlot('c2', teacher, {
        dayOfWeek: 1,
        startTime: '09:30',
        endTime: '10:30',
        room: 'Room 101',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('quarantines uploads when ClamAV is enabled with fail-closed and unreachable', async () => {
    const cfg: any = {
      get: (k: string, d?: any) => {
        if (k === 'CLAMAV_ENABLED') return 'true';
        if (k === 'CLAMAV_FAIL_CLOSED') return 'true';
        if (k === 'CLAMAV_HOST') return '127.0.0.1';
        if (k === 'CLAMAV_PORT') return 59999; // Closed port
        return d;
      },
    };
    const fileRepo: any = {
      create: jest.fn((x) => ({ id: 'f1', ...x })),
      save: jest.fn(async (x) => x),
    };
    const filesSvc = new FilesService(
      cfg,
      { log: jest.fn() } as any,
      fileRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const pdfBuffer = Buffer.from('%PDF-1.4\n%clean test document');
    await expect(
      filesSvc.uploadFile(
        { id: 'u1', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any,
        { originalname: 'notes.pdf', mimetype: 'application/pdf', size: pdfBuffer.length, buffer: pdfBuffer } as any,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(fileRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'QUARANTINED' }),
    );
  });

  it('rejects exam autosave answers for non-member questions or forged option IDs', async () => {
    const attemptRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'att-1',
        studentId: 's1',
        status: AttemptStatus.IN_PROGRESS,
        startedAt: new Date(Date.now() - 60_000),
        exam: {
          durationMinutes: 60,
          endsAt: new Date(Date.now() + 3_600_000),
          examQuestions: [
            {
              questionId: 'q1',
              question: { id: 'q1', options: [{ id: 'opt-a' }, { id: 'opt-b' }] },
            },
          ],
        },
      }),
    };
    const examsSvc = new ExamsService(
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      attemptRepo,
      {} as any,
      {} as any,
      {} as any,
    );
    const student: any = { id: 's1', institutionId: 'inst-1', roles: [RoleName.STUDENT] };

    await expect(
      examsSvc.autosaveAnswer('att-1', student, { questionId: 'foreign-q', textAnswer: 'hi' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      examsSvc.autosaveAnswer('att-1', student, { questionId: 'q1', selectedOptions: ['forged-opt'] }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces course prerequisites when joining a class by code', async () => {
    const courseRepo: any = {
      findOne: jest.fn().mockImplementation(async ({ where }: any) => {
        if (where.classCode === 'MATH201') {
          return {
            id: 'c-201',
            institutionId: 'inst-1',
            name: 'Calculus II',
            status: ClassStatus.ACTIVE,
            codeEnabled: true,
            prerequisiteCourseIds: ['c-101'],
          };
        }
        if (where.id === 'c-101') return { id: 'c-101', name: 'Calculus I' };
        return null;
      }),
    };
    const classesSvc = new ClassesService(
      {} as any,
      { log: jest.fn() } as any,
      courseRepo,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      classesSvc.joinByCode({ id: 's1', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any, 'MATH201'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('records contentHistory snapshots whenever a teacher edits an assignment', async () => {
    const assignRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'a1',
        courseId: 'c1',
        title: 'Original Title',
        instructions: 'Read chapter 1',
        dueAt: null,
        status: AssignmentStatus.PUBLISHED,
        contentHistory: [],
      }),
      save: jest.fn(async (a) => a),
    };
    const assignSvc = new AssignmentsService(
      {} as any,
      {} as any,
      {} as any,
      assignRepo,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue({ id: 'c1', ownerId: 't1', institutionId: 'inst-1' }) } as any,
      { findOne: jest.fn().mockResolvedValue({ role: EnrollmentRole.TEACHER }) } as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const updated = await assignSvc.updateAssignment(
      'c1',
      'a1',
      { id: 't1', institutionId: 'inst-1', roles: [RoleName.TEACHER] } as any,
      { title: 'Updated Title', instructions: 'Read chapters 1 & 2' },
    );

    expect(updated.title).toBe('Updated Title');
    expect(updated.contentHistory).toHaveLength(1);
    expect(updated.contentHistory![0].version).toBe(1);
    expect(updated.contentHistory![0].title).toBe('Original Title');
  });

  it('requires the target student or admin to approve/revoke guardian consent', async () => {
    const relRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'rel-1',
        studentId: 's1',
        guardianId: 'g1',
        institutionId: 'inst-1',
        status: GuardianStatus.PENDING,
      }),
      save: jest.fn(async (r) => r),
    };
    const guardianSvc = new GuardianService(
      { log: jest.fn() } as any,
      relRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      guardianSvc.respondConsent(
        'rel-1',
        { id: 'other-user', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any,
        GuardianStatus.APPROVED,
      ),
    ).rejects.toThrow(ForbiddenException);

    const approved = await guardianSvc.respondConsent(
      'rel-1',
      { id: 's1', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any,
      GuardianStatus.APPROVED,
    );
    expect(approved.status).toBe(GuardianStatus.APPROVED);
  });

  it('anonymizes user profile, revokes active sessions, and audits account deletion', async () => {
    const userRepo: any = {
      findOne: jest.fn().mockResolvedValue({ id: 'u1-abcdef', institutionId: 'inst-1', isActive: true }),
      update: jest.fn().mockResolvedValue({}),
    };
    const sessionRepo: any = { update: jest.fn().mockResolvedValue({}) };
    const auditLog = jest.fn();

    const usersSvc = new UsersService(
      userRepo,
      {} as any,
      undefined,
      undefined,
      undefined,
      sessionRepo,
      { log: auditLog } as any,
    );

    const res = await usersSvc.deleteMyAccount('u1-abcdef', 'inst-1');
    expect(res).toEqual({ deactivated: true, sessionsRevoked: true });
    expect(userRepo.update).toHaveBeenCalledWith(
      'u1-abcdef',
      expect.objectContaining({ isActive: false, passwordHash: null }),
    );
    expect(sessionRepo.update).toHaveBeenCalled();
    expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'USER_ACCOUNT_DELETED' }));
  });

  it('establishes ECDH-P256 + HKDF-SHA256 E2EE sessions, encrypts/decrypts AES-256-GCM envelopes, and blocks HMAC tamper or nonce replay', () => {
    const channel = new SecureChannelService();
    const handshake = channel.getHandshakeInfo();
    expect(handshake.algorithm).toBe('ECDH-P256-HKDF-SHA256-AES-256-GCM');

    // Client generates ephemeral P-256 keypair and derives identical HKDF keys
    const clientPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const clientPubBase64 = (clientPair.publicKey.export({ type: 'spki', format: 'der' }) as Buffer).toString('base64');
    const deviceNonce = '0123456789abcdef0123456789abcdef';

    const { sessionId } = channel.negotiateSessionKey(clientPubBase64, deviceNonce, handshake.keyId);

    const serverPubKey = crypto.createPublicKey({
      key: Buffer.from(handshake.serverPublicKey, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const clientSecret = crypto.diffieHellman({ privateKey: clientPair.privateKey, publicKey: serverPubKey });
    const derived = Buffer.from(
      crypto.hkdfSync('sha256', clientSecret, Buffer.from(deviceNonce, 'utf8'), Buffer.from('SmartClass-E2EE-v1', 'utf8'), 64),
    );
    const encKey = derived.subarray(0, 32);
    const macKey = derived.subarray(32, 64);

    // Encrypt JSON request payload using client encKey
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    cipher.setAAD(Buffer.from(`${sessionId}:${timestamp}:${nonce}`, 'utf8'));
    const plainJson = JSON.stringify({ email: 'student@smartclass.edu', secret: 'Pass#1234' });
    const ciphertext = Buffer.concat([cipher.update(plainJson, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const wireBody = Buffer.from(
      JSON.stringify({
        encryptedPayload: {
          iv: iv.toString('base64'),
          tag: tag.toString('base64'),
          ciphertext: ciphertext.toString('base64'),
        },
      }),
      'utf8',
    );

    const bodyHash = crypto.createHash('sha256').update(wireBody).digest('hex');
    const canonical = `POST\n/api/v1/auth/login\n${timestamp}\n${nonce}\n${bodyHash}`;
    const signature = crypto.createHmac('sha256', macKey).update(canonical, 'utf8').digest('hex');

    channel.verifyAndTrackRequest({
      sessionId,
      timestampHeader: timestamp,
      nonce,
      signatureHex: signature,
      method: 'POST',
      originalUrl: '/api/v1/auth/login',
      rawBody: wireBody,
    });

    const parsedBody = JSON.parse(wireBody.toString('utf8'));
    const decryptedReq = channel.decryptEnvelope(sessionId, parsedBody.encryptedPayload, timestamp, nonce);
    expect(decryptedReq).toEqual({ email: 'student@smartclass.edu', secret: 'Pass#1234' });

    // Nonce replay must be rejected
    expect(() =>
      channel.verifyAndTrackRequest({
        sessionId,
        timestampHeader: timestamp,
        nonce,
        signatureHex: signature,
        method: 'POST',
        originalUrl: '/api/v1/auth/login',
        rawBody: wireBody,
      }),
    ).toThrow(/Replay detected/);

    // Response encryption & client decryption roundtrip
    const respEnv = channel.encryptResponsePayload(sessionId, { ok: true, user: 's1' });
    const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, Buffer.from(respEnv.iv, 'base64'));
    decipher.setAAD(Buffer.from(`${sessionId}:resp`, 'utf8'));
    decipher.setAuthTag(Buffer.from(respEnv.tag, 'base64'));
    const respPlain = Buffer.concat([
      decipher.update(Buffer.from(respEnv.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    expect(JSON.parse(respPlain)).toEqual({ ok: true, user: 's1' });
  });

  it('blocks prototype pollution, NUL bytes, unsafe URI schemes, CSV formula injection, and path traversal', async () => {
    const sanitizer = new InputSanitizationMiddleware();
    const maliciousProtoPayload: Record<string, any> = {};
    Object.defineProperty(maliciousProtoPayload, 'constructor', {
      value: { prototype: { isAdmin: true } },
      enumerable: true,
    });

    expect(() =>
      sanitizer.use(
        { query: {}, params: {}, body: maliciousProtoPayload } as any,
        {} as any,
        jest.fn(),
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      sanitizer.use(
        { query: {}, params: {}, body: { meetingLink: 'javascript:alert(1)' } } as any,
        {} as any,
        jest.fn(),
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      sanitizer.use(
        { query: {}, params: {}, body: { name: 'Bad\u0000Name' } } as any,
        {} as any,
        jest.fn(),
      ),
    ).toThrow(BadRequestException);

    // Path traversal rejection in FilesService
    const filesSvc = new FilesService(
      { get: (_k: string, d?: any) => d } as any,
      { log: jest.fn() } as any,
      { findOne: jest.fn().mockResolvedValue({ id: 'f1', institutionId: 'inst-1', uploadedBy: 'u1', status: 'AVAILABLE', storageKey: '../../etc/passwd' }) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(
      filesSvc.getAuthorizedFile('f1', { id: 'u1', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any),
    ).rejects.toThrow(ForbiddenException);

    // CSV Formula injection neutralization
    const gradingSvc = new GradingService(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    );
    expect((gradingSvc as any).escapeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect((gradingSvc as any).escapeCsvCell('Normal Name')).toBe('"Normal Name"');

    // Course abuse reporting audit event
    const auditLog = jest.fn();
    const classesSvc = new ClassesService(
      {} as any,
      { log: auditLog } as any,
      { findOne: jest.fn().mockResolvedValue({ id: 'c1', institutionId: 'inst-1', name: 'Math 101' }) } as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    );
    const rep = await classesSvc.reportAbuse('c1', { id: 's1', email: 's1@edu', institutionId: 'inst-1', roles: [RoleName.STUDENT] } as any, 'Spam content');
    expect(rep).toEqual({ reported: true, courseId: 'c1' });
    expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'CLASS_ABUSE_REPORTED' }));
  });

  it('encrypts media with per-file AES-256-GCM DEK exclusively in Cloud Firestore chunks (no local disk storage)', async () => {
    // 1. Mock Cloud Firestore document & chunks store in memory
    const docs = new Map<string, any>();
    const makeDocRef = (docPath: string): any => ({
      set: async (data: any) => { docs.set(docPath, data); },
      get: async () => ({ exists: docs.has(docPath), data: () => docs.get(docPath) }),
      collection: (sub: string) => ({
        doc: (id: string) => makeDocRef(`${docPath}/${sub}/${id}`),
        orderBy: () => ({
          get: async () => {
            const prefix = `${docPath}/${sub}/`;
            const entries = Array.from(docs.entries())
              .filter(([k]) => k.startsWith(prefix))
              .sort(([a], [b]) => a.localeCompare(b));
            return {
              size: entries.length,
              docs: entries.map(([, val]) => ({ data: () => val })),
            };
          },
        }),
      }),
    });
    const fakeFirestore: any = {
      collection: (name: string) => ({
        doc: (id: string) => makeDocRef(`${name}/${id}`),
      }),
      batch: () => {
        const ops: Array<() => void> = [];
        return {
          set: (ref: any, data: any) => { ops.push(() => ref.set(data)); },
          commit: async () => { ops.forEach((op) => op()); },
        };
      },
    };
    const spy = jest.spyOn(firebaseAdminUtil, 'getFirestoreClient').mockReturnValue(fakeFirestore);

    const nonexistentLocalDir = path.join(os.tmpdir(), `sc-no-local-${Date.now()}`);
    const savedObjects = new Map<string, any>();
    const fileRepo: any = {
      create: jest.fn((x) => ({ ...x })),
      save: jest.fn(async (x) => { savedObjects.set(x.id, x); return x; }),
      findOne: jest.fn(async ({ where }: any) => savedObjects.get(where.id) || null),
    };
    const cfg: any = {
      get: (k: string, d?: any) => {
        if (k === 'LOCAL_PRIVATE_STORAGE_DIR') return nonexistentLocalDir;
        if (k === 'FILE_ENCRYPTION_KEY') return 'independent-file-kek-32-bytes-secret!';
        if (k === 'JWT_ACCESS_SECRET') return 'different-jwt-secret-32-bytes-key!';
        if (k === 'FIRESTORE_MEDIA_ENABLED') return 'true';
        if (k === 'NODE_ENV') return 'production';
        return d;
      },
    };

    try {
      const filesSvc = new FilesService(
        cfg,
        { log: jest.fn() } as any,
        fileRepo,
        {} as any, {} as any, {} as any, {} as any,
      );
      expect(fs.existsSync(nonexistentLocalDir)).toBe(false);
      const user: any = { id: 't1', institutionId: 'inst-1', roles: [RoleName.TEACHER] };

      // 2. Upload MP4 video/audio payload -> encrypted into Cloud Firestore chunks
      const videoBytes = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]), Buffer.from('PRIVATE-VIDEO-AUDIO-STREAM')]);
      const uploaded = await filesSvc.uploadFile(user, {
        originalname: 'lecture.mp4',
        mimetype: 'video/mp4',
        size: videoBytes.length,
        buffer: videoBytes,
      } as any);

      const dbObj = savedObjects.get(uploaded.id);
      expect(dbObj.storageKey).toBe(`firestore://inst-1/${uploaded.id}`);
      const metaDoc = docs.get(`institutions/inst-1/media/${uploaded.id}`);
      expect(metaDoc.storageBackend).toBe('FIRESTORE_E2EE_CHUNKS');
      expect(metaDoc.encryptionAlgorithm).toBe('AES-256-GCM-ENVELOPE-DEK');
      const chunkDoc = docs.get(`institutions/inst-1/media/${uploaded.id}/chunks/000000`);
      expect(chunkDoc.ciphertextBase64).not.toContain(videoBytes.toString('base64'));
      expect(fs.existsSync(nonexistentLocalDir)).toBe(false);

      // 3. Decrypt & verify SHA-256 integrity on authorized download
      const downloaded = await filesSvc.getAuthorizedFilePayload(uploaded.id, user);
      expect(downloaded.buffer.equals(videoBytes)).toBe(true);

      // 4. Chunked uploads also store directly into Cloud Firestore without creating local files
      const imgBytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]), Buffer.from('SECRET-PNG-IMAGE-DATA')]);
      const init = filesSvc.initChunkedUpload(user, {
        originalName: 'diagram.png',
        mimeType: 'image/png',
        totalSize: imgBytes.length,
        totalChunks: 2,
      });
      filesSvc.uploadMediaChunk(user, init.uploadId, 0, imgBytes.subarray(0, 12));
      filesSvc.uploadMediaChunk(user, init.uploadId, 1, imgBytes.subarray(12));
      const chunkedUploaded = await filesSvc.completeChunkedUpload(user, init.uploadId);
      const chunkedDb = savedObjects.get(chunkedUploaded.id);
      expect(chunkedDb.storageKey).toBe(`firestore://inst-1/${chunkedUploaded.id}`);
      expect(fs.existsSync(nonexistentLocalDir)).toBe(false);
      const chunkedDown = await filesSvc.getAuthorizedFilePayload(chunkedUploaded.id, user);
      expect(chunkedDown.buffer.equals(imgBytes)).toBe(true);

      // 5. Rejects upload when Firestore is unavailable rather than falling back to local disk
      spy.mockReturnValue(null);
      await expect(
        filesSvc.uploadFile(user, {
          originalname: 'offline.png',
          mimetype: 'image/png',
          size: imgBytes.length,
          buffer: imgBytes,
        } as any),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(fs.existsSync(nonexistentLocalDir)).toBe(false);
    } finally {
      spy.mockRestore();
      fs.rmSync(nonexistentLocalDir, { recursive: true, force: true });
    }
  });

  it('encrypts integration_connections.config at rest and stays compatible with legacy plaintext rows', async () => {
    const storedRows: any[] = [
      {
        id: 'legacy-1',
        institutionId: 'inst-1',
        serviceName: 'LEGACY_TOOL',
        authorizedScopes: ['read'],
        config: { clientId: 'legacy-plain-id' },
        isActive: true,
        connectionStatus: 'CONFIGURED',
      },
    ];
    const intRepo: any = {
      find: jest.fn(async ({ where }: any) =>
        storedRows.filter((r) => r.institutionId === where.institutionId),
      ),
      findOne: jest.fn(async ({ where }: any) =>
        storedRows.find(
          (r) => r.institutionId === where.institutionId && r.serviceName === where.serviceName,
        ) ?? null,
      ),
      create: jest.fn((x: any) => ({ id: `int-${storedRows.length + 1}`, ...x })),
      save: jest.fn(async (x: any) => {
        const idx = storedRows.findIndex((r) => r.id === x.id);
        if (idx >= 0) storedRows[idx] = x;
        else storedRows.push(x);
        return x;
      }),
    };
    const cfg: any = {
      get: (k: string, d?: any) => {
        if (k === 'INTEGRATION_ENCRYPTION_KEY') return 'independent-integration-key-32ch!';
        if (k === 'NODE_ENV') return 'production';
        return d;
      },
    };
    const svc = new IntegrationsService(
      { log: jest.fn().mockResolvedValue({}) } as any,
      intRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      undefined,
      cfg,
    );

    const saved = await svc.configureIntegration(
      { id: 'admin-1', institutionId: 'inst-1', roles: [RoleName.ADMIN] } as any,
      {
        serviceName: 'GOOGLE_MEET',
        authorizedScopes: ['meetings:write'],
        config: { clientSecret: 'super-secret-oauth-token', tenantId: 't-99' },
        isActive: true,
      },
    );

    const persisted = storedRows.find((r) => r.serviceName === 'GOOGLE_MEET');
    expect(persisted.config.__encrypted).toBe('AES-256-GCM');
    expect(JSON.stringify(persisted.config)).not.toContain('super-secret-oauth-token');

    expect(saved.config).toEqual({ clientSecret: 'super-secret-oauth-token', tenantId: 't-99' });
    const listed = await svc.listIntegrations('inst-1');
    expect(listed.find((r) => r.serviceName === 'GOOGLE_MEET')?.config).toEqual({
      clientSecret: 'super-secret-oauth-token',
      tenantId: 't-99',
    });
    expect(listed.find((r) => r.serviceName === 'LEGACY_TOOL')?.config).toEqual({
      clientId: 'legacy-plain-id',
    });
  });
});
