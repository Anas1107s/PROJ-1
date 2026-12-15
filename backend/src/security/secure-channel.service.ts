import { Injectable, UnauthorizedException, BadRequestException, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { getSharedRedisClient } from '../common/redis/redis-client.util';

export interface EncryptedEnvelope {
  iv: string;
  tag: string;
  ciphertext: string;
  keyId?: string;
  sessionId?: string;
}

interface EphemeralSession {
  id: string;
  keyId: string;
  encKey: Buffer;
  macKey: Buffer;
  expiresAt: number;
  seenNonces: Map<string, number>;
}

interface PersistedSessionRecord {
  id: string;
  keyId: string;
  encKeyB64: string;
  macKeyB64: string;
  expiresAt: number;
}

const HKDF_INFO = Buffer.from('SmartClass-E2EE-v1', 'utf8');
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const REPLAY_WINDOW_MS = 5 * 60 * 1000; // +-5 minutes
const MAX_SESSIONS = 20000;

@Injectable()
export class SecureChannelService {
  private readonly logger = new Logger(SecureChannelService.name);
  private readonly currentKeyId: string;
  private readonly serverPrivateKey: crypto.KeyObject;
  private readonly serverPublicKeySpkiBase64: string;
  private readonly sessions = new Map<string, EphemeralSession>();

  constructor(@Optional() private readonly configService?: ConfigService) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    this.serverPrivateKey = privateKey;
    const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
    this.serverPublicKeySpkiBase64 = spkiDer.toString('base64');
    this.currentKeyId = `sc-p256-${crypto.createHash('sha256').update(spkiDer).digest('hex').slice(0, 12)}`;
  }

  private async getConnectedRedis() {
    return getSharedRedisClient(this.configService, this.logger);
  }

  private async persistSessionToRedis(session: EphemeralSession): Promise<void> {
    const redis = await this.getConnectedRedis();
    if (!redis) return;
    const record: PersistedSessionRecord = {
      id: session.id,
      keyId: session.keyId,
      encKeyB64: session.encKey.toString('base64'),
      macKeyB64: session.macKey.toString('base64'),
      expiresAt: session.expiresAt,
    };
    await redis
      .set(`sc:e2ee:session:${session.id}`, JSON.stringify(record), 'PX', SESSION_TTL_MS)
      .catch(() => undefined);
  }

  private async loadSessionAsync(sessionId: string): Promise<EphemeralSession | null> {
    const local = this.sessions.get(sessionId);
    if (local && local.expiresAt > Date.now()) {
      return local;
    }
    const redis = await this.getConnectedRedis();
    if (!redis) return null;
    try {
      const raw = await redis.get(`sc:e2ee:session:${sessionId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PersistedSessionRecord;
      if (parsed.expiresAt <= Date.now()) return null;
      const restored: EphemeralSession = {
        id: parsed.id,
        keyId: parsed.keyId,
        encKey: Buffer.from(parsed.encKeyB64, 'base64'),
        macKey: Buffer.from(parsed.macKeyB64, 'base64'),
        expiresAt: parsed.expiresAt,
        seenNonces: new Map<string, number>(),
      };
      this.sessions.set(sessionId, restored);
      return restored;
    } catch {
      return null;
    }
  }

  getHandshakeInfo() {
    return {
      keyId: this.currentKeyId,
      algorithm: 'ECDH-P256-HKDF-SHA256-AES-256-GCM',
      signatureAlgorithm: 'HMAC-SHA256',
      serverPublicKey: this.serverPublicKeySpkiBase64,
      ttlSeconds: Math.floor(SESSION_TTL_MS / 1000),
      serverTimestamp: Date.now(),
      supportsEncryptedEnvelope: true,
    };
  }

  negotiateSessionKey(clientPublicKeyBase64: string, deviceNonce: string, requestedKeyId?: string) {
    if (!clientPublicKeyBase64 || !deviceNonce || deviceNonce.length < 16) {
      throw new BadRequestException('Valid clientPublicKey and deviceNonce (>=16 chars) are required');
    }
    if (requestedKeyId && requestedKeyId !== this.currentKeyId) {
      throw new UnauthorizedException('Key ID mismatch; refresh server handshake');
    }

    let clientPubKey: crypto.KeyObject;
    try {
      clientPubKey = crypto.createPublicKey({
        key: Buffer.from(clientPublicKeyBase64, 'base64'),
        format: 'der',
        type: 'spki',
      });
      if (clientPubKey.asymmetricKeyType !== 'ec') {
        throw new Error('Not an EC public key');
      }
    } catch {
      throw new BadRequestException('Invalid SPKI EC client public key');
    }

    const sharedSecret = crypto.diffieHellman({
      privateKey: this.serverPrivateKey,
      publicKey: clientPubKey,
    });

    const derived = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        sharedSecret,
        Buffer.from(deviceNonce, 'utf8'),
        HKDF_INFO,
        64,
      ),
    );

    const encKey = Buffer.from(derived.subarray(0, 32));
    const macKey = Buffer.from(derived.subarray(32, 64));
    const sessionId = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;

    this.pruneExpiredSessions();
    if (this.sessions.size >= MAX_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) this.sessions.delete(oldestKey);
    }

    const created: EphemeralSession = {
      id: sessionId,
      keyId: this.currentKeyId,
      encKey,
      macKey,
      expiresAt,
      seenNonces: new Map<string, number>(),
    };
    this.sessions.set(sessionId, created);
    void this.persistSessionToRedis(created);

    return {
      sessionId,
      keyId: this.currentKeyId,
      algorithm: 'ECDH-P256-HKDF-SHA256-AES-256-GCM',
      expiresAt,
    };
  }

  private assertValidSignatureAndTimestamp(
    session: EphemeralSession,
    params: {
      sessionId: string;
      timestampHeader: string;
      nonce: string;
      signatureHex: string;
      method: string;
      originalUrl: string;
      rawBody: Buffer;
    },
  ) {
    const ts = Number(params.timestampHeader);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > REPLAY_WINDOW_MS) {
      throw new UnauthorizedException('Request timestamp outside allowed replay window');
    }
    if (!params.nonce || params.nonce.length < 16) {
      throw new UnauthorizedException('Invalid request nonce');
    }

    const bodySha256Hex = crypto.createHash('sha256').update(params.rawBody).digest('hex');
    const canonical = `${params.method.toUpperCase()}\n${params.originalUrl}\n${params.timestampHeader}\n${params.nonce}\n${bodySha256Hex}`;
    const expectedHmac = crypto.createHmac('sha256', session.macKey).update(canonical, 'utf8').digest('hex');

    const expectedBuf = Buffer.from(expectedHmac, 'hex');
    const actualBuf = Buffer.from(params.signatureHex || '', 'hex');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      this.logger.warn(`Invalid transport HMAC signature for session ${params.sessionId}`);
      throw new UnauthorizedException('Invalid transport HMAC signature');
    }
  }

  verifyAndTrackRequest(params: {
    sessionId: string;
    timestampHeader: string;
    nonce: string;
    signatureHex: string;
    method: string;
    originalUrl: string;
    rawBody: Buffer;
  }): EphemeralSession {
    const session = this.sessions.get(params.sessionId);
    if (!session || session.expiresAt <= Date.now()) {
      throw new UnauthorizedException('E2EE session missing or expired; re-handshake required');
    }
    this.assertValidSignatureAndTimestamp(session, params);

    const now = Date.now();
    for (const [oldNonce, recordedAt] of session.seenNonces.entries()) {
      if (now - recordedAt > REPLAY_WINDOW_MS) {
        session.seenNonces.delete(oldNonce);
      }
    }
    if (session.seenNonces.has(params.nonce)) {
      throw new UnauthorizedException('Replay detected: duplicate request nonce');
    }
    session.seenNonces.set(params.nonce, now);
    return session;
  }

  async verifyAndTrackRequestAsync(params: {
    sessionId: string;
    timestampHeader: string;
    nonce: string;
    signatureHex: string;
    method: string;
    originalUrl: string;
    rawBody: Buffer;
  }): Promise<EphemeralSession> {
    const session = await this.loadSessionAsync(params.sessionId);
    if (!session || session.expiresAt <= Date.now()) {
      throw new UnauthorizedException('E2EE session missing or expired; re-handshake required');
    }
    this.assertValidSignatureAndTimestamp(session, params);

    const now = Date.now();
    for (const [oldNonce, recordedAt] of session.seenNonces.entries()) {
      if (now - recordedAt > REPLAY_WINDOW_MS) {
        session.seenNonces.delete(oldNonce);
      }
    }
    if (session.seenNonces.has(params.nonce)) {
      throw new UnauthorizedException('Replay detected: duplicate request nonce');
    }

    const redis = await this.getConnectedRedis();
    if (redis) {
      try {
        const stored = await redis.set(
          `sc:e2ee:nonce:${params.sessionId}:${params.nonce}`,
          '1',
          'PX',
          REPLAY_WINDOW_MS,
          'NX',
        );
        if (stored !== 'OK') {
          throw new UnauthorizedException('Replay detected: duplicate request nonce');
        }
      } catch (err) {
        if (err instanceof UnauthorizedException) throw err;
      }
    }

    session.seenNonces.set(params.nonce, now);
    return session;
  }

  private decryptWithSession(
    session: EphemeralSession | null,
    sessionId: string,
    envelope: EncryptedEnvelope,
    timestamp: string,
    nonce: string,
  ): unknown {
    if (!session || session.expiresAt <= Date.now()) {
      throw new UnauthorizedException('E2EE session missing or expired');
    }
    try {
      const iv = Buffer.from(envelope.iv, 'base64');
      const tag = Buffer.from(envelope.tag, 'base64');
      const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
      const aad = Buffer.from(`${sessionId}:${timestamp}:${nonce}`, 'utf8');

      const decipher = crypto.createDecipheriv('aes-256-gcm', session.encKey, iv);
      decipher.setAAD(aad);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      return JSON.parse(plaintext);
    } catch {
      throw new UnauthorizedException('Failed to decrypt secure payload envelope');
    }
  }

  decryptEnvelope(sessionId: string, envelope: EncryptedEnvelope, timestamp: string, nonce: string): unknown {
    return this.decryptWithSession(this.sessions.get(sessionId) ?? null, sessionId, envelope, timestamp, nonce);
  }

  async decryptEnvelopeAsync(
    sessionId: string,
    envelope: EncryptedEnvelope,
    timestamp: string,
    nonce: string,
  ): Promise<unknown> {
    const session = await this.loadSessionAsync(sessionId);
    return this.decryptWithSession(session, sessionId, envelope, timestamp, nonce);
  }

  private encryptWithSession(session: EphemeralSession | null, sessionId: string, payload: unknown): EncryptedEnvelope {
    if (!session || session.expiresAt <= Date.now()) {
      throw new UnauthorizedException('E2EE session missing or expired');
    }
    const iv = crypto.randomBytes(12);
    const aad = Buffer.from(`${sessionId}:resp`, 'utf8');
    const cipher = crypto.createCipheriv('aes-256-gcm', session.encKey, iv);
    cipher.setAAD(aad);
    const serialized = Buffer.from(JSON.stringify(payload ?? {}), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(serialized), cipher.final()]);
    const tag = cipher.getAuthTag();

    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      keyId: session.keyId,
      sessionId,
    };
  }

  encryptResponsePayload(sessionId: string, payload: unknown): EncryptedEnvelope {
    return this.encryptWithSession(this.sessions.get(sessionId) ?? null, sessionId, payload);
  }

  async encryptResponsePayloadAsync(sessionId: string, payload: unknown): Promise<EncryptedEnvelope> {
    const session = await this.loadSessionAsync(sessionId);
    return this.encryptWithSession(session, sessionId, payload);
  }

  private pruneExpiredSessions() {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }
}
