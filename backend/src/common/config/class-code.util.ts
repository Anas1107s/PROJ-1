import * as crypto from 'crypto';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 24 unambiguous uppercase letters (no I, O)
const DIGITS = '23456789'; // 8 unambiguous digits (no 0, 1)
const ALL_CHARS = LETTERS + DIGITS;

const EPHEMERAL_DEV_CLASS_CODE_SECRET = crypto.randomBytes(32).toString('hex');

export const CLASS_CODE_LENGTH = 12;

function resolveSecret(overrideSecret?: string): string {
  if (overrideSecret && overrideSecret.trim().length > 0) {
    return overrideSecret.trim();
  }
  const envSecret =
    process.env.CLASS_CODE_SECRET ||
    process.env.FIRESTORE_ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET;
  if (envSecret && envSecret.trim().length >= 16) {
    return envSecret.trim();
  }
  return EPHEMERAL_DEV_CLASS_CODE_SECRET;
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`smartclass:class-code:enc:${secret}`).digest();
}

function deriveHmacKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`smartclass:class-code:hash:${secret}`).digest();
}

/**
 * Generates a cryptographically strong, unambiguous 12-character class code
 * guaranteed to contain both uppercase letters and numbers (at least 4 of each),
 * shuffled uniformly with CSPRNG.
 */
export function generateClassCode12(): string {
  const chars: string[] = [];
  // Guarantee a balanced mix of letters and numbers
  for (let i = 0; i < 4; i++) {
    chars.push(LETTERS[crypto.randomInt(0, LETTERS.length)]);
    chars.push(DIGITS[crypto.randomInt(0, DIGITS.length)]);
  }
  while (chars.length < CLASS_CODE_LENGTH) {
    chars.push(ALL_CHARS[crypto.randomInt(0, ALL_CHARS.length)]);
  }
  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

/**
 * Normalizes a user-entered or generated class code before hashing/comparison.
 */
export function normalizeClassCode(rawCode: string): string {
  return (rawCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Computes a deterministic HMAC-SHA256 hash of the class code for unique DB indexing
 * and constant-exposure lookups without storing plaintext codes.
 */
export function hashClassCode(rawCode: string, secret?: string): string {
  const normalized = normalizeClassCode(rawCode);
  return crypto
    .createHmac('sha256', deriveHmacKey(resolveSecret(secret)))
    .update(normalized)
    .digest('hex');
}

/**
 * Encrypts a class code with AES-256-GCM bound to [courseId] via AAD, so authorized
 * teachers/admins can still view/copy/share their code while raw DB documents never expose it.
 */
export function encryptClassCode(rawCode: string, courseId: string, secret?: string): string {
  const normalized = normalizeClassCode(rawCode);
  const key = deriveAesKey(resolveSecret(secret));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`course:${courseId}`, 'utf8'));
  const ct = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ct.toString('base64url')}`;
}

/**
 * Decrypts a protected class code for an authorized teacher/admin.
 * Falls back to legacy plaintext [fallbackPlain] only for pre-migration records.
 */
export function decryptClassCode(
  encrypted: string | null | undefined,
  courseId: string,
  fallbackPlain?: string | null,
  secret?: string,
): string | null {
  if (encrypted && encrypted.startsWith('v1:')) {
    const parts = encrypted.split(':');
    if (parts.length !== 4) return null;
    try {
      const key = deriveAesKey(resolveSecret(secret));
      const iv = Buffer.from(parts[1], 'base64url');
      const tag = Buffer.from(parts[2], 'base64url');
      const ct = Buffer.from(parts[3], 'base64url');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAAD(Buffer.from(`course:${courseId}`, 'utf8'));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
  return fallbackPlain ?? null;
}
