import {
  Injectable, BadRequestException, ForbiddenException,
  NotFoundException, PayloadTooLargeException, Logger,
  InternalServerErrorException
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as net from 'net';

import { FileObject, FileStatus } from '../../database/entities/file-object.entity';
import { SubmissionAttachment } from '../../database/entities/submission-attachment.entity';
import { AssignmentAttachment } from '../../database/entities/assignment-attachment.entity';
import { AnnouncementAttachment } from '../../database/entities/announcement-attachment.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { getFirestoreClient } from '../../common/firebase/firebase-admin.util';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
]);

// EICAR standard antivirus test signature
const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const FIRESTORE_CHUNK_SIZE_BYTES = 512 * 1024; // 512 KiB (< 1 MiB Firestore limit even after Base64)
const ENVELOPE_FORMAT = 'SCENC1';

export interface WrappedDekEnvelope {
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface EncryptedChunkRecord {
  index: number;
  iv: string;
  tag: string;
  aad: string;
  ciphertextBase64: string;
}

interface DiskEncryptedEnvelope {
  format: string;
  algorithm: string;
  institutionId: string;
  fileId: string;
  sha256Hash: string;
  wrappedDek: WrappedDekEnvelope;
  chunk: EncryptedChunkRecord;
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly storageDir: string;
  private readonly maxFileSize: number;
  private readonly maxChunkedFileSize: number;
  private readonly firestoreMediaMaxBytes: number;
  private readonly chunkSessions = new Map<string, {
    uploadId: string;
    institutionId: string;
    userId: string;
    originalName: string;
    mimeType: string;
    totalSize: number;
    totalChunks: number;
    tempDir: string;
    received: Set<number>;
  }>();

  constructor(
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @InjectRepository(FileObject) private readonly fileRepo: Repository<FileObject>,
    @InjectRepository(SubmissionAttachment) private readonly subAttRepo: Repository<SubmissionAttachment>,
    @InjectRepository(AssignmentAttachment) private readonly assignAttRepo: Repository<AssignmentAttachment>,
    @InjectRepository(AnnouncementAttachment) private readonly annAttRepo: Repository<AnnouncementAttachment>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
  ) {
    this.storageDir = path.resolve(
      this.configService.get<string>('LOCAL_PRIVATE_STORAGE_DIR', './private_storage'),
    );
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
    this.maxFileSize = Number(this.configService.get<number>('MAX_FILE_SIZE', 104857600));
    this.maxChunkedFileSize = Number(this.configService.get<number>('MAX_CHUNKED_FILE_SIZE', 524288000));
    this.firestoreMediaMaxBytes = Number(
      this.configService.get<number>('FIRESTORE_MEDIA_MAX_BYTES', 10 * 1024 * 1024),
    );
  }

  /**
   * Resolves independent AES-256 Key-Encryption-Keys (KEKs) for file envelope encryption,
   * supporting zero-downtime key rotation via FILE_ENCRYPTION_KEY_PREV.
   */
  private resolveFileMasterKeys(): { primary: Buffer; previous: Buffer | null } {
    const rawPrimary = this.configService.get<string>('FILE_ENCRYPTION_KEY');
    const rawJwt = this.configService.get<string>('JWT_ACCESS_SECRET');
    const rawMfa = this.configService.get<string>('MFA_ENCRYPTION_KEY');
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    if (isProd) {
      if (!rawPrimary || rawPrimary.length < 32) {
        throw new Error('FILE_ENCRYPTION_KEY must be at least 32 characters in production');
      }
      if ((rawJwt && rawPrimary === rawJwt) || (rawMfa && rawPrimary === rawMfa)) {
        throw new Error('FILE_ENCRYPTION_KEY must be cryptographically independent from JWT_ACCESS_SECRET and MFA_ENCRYPTION_KEY');
      }
    }

    const secret =
      rawPrimary && rawPrimary.length >= 16
        ? rawPrimary
        : 'dev-only-file-envelope-master-key-change-in-prod!';
    const primary = crypto.createHash('sha256').update(secret, 'utf8').digest();

    const rawPrev = this.configService.get<string>('FILE_ENCRYPTION_KEY_PREV');
    const previous =
      rawPrev && rawPrev.length >= 16
        ? crypto.createHash('sha256').update(rawPrev, 'utf8').digest()
        : null;

    return { primary, previous };
  }

  private wrapDek(dek: Buffer, institutionId: string, fileId: string): WrappedDekEnvelope {
    const { primary } = this.resolveFileMasterKeys();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', primary, iv);
    cipher.setAAD(Buffer.from(`dek:${institutionId}:${fileId}`, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(dek), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  private unwrapDek(wrapped: WrappedDekEnvelope, institutionId: string, fileId: string): Buffer {
    const { primary, previous } = this.resolveFileMasterKeys();
    const tryKeys = previous ? [primary, previous] : [primary];
    const iv = Buffer.from(wrapped.iv, 'base64');
    const tag = Buffer.from(wrapped.tag, 'base64');
    const ciphertext = Buffer.from(wrapped.ciphertext, 'base64');
    const aad = Buffer.from(`dek:${institutionId}:${fileId}`, 'utf8');

    for (const kek of tryKeys) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', kek, iv);
        decipher.setAAD(aad);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      } catch {
        // Retry with FILE_ENCRYPTION_KEY_PREV if present
      }
    }
    throw new InternalServerErrorException('Unable to unwrap encrypted media key');
  }

  encryptBufferWithDek(dek: Buffer, plain: Buffer, aad: string, index = 0): EncryptedChunkRecord {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      index,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      aad,
      ciphertextBase64: ciphertext.toString('base64'),
    };
  }

  decryptBufferWithDek(dek: Buffer, record: EncryptedChunkRecord, expectedAad: string): Buffer {
    const iv = Buffer.from(record.iv, 'base64');
    const tag = Buffer.from(record.tag, 'base64');
    const ciphertext = Buffer.from(record.ciphertextBase64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
    decipher.setAAD(Buffer.from(expectedAad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  /**
   * Inspect magic bytes to verify actual file type rather than trusting filename or header alone.
   */
  inspectMagicBytes(buffer: Buffer, claimedMime: string, originalName: string): string {
    if (buffer.length === 0) {
      throw new BadRequestException('Empty files are not permitted');
    }
    const ext = path.extname(originalName).toLowerCase();
    const blockedExts = ['.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.js', '.msi', '.dll', '.apk'];
    if (blockedExts.includes(ext)) {
      throw new BadRequestException(`Executable file extension (${ext}) is forbidden`);
    }

    const header = buffer.subarray(0, 12);
    // PDF: %PDF-
    if (header.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    // PNG: 89 50 4E 47
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) return 'image/png';
    // JPEG: FF D8 FF
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image/jpeg';
    // WEBP / WAV: RIFF....WEBP or RIFF....WAVE
    if (header.subarray(0, 4).toString('ascii') === 'RIFF') {
      if (header.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
      if (header.subarray(8, 12).toString('ascii') === 'WAVE') return 'audio/wav';
    }
    // MP3: ID3 tag or MPEG sync frame (FF FB / FF F3 / FF F2)
    if (
      header.subarray(0, 3).toString('ascii') === 'ID3' ||
      (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
    ) {
      if (claimedMime.startsWith('audio/') || ext === '.mp3' || ext === '.aac') {
        return ext === '.aac' ? 'audio/aac' : 'audio/mpeg';
      }
    }
    // OGG: OggS
    if (header.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
    // ZIP / DOCX / XLSX / PPTX: 50 4B 03 04
    if (header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04) {
      if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      if (ext === '.pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      return 'application/zip';
    }
    // MP4 / M4A / QuickTime: ftyp at offset 4
    if (header.subarray(4, 8).toString('ascii') === 'ftyp') {
      if (claimedMime.startsWith('audio/') || ext === '.m4a') return 'audio/mp4';
      return ext === '.mov' ? 'video/quicktime' : 'video/mp4';
    }
    // WebM: 1A 45 DF A3
    if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) {
      return 'video/webm';
    }

    // Plain text / CSV: ensure no binary NUL bytes
    if ((claimedMime === 'text/plain' || claimedMime === 'text/csv' || ext === '.txt' || ext === '.csv') &&
        !buffer.subarray(0, Math.min(buffer.length, 4096)).includes(0x00)) {
      return ext === '.csv' ? 'text/csv' : 'text/plain';
    }

    if (!ALLOWED_MIME_TYPES.has(claimedMime)) {
      throw new BadRequestException(`Unsupported or disallowed file type: ${claimedMime}`);
    }
    return claimedMime;
  }

  /**
   * Scan buffer for malware using ClamAV daemon if available, plus built-in EICAR & script checks.
   */
  async scanBufferForMalware(buffer: Buffer): Promise<{ clean: boolean; reason?: string }> {
    const contentPreview = buffer.subarray(0, Math.min(buffer.length, 8192)).toString('utf8');
    if (contentPreview.includes(EICAR_SIGNATURE)) {
      return { clean: false, reason: 'EICAR test malware signature detected' };
    }

    const clamEnabled = this.configService.get<string>('CLAMAV_ENABLED', 'false') === 'true';
    if (clamEnabled) {
      try {
        const clamHost = this.configService.get<string>('CLAMAV_HOST', 'localhost');
        const clamPort = this.configService.get<number>('CLAMAV_PORT', 3310);
        const result = await this.clamAvInstream(clamHost, clamPort, buffer);
        if (result.includes('FOUND')) {
          return { clean: false, reason: result };
        }
      } catch {
        const failClosed =
          this.configService.get<string>('CLAMAV_FAIL_CLOSED', 'true') === 'true' ||
          this.configService.get<string>('NODE_ENV') === 'production';
        if (failClosed) {
          return {
            clean: false,
            reason: 'Antivirus scanner unavailable — upload quarantined',
          };
        }
      }
    }
    return { clean: true };
  }

  private clamAvInstream(host: string, port: number, buffer: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      socket.setTimeout(5000);
      let response = '';
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        const len = Buffer.alloc(4);
        len.writeUInt32BE(buffer.length, 0);
        socket.write(len);
        socket.write(buffer);
        const end = Buffer.alloc(4);
        end.writeUInt32BE(0, 0);
        socket.write(end);
      });
      socket.on('data', (d) => (response += d.toString()));
      socket.on('end', () => resolve(response));
      socket.on('error', reject);
      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('ClamAV timeout'));
      });
    });
  }

  private classifyMediaCategory(mimeType: string): 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' {
    if (mimeType.startsWith('image/')) return 'IMAGE';
    if (mimeType.startsWith('video/')) return 'VIDEO';
    if (mimeType.startsWith('audio/')) return 'AUDIO';
    return 'DOCUMENT';
  }

  async uploadFile(user: AuthUser, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (file.size > this.maxFileSize) {
      throw new PayloadTooLargeException(`File exceeds maximum size of ${this.maxFileSize} bytes`);
    }

    const quotaBytes = Number(this.configService.get<number>('MAX_INSTITUTION_QUOTA_BYTES', 10737418240));
    if (typeof this.fileRepo?.createQueryBuilder === 'function') {
      const usageRow = await this.fileRepo
        .createQueryBuilder('f')
        .select('COALESCE(SUM(f.sizeBytes), 0)', 'used')
        .where('f.institutionId = :instId AND f.status != :deleted', {
          instId: user.institutionId,
          deleted: FileStatus.DELETED,
        })
        .getRawOne<{ used: string }>();
      const usedBytes = Number(usageRow?.used ?? 0);
      if (usedBytes + file.size > quotaBytes) {
        throw new PayloadTooLargeException('Institution storage quota exceeded');
      }
    }

    const detectedMime = this.inspectMagicBytes(file.buffer, file.mimetype, file.originalname);
    if (!ALLOWED_MIME_TYPES.has(detectedMime)) {
      throw new BadRequestException(`Disallowed file type: ${detectedMime}`);
    }

    const scanResult = await this.scanBufferForMalware(file.buffer);
    const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileId = crypto.randomUUID();

    if (!scanResult.clean) {
      const quarantined = this.fileRepo.create({
        id: fileId,
        institutionId: user.institutionId,
        uploadedBy: user.id,
        originalName: path.basename(file.originalname).slice(0, 500),
        mimeType: detectedMime,
        sizeBytes: file.size,
        sha256Hash,
        storageKey: `${user.institutionId}/${fileId}.quarantined`,
        status: FileStatus.QUARANTINED,
      });
      await this.fileRepo.save(quarantined);

      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        eventType: 'MALWARE_UPLOAD_BLOCKED',
        resourceType: 'file_object',
        resourceId: quarantined.id,
        details: { originalName: quarantined.originalName, reason: scanResult.reason },
      });
      throw new BadRequestException(`File rejected by security scanner: ${scanResult.reason}`);
    }

    // Generate unique per-file 256-bit DEK wrapped by independent master FILE_ENCRYPTION_KEY
    const dek = crypto.randomBytes(32);
    const wrappedDek = this.wrapDek(dek, user.institutionId, fileId);

    const firestoreEnabled =
      this.configService.get<string>('FIRESTORE_MEDIA_ENABLED', 'true') !== 'false';
    const firestore = firestoreEnabled
      ? getFirestoreClient(this.configService, this.logger)
      : null;

    let finalStorageKey = `${user.institutionId}/${fileId}.enc`;
    let storedInFirestore = false;

    if (firestore && file.buffer.length <= this.firestoreMediaMaxBytes) {
      try {
        const totalChunks = Math.max(1, Math.ceil(file.buffer.length / FIRESTORE_CHUNK_SIZE_BYTES));
        const mediaRef = firestore
          .collection('institutions')
          .doc(user.institutionId)
          .collection('media')
          .doc(fileId);

        const mediaCategory = this.classifyMediaCategory(detectedMime);

        await mediaRef.set({
          id: fileId,
          institutionId: user.institutionId,
          uploadedBy: user.id,
          originalName: path.basename(file.originalname).slice(0, 500),
          mimeType: detectedMime,
          mediaCategory,
          sizeBytes: file.size,
          sha256Hash,
          storageBackend: 'FIRESTORE_E2EE_CHUNKS',
          encryptionAlgorithm: 'AES-256-GCM-ENVELOPE-DEK',
          wrappedDek,
          chunkCount: totalChunks,
          chunkSizeBytes: FIRESTORE_CHUNK_SIZE_BYTES,
          createdAt: new Date().toISOString(),
        });

        let batch = firestore.batch();
        let batchOps = 0;
        for (let idx = 0; idx < totalChunks; idx++) {
          const slice = file.buffer.subarray(
            idx * FIRESTORE_CHUNK_SIZE_BYTES,
            (idx + 1) * FIRESTORE_CHUNK_SIZE_BYTES,
          );
          const aad = `chunk:${user.institutionId}:${fileId}:${idx}:${sha256Hash}`;
          const encryptedChunk = this.encryptBufferWithDek(dek, slice, aad, idx);
          const chunkRef = mediaRef.collection('chunks').doc(String(idx).padStart(6, '0'));
          batch.set(chunkRef, encryptedChunk);
          batchOps++;
          // Keep each Firestore batch under the 10 MiB RPC size limit (~6.8 MiB per 10 x 512 KiB chunks)
          if (batchOps >= 10 || idx === totalChunks - 1) {
            await batch.commit();
            batch = firestore.batch();
            batchOps = 0;
          }
        }

        finalStorageKey = `firestore://${user.institutionId}/${fileId}`;
        storedInFirestore = true;
      } catch (err) {
        this.logger.warn(
          `Firestore chunk upload failed, falling back to AES-256-GCM encrypted vault: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (!storedInFirestore) {
      // Encrypted vault fallback (always AES-256-GCM envelope encrypted—never plaintext on disk)
      const aad = `vault:${user.institutionId}:${fileId}:0:${sha256Hash}`;
      const encryptedPayload = this.encryptBufferWithDek(dek, file.buffer, aad, 0);
      const envelope: DiskEncryptedEnvelope = {
        format: ENVELOPE_FORMAT,
        algorithm: 'AES-256-GCM-ENVELOPE-DEK',
        institutionId: user.institutionId,
        fileId,
        sha256Hash,
        wrappedDek,
        chunk: encryptedPayload,
      };
      const fullPath = path.resolve(this.storageDir, finalStorageKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, JSON.stringify(envelope), 'utf8');

      // Mirror metadata index in Cloud Firestore when online
      if (firestore) {
        await firestore
          .collection('institutions')
          .doc(user.institutionId)
          .collection('media')
          .doc(fileId)
          .set({
            id: fileId,
            institutionId: user.institutionId,
            uploadedBy: user.id,
            originalName: path.basename(file.originalname).slice(0, 500),
            mimeType: detectedMime,
            sizeBytes: file.size,
            sha256Hash,
            storageBackend: 'ENCRYPTED_VAULT',
            encryptionAlgorithm: 'AES-256-GCM-ENVELOPE-DEK',
            storageKey: finalStorageKey,
            createdAt: new Date().toISOString(),
          })
          .catch(() => undefined);
      }
    }

    const fileObj = this.fileRepo.create({
      id: fileId,
      institutionId: user.institutionId,
      uploadedBy: user.id,
      originalName: path.basename(file.originalname).slice(0, 500),
      mimeType: detectedMime,
      sizeBytes: file.size,
      sha256Hash,
      storageKey: finalStorageKey,
      status: FileStatus.AVAILABLE,
    });
    await this.fileRepo.save(fileObj);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'FILE_UPLOADED',
      resourceType: 'file_object',
      resourceId: fileObj.id,
      details: {
        originalName: fileObj.originalName,
        sizeBytes: fileObj.sizeBytes,
        sha256Hash,
        storageBackend: storedInFirestore ? 'FIRESTORE_E2EE_CHUNKS' : 'ENCRYPTED_VAULT',
      },
    });

    // Return metadata WITHOUT exposing internal storageKey
    return {
      id: fileObj.id,
      originalName: fileObj.originalName,
      mimeType: fileObj.mimeType,
      sizeBytes: Number(fileObj.sizeBytes),
      sha256Hash: fileObj.sha256Hash,
      status: fileObj.status,
      uploadedAt: fileObj.uploadedAt,
    };
  }

  /**
   * Access-controlled file authorization: verifies institution isolation, resource ownership/enrollment,
   * and filesystem path-traversal containment.
   */
  async getAuthorizedFile(fileId: string, user: AuthUser) {
    const fileObj = await this.fileRepo.findOne({ where: { id: fileId } });
    if (!fileObj || fileObj.status === FileStatus.DELETED) {
      throw new NotFoundException('File not found');
    }
    if (fileObj.status === FileStatus.QUARANTINED) {
      throw new ForbiddenException('File is quarantined');
    }
    if (fileObj.institutionId !== user.institutionId) {
      throw new ForbiddenException('Access denied: cross-institution file access forbidden');
    }

    let authorized =
      fileObj.uploadedBy === user.id || user.roles.includes(RoleName.ADMIN);

    // Check if attached to a submission (only student owner OR course teacher can read!)
    if (!authorized) {
      const subAtt = await this.subAttRepo.findOne({
        where: { fileObjectId: fileId },
        relations: { submission: { assignment: true } },
      });
      if (subAtt) {
        if (subAtt.submission.studentId === user.id) {
          authorized = true;
        } else {
          const enrollment = await this.enrollmentRepo.findOne({
            where: {
              courseId: subAtt.submission.assignment.courseId,
              userId: user.id,
            },
          });
          if (
            enrollment &&
            (enrollment.role === EnrollmentRole.TEACHER ||
              enrollment.role === EnrollmentRole.CO_TEACHER)
          ) {
            authorized = true;
          }
        }
      }
    }

    // Check if attached to an assignment or announcement (any enrolled member can read)
    if (!authorized) {
      const assignAtt = await this.assignAttRepo.findOne({
        where: { fileObjectId: fileId },
        relations: { assignment: true },
      });
      if (assignAtt) {
        const enrollment = await this.enrollmentRepo.findOne({
          where: { courseId: assignAtt.assignment.courseId, userId: user.id },
        });
        if (enrollment) authorized = true;
      }
    }

    if (!authorized) {
      const annAtt = await this.annAttRepo.findOne({
        where: { fileObjectId: fileId },
        relations: { announcement: true },
      });
      if (annAtt) {
        const enrollment = await this.enrollmentRepo.findOne({
          where: { courseId: annAtt.announcement.courseId, userId: user.id },
        });
        if (enrollment) authorized = true;
      }
    }

    if (!authorized) {
      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        eventType: 'UNAUTHORIZED_FILE_ACCESS_ATTEMPT',
        resourceType: 'file_object',
        resourceId: fileId,
      });
      throw new ForbiddenException('Access denied: you are not authorized to access this file');
    }

    let fullPath = '';
    if (!fileObj.storageKey.startsWith('firestore://')) {
      const storageRoot = path.resolve(this.storageDir);
      fullPath = path.resolve(storageRoot, fileObj.storageKey);
      if (!fullPath.startsWith(storageRoot + path.sep)) {
        throw new ForbiddenException('Invalid file storage key path');
      }
      if (!fs.existsSync(fullPath)) {
        throw new NotFoundException('File payload missing from storage');
      }
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'FILE_DOWNLOADED',
      resourceType: 'file_object',
      resourceId: fileId,
    });

    return { fileObj, fullPath };
  }

  /**
   * Authorizes download, fetches encrypted chunks from Cloud Firestore or AES-256-GCM vault,
   * unwraps the per-file DEK, decrypts in memory, and verifies SHA-256 integrity.
   */
  async getAuthorizedFilePayload(
    fileId: string,
    user: AuthUser,
  ): Promise<{ fileObj: FileObject; buffer: Buffer }> {
    const { fileObj, fullPath } = await this.getAuthorizedFile(fileId, user);

    let buffer: Buffer;
    if (fileObj.storageKey.startsWith('firestore://')) {
      const firestore = getFirestoreClient(this.configService, this.logger);
      if (!firestore) {
        throw new InternalServerErrorException('Cloud Firestore client unavailable');
      }
      const keyTargetId = fileObj.storageKey.split('/').pop() || fileObj.id;
      const mediaRef = firestore
        .collection('institutions')
        .doc(fileObj.institutionId)
        .collection('media')
        .doc(keyTargetId);

      const metaSnap = await mediaRef.get();
      const meta = metaSnap.data() as
        | { wrappedDek: WrappedDekEnvelope; chunkCount: number; sha256Hash: string }
        | undefined;
      if (!metaSnap.exists || !meta?.wrappedDek) {
        throw new NotFoundException('Encrypted media record missing in Cloud Firestore');
      }

      const dek = this.unwrapDek(meta.wrappedDek, fileObj.institutionId, keyTargetId);
      const chunksSnap = await mediaRef.collection('chunks').orderBy('index', 'asc').get();
      if (chunksSnap.size !== meta.chunkCount) {
        throw new InternalServerErrorException('Encrypted chunk count mismatch in Cloud Firestore');
      }

      const decryptedParts: Buffer[] = [];
      for (const doc of chunksSnap.docs) {
        const chunk = doc.data() as EncryptedChunkRecord;
        const expectedAad = `chunk:${fileObj.institutionId}:${keyTargetId}:${chunk.index}:${fileObj.sha256Hash}`;
        decryptedParts.push(this.decryptBufferWithDek(dek, chunk, expectedAad));
      }
      buffer = Buffer.concat(decryptedParts);
    } else {
      const raw = fs.readFileSync(fullPath);
      const prefixStr = raw.subarray(0, 64).toString('utf8');
      if (prefixStr.includes(`"format":"${ENVELOPE_FORMAT}"`)) {
        const envelope = JSON.parse(raw.toString('utf8')) as DiskEncryptedEnvelope;
        const dek = this.unwrapDek(envelope.wrappedDek, envelope.institutionId, envelope.fileId);
        const expectedAad = `vault:${envelope.institutionId}:${envelope.fileId}:0:${envelope.sha256Hash}`;
        buffer = this.decryptBufferWithDek(dek, envelope.chunk, expectedAad);
      } else {
        // Legacy unencrypted file fallback
        buffer = raw;
      }
    }

    const digest = crypto.createHash('sha256').update(buffer).digest('hex');
    if (fileObj.sha256Hash && digest !== fileObj.sha256Hash) {
      throw new InternalServerErrorException('File SHA-256 integrity verification failed');
    }

    return { fileObj, buffer };
  }

  async deleteFile(fileId: string, user: AuthUser) {
    const fileObj = await this.fileRepo.findOne({ where: { id: fileId } });
    if (!fileObj) throw new NotFoundException('File not found');
    if (fileObj.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }
    if (fileObj.uploadedBy !== user.id && !user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Only the uploader or an administrator can delete this file');
    }
    fileObj.status = FileStatus.DELETED;
    await this.fileRepo.save(fileObj);

    if (fileObj.storageKey.startsWith('firestore://')) {
      const firestore = getFirestoreClient(this.configService, this.logger);
      if (firestore) {
        const targetId = fileObj.storageKey.split('/').pop() || fileObj.id;
        const mediaRef = firestore
          .collection('institutions')
          .doc(fileObj.institutionId)
          .collection('media')
          .doc(targetId);
        const chunksSnap = await mediaRef.collection('chunks').get().catch(() => null);
        if (chunksSnap) {
          const batch = firestore.batch();
          chunksSnap.docs.forEach((d) => batch.delete(d.ref));
          batch.delete(mediaRef);
          await batch.commit().catch(() => undefined);
        }
      }
    } else {
      const storageRoot = path.resolve(this.storageDir);
      const fullPath = path.resolve(storageRoot, fileObj.storageKey);
      if (fullPath.startsWith(storageRoot + path.sep) && fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
    return { deleted: true };
  }

  /**
   * Generates a short-lived HMAC-signed stream token so in-app ExoPlayer / Media3 can stream
   * HTTP byte ranges for AUDIO/VIDEO attachments without holding raw files public.
   */
  async issueSignedStreamUrl(fileId: string, user: AuthUser) {
    const { fileObj } = await this.getAuthorizedFile(fileId, user);
    const exp = Date.now() + 15 * 60 * 1000;
    const sig = this.signStreamParams(fileObj.id, user.id, user.institutionId, exp);
    return {
      fileId: fileObj.id,
      mimeType: fileObj.mimeType,
      originalName: fileObj.originalName,
      sizeBytes: Number(fileObj.sizeBytes),
      expiresAt: exp,
      streamPath: `files/${fileObj.id}/stream?uid=${encodeURIComponent(user.id)}&inst=${encodeURIComponent(user.institutionId)}&exp=${exp}&sig=${sig}`,
    };
  }

  private signStreamParams(fileId: string, uid: string, inst: string, exp: number): string {
    const { primary } = this.resolveFileMasterKeys();
    const canonical = `stream:${fileId}:${uid}:${inst}:${exp}`;
    return crypto.createHmac('sha256', primary).update(canonical, 'utf8').digest('hex');
  }

  async getStreamablePayload(
    fileId: string,
    params: { bearerUser?: AuthUser; uid?: string; inst?: string; exp?: string; sig?: string },
  ): Promise<{ fileObj: FileObject; buffer: Buffer }> {
    if (params.bearerUser) {
      return this.getAuthorizedFilePayload(fileId, params.bearerUser);
    }
    const expNum = Number(params.exp || '0');
    if (!params.uid || !params.inst || !params.sig || !Number.isFinite(expNum) || expNum < Date.now()) {
      throw new ForbiddenException('Signed stream URL expired or incomplete');
    }
    const expectedSig = this.signStreamParams(fileId, params.uid, params.inst, expNum);
    const a = Buffer.from(expectedSig, 'hex');
    const b = Buffer.from(params.sig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid signed stream signature');
    }
    return this.getAuthorizedFilePayload(fileId, {
      id: params.uid,
      institutionId: params.inst,
      email: 'stream@local',
      displayName: 'Stream Viewer',
      roles: [],
      sessionId: 'stream',
      isActive: true,
    });
  }

  resolveByteRange(totalLength: number, rangeHeader?: string) {
    if (!rangeHeader || !rangeHeader.startsWith('bytes=')) {
      return { isPartial: false, start: 0, end: Math.max(0, totalLength - 1), total: totalLength };
    }
    const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, '').split(',')[0].split('-');
    let start = rawStart ? parseInt(rawStart, 10) : 0;
    let end = rawEnd ? parseInt(rawEnd, 10) : totalLength - 1;
    if (Number.isNaN(start) && !Number.isNaN(end)) {
      start = Math.max(0, totalLength - end);
      end = totalLength - 1;
    } else if (!Number.isNaN(start) && Number.isNaN(end)) {
      end = totalLength - 1;
    }
    if (start < 0 || end >= totalLength || start > end) {
      throw new BadRequestException('Invalid byte Range header');
    }
    return { isPartial: true, start, end, total: totalLength };
  }

  /**
   * Chunked upload protocol for large classroom media (>100 MB up to MAX_CHUNKED_FILE_SIZE).
   */
  initChunkedUpload(
    user: AuthUser,
    input: { originalName: string; mimeType: string; totalSize: number; totalChunks: number },
  ) {
    if (!input.originalName || input.totalSize <= 0 || input.totalSize > this.maxChunkedFileSize) {
      throw new PayloadTooLargeException(
        `Chunked upload must be > 0 and <= ${this.maxChunkedFileSize} bytes`,
      );
    }
    if (input.totalChunks <= 0 || input.totalChunks > 1024) {
      throw new BadRequestException('totalChunks must be between 1 and 1024');
    }
    const uploadId = crypto.randomUUID();
    const tempDir = path.resolve(this.storageDir, '.chunk_tmp', uploadId);
    fs.mkdirSync(tempDir, { recursive: true });
    this.chunkSessions.set(uploadId, {
      uploadId,
      institutionId: user.institutionId,
      userId: user.id,
      originalName: input.originalName,
      mimeType: input.mimeType || 'application/octet-stream',
      totalSize: input.totalSize,
      totalChunks: input.totalChunks,
      tempDir,
      received: new Set<number>(),
    });
    return { uploadId, totalChunks: input.totalChunks, maxBytes: this.maxChunkedFileSize };
  }

  uploadMediaChunk(user: AuthUser, uploadId: string, chunkIndex: number, buffer: Buffer) {
    const sess = this.chunkSessions.get(uploadId);
    if (!sess || sess.institutionId !== user.institutionId || sess.userId !== user.id) {
      throw new NotFoundException('Chunked upload session not found');
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= sess.totalChunks) {
      throw new BadRequestException('Invalid chunk index');
    }
    fs.writeFileSync(path.join(sess.tempDir, `${String(chunkIndex).padStart(6, '0')}.part`), buffer);
    sess.received.add(chunkIndex);
    return { uploadId, chunkIndex, receivedCount: sess.received.size, totalChunks: sess.totalChunks };
  }

  async completeChunkedUpload(user: AuthUser, uploadId: string) {
    const sess = this.chunkSessions.get(uploadId);
    if (!sess || sess.institutionId !== user.institutionId || sess.userId !== user.id) {
      throw new NotFoundException('Chunked upload session not found');
    }
    if (sess.received.size !== sess.totalChunks) {
      throw new BadRequestException(`Missing chunks: got ${sess.received.size}/${sess.totalChunks}`);
    }
    const parts: Buffer[] = [];
    for (let i = 0; i < sess.totalChunks; i++) {
      parts.push(fs.readFileSync(path.join(sess.tempDir, `${String(i).padStart(6, '0')}.part`)));
    }
    const assembled = Buffer.concat(parts);
    fs.rmSync(sess.tempDir, { recursive: true, force: true });
    this.chunkSessions.delete(uploadId);

    const detectedMime = this.inspectMagicBytes(assembled, sess.mimeType, sess.originalName);
    if (!ALLOWED_MIME_TYPES.has(detectedMime)) {
      throw new BadRequestException(`Disallowed file type: ${detectedMime}`);
    }
    const scanResult = await this.scanBufferForMalware(assembled);
    if (!scanResult.clean) {
      throw new BadRequestException(`File rejected by security scanner: ${scanResult.reason}`);
    }

    const fileId = crypto.randomUUID();
    const sha256Hash = crypto.createHash('sha256').update(assembled).digest('hex');
    const dek = crypto.randomBytes(32);
    const wrappedDek = this.wrapDek(dek, user.institutionId, fileId);
    const finalStorageKey = `${user.institutionId}/${fileId}.enc`;
    const encryptedPayload = this.encryptBufferWithDek(
      dek,
      assembled,
      `vault:${user.institutionId}:${fileId}:0:${sha256Hash}`,
      0,
    );
    const envelope: DiskEncryptedEnvelope = {
      format: ENVELOPE_FORMAT,
      algorithm: 'AES-256-GCM-ENVELOPE-DEK',
      institutionId: user.institutionId,
      fileId,
      sha256Hash,
      wrappedDek,
      chunk: encryptedPayload,
    };
    const fullPath = path.resolve(this.storageDir, finalStorageKey);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, JSON.stringify(envelope), 'utf8');

    const fileObj = this.fileRepo.create({
      id: fileId,
      institutionId: user.institutionId,
      uploadedBy: user.id,
      originalName: path.basename(sess.originalName).slice(0, 500),
      mimeType: detectedMime,
      sizeBytes: assembled.length,
      sha256Hash,
      storageKey: finalStorageKey,
      status: FileStatus.AVAILABLE,
    });
    await this.fileRepo.save(fileObj);

    return {
      id: fileObj.id,
      originalName: fileObj.originalName,
      mimeType: fileObj.mimeType,
      sizeBytes: Number(fileObj.sizeBytes),
      sha256Hash: fileObj.sha256Hash,
      status: fileObj.status,
      uploadedAt: fileObj.uploadedAt,
    };
  }
}
