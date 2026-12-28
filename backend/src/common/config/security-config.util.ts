import { BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

const EPHEMERAL_DEV_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_DEV_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');

const BLOCKED_DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'throwawaymail.com',
  'fake.com',
  'fakeemail.com',
  'example.invalid',
  'test.invalid',
]);

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Normalizes and strictly validates an email address (contains '@', valid domain & TLD,
 * no spaces/consecutive dots, and rejects known disposable/fake placeholder domains).
 */
export function validateAndNormalizeEmail(rawEmail: string): string {
  const email = (rawEmail ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new BadRequestException('Email must include "@" and a valid domain (example: name@gmail.com)');
  }
  if (email.length > 254 || email.includes('..') || !STRICT_EMAIL_REGEX.test(email)) {
    throw new BadRequestException('Enter a valid email address (example: name@gmail.com)');
  }
  const [localPart, domain] = email.split('@');
  if (!localPart || localPart.startsWith('.') || localPart.endsWith('.')) {
    throw new BadRequestException('Email username part cannot start or end with a dot');
  }
  const tld = domain.split('.').pop() || '';
  if (tld.length < 2 || !/^[a-z]+$/.test(tld)) {
    throw new BadRequestException('Email domain must end with a valid top-level domain (example: .com, .edu, .in)');
  }
  if (BLOCKED_DISPOSABLE_DOMAINS.has(domain)) {
    throw new BadRequestException('Disposable or fake email domains are not allowed');
  }
  return email;
}

const INSECURE_DEFAULTS = new Set([
  'dev-fallback-change-in-prod',
  'dev-refresh-secret-change-in-prod',
  'smartclass_secret',
  'change_this_strong_password',
]);

/**
 * Resolves the JWT access signing secret.
 * Throws immediately in production if missing, short (<32 chars), or matching a known fallback.
 */
export function resolveJwtAccessSecret(configService?: ConfigService): string {
  const nodeEnv = configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
  const raw = configService?.get<string>('JWT_ACCESS_SECRET') ?? process.env.JWT_ACCESS_SECRET;

  if (nodeEnv === 'production') {
    if (!raw || raw.trim().length < 32 || INSECURE_DEFAULTS.has(raw.trim())) {
      throw new Error(
        'FATAL SECURITY CONFIG: JWT_ACCESS_SECRET must be set to a unique >=32-character secret in production.',
      );
    }
    return raw.trim();
  }

  return raw?.trim() || EPHEMERAL_DEV_ACCESS_SECRET;
}

/**
 * Resolves the JWT refresh signing secret with strict production validation.
 */
export function resolveJwtRefreshSecret(configService?: ConfigService): string {
  const nodeEnv = configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
  const raw = configService?.get<string>('JWT_REFRESH_SECRET') ?? process.env.JWT_REFRESH_SECRET;
  const access = resolveJwtAccessSecret(configService);

  if (nodeEnv === 'production') {
    if (!raw || raw.trim().length < 32 || INSECURE_DEFAULTS.has(raw.trim())) {
      throw new Error(
        'FATAL SECURITY CONFIG: JWT_REFRESH_SECRET must be set to a unique >=32-character secret in production.',
      );
    }
    if (raw.trim() === access) {
      throw new Error(
        'FATAL SECURITY CONFIG: JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET.',
      );
    }
    return raw.trim();
  }

  return raw?.trim() || EPHEMERAL_DEV_REFRESH_SECRET;
}

/**
 * Parses comma-separated CORS_ORIGIN entries into a safe origin list or string for Express & Socket.IO.
 * Never returns wildcard '*' in production unless explicitly permitted via ALLOW_WILDCARD_CORS=true.
 */
export function resolveCorsOrigins(configService?: ConfigService): string | string[] {
  const nodeEnv = configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
  const raw =
    configService?.get<string>('CORS_ORIGIN') ??
    process.env.CORS_ORIGIN ??
    'http://localhost:3001';

  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origins.includes('*') && nodeEnv === 'production') {
    if ((configService?.get<string>('ALLOW_WILDCARD_CORS') ?? process.env.ALLOW_WILDCARD_CORS) !== 'true') {
      throw new Error('FATAL SECURITY CONFIG: Wildcard CORS_ORIGIN="*" is forbidden in production.');
    }
  }

  if (origins.length === 0) return 'http://localhost:3001';
  return origins.length === 1 ? origins[0] : origins;
}

/**
 * Validates production security posture on application startup.
 */
export function validateProductionSecurityConfig(configService: ConfigService, logger: Logger): void {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  resolveJwtAccessSecret(configService);
  resolveJwtRefreshSecret(configService);
  resolveCorsOrigins(configService);

  if (nodeEnv === 'production') {
    const fileKey = configService.get<string>('FILE_ENCRYPTION_KEY');
    const mfaKey = configService.get<string>('MFA_ENCRYPTION_KEY');
    if (!fileKey || fileKey.length < 32 || !mfaKey || mfaKey.length < 32) {
      throw new Error(
        'FATAL SECURITY CONFIG: FILE_ENCRYPTION_KEY and MFA_ENCRYPTION_KEY (>=32 chars) are required in production.',
      );
    }
    if (configService.get<string>('CLAMAV_ENABLED', 'false') !== 'true') {
      logger.warn(
        'SECURITY WARNING: CLAMAV_ENABLED is not true in production; set CLAMAV_ENABLED=true with ClamAV daemon reachable.',
      );
    }
    if (!configService.get<string>('REDIS_HOST')) {
      logger.warn(
        'SECURITY WARNING: REDIS_HOST is unset in production; distributed E2EE session & rate-limit stores will stay node-local.',
      );
    }
  }
}
