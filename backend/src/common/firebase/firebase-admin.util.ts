import { Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

/**
 * Ensures the default Firebase Admin app is initialized once from environment credentials.
 * Returns true if Firebase Admin SDK is ready, false if credentials are not configured.
 */
export function ensureFirebaseAdmin(configService: ConfigService, logger?: Logger): boolean {
  if (getApps().length > 0) {
    return true;
  }

  try {
    const saB64 = configService.get<string>('FIREBASE_SERVICE_ACCOUNT_BASE64');
    const saPath = configService.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');

    if (saB64 && saB64.trim().length > 0) {
      const json = JSON.parse(Buffer.from(saB64.trim(), 'base64').toString('utf8'));
      initializeApp({ credential: cert(json) });
      return true;
    }

    if (saPath && saPath.trim().length > 0) {
      const resolved = path.resolve(saPath.trim());
      if (fs.existsSync(resolved)) {
        const json = JSON.parse(fs.readFileSync(resolved, 'utf8'));
        initializeApp({ credential: cert(json) });
        return true;
      }
    }

    const emulatorHost = configService.get<string>('FIRESTORE_EMULATOR_HOST') || process.env.FIRESTORE_EMULATOR_HOST;
    if (emulatorHost && emulatorHost.trim().length > 0) {
      const projectId =
        configService.get<string>('FIREBASE_PROJECT_ID') ||
        process.env.FIREBASE_PROJECT_ID ||
        'smartclass-local';
      initializeApp({ projectId });
      return true;
    }
  } catch (err) {
    logger?.warn(
      `Failed to initialize Firebase Admin SDK: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return false;
}

/**
 * Verifies a Firebase Authentication ID token and checks revocation status.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  configService: ConfigService,
  logger?: Logger,
): Promise<DecodedIdToken> {
  if (!ensureFirebaseAdmin(configService, logger)) {
    throw new ServiceUnavailableException(
      'Firebase Authentication is not configured on the server (missing FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_BASE64).',
    );
  }

  try {
    return await getAuth().verifyIdToken(idToken, true);
  } catch {
    throw new UnauthorizedException('Invalid, expired, or revoked Firebase ID token');
  }
}

/**
 * Returns Cloud Firestore instance if Firebase Admin SDK is configured, or null cleanly.
 */
export function getFirestoreClient(configService: ConfigService, logger?: Logger): Firestore | null {
  if (!ensureFirebaseAdmin(configService, logger)) {
    return null;
  }
  try {
    return getFirestore();
  } catch (err) {
    logger?.warn(
      `Firestore client unavailable: ${err instanceof Error ? err.message : String(err)}`,
    );
    return null;
  }
}
