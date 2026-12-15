import { Injectable, NestMiddleware, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';
import { SecureChannelService, EncryptedEnvelope } from './secure-channel.service';

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

const EXEMPT_PREFIXES = [
  '/api/v1/security/handshake',
  '/api/v1/security/session-key',
  '/api/v1/health',
  '/docs',
];

@Injectable()
export class SecureEnvelopeMiddleware implements NestMiddleware {
  constructor(
    private readonly secureChannel: SecureChannelService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private isEnvelopeRequired(req: RequestWithRawBody): boolean {
    if (req.method === 'OPTIONS') return false;
    const nodeEnv = this.configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
    const rawFlag =
      this.configService?.get<string>('REQUIRE_SECURE_ENVELOPE') ??
      process.env.REQUIRE_SECURE_ENVELOPE;
    const enforce =
      rawFlag === 'true' || (nodeEnv === 'production' && rawFlag !== 'false');
    if (!enforce) return false;

    const contentType = (req.headers['content-type'] || '').toLowerCase();
    if (contentType.startsWith('multipart/')) {
      return false;
    }
    const url = req.originalUrl || req.url || '';
    if (EXEMPT_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      return false;
    }
    // Signed streaming URLs carry an HMAC expiration token for Media3 ExoPlayer Range requests
    if (url.includes('/files/') && url.includes('sig=')) {
      return false;
    }
    return true;
  }

  async use(req: RequestWithRawBody, res: Response, next: NextFunction) {
    const sessionId = req.header('x-smartclass-session');
    if (!sessionId) {
      if (this.isEnvelopeRequired(req)) {
        return res.status(401).json({
          statusCode: 401,
          message: 'Encrypted SmartClass transport session header (X-SmartClass-Session) is required',
          error: 'Unauthorized',
        });
      }
      return next();
    }

    const timestampHeader = req.header('x-smartclass-timestamp') || '';
    const nonce = req.header('x-smartclass-nonce') || '';
    const signatureHex = req.header('x-smartclass-signature') || '';
    const rawBody = req.rawBody ?? Buffer.alloc(0);

    try {
      await this.secureChannel.verifyAndTrackRequestAsync({
        sessionId,
        timestampHeader,
        nonce,
        signatureHex,
        method: req.method,
        originalUrl: req.originalUrl,
        rawBody,
      });

      const bodyObj = req.body as { encryptedPayload?: EncryptedEnvelope } | undefined;
      if (bodyObj && typeof bodyObj === 'object' && bodyObj.encryptedPayload) {
        req.body = await this.secureChannel.decryptEnvelopeAsync(
          sessionId,
          bodyObj.encryptedPayload,
          timestampHeader,
          nonce,
        );
      }

      if (req.header('x-smartclass-encrypt-response') === '1') {
        const originalJson = res.json.bind(res);
        res.json = ((payload: unknown) => {
          res.setHeader('X-SmartClass-Encrypted', '1');
          const encrypted = this.secureChannel.encryptResponsePayload(sessionId, payload);
          return originalJson({ encryptedPayload: encrypted });
        }) as Response['json'];
      }

      return next();
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        return res.status(401).json({
          statusCode: 401,
          message: err.message,
          error: 'Unauthorized',
        });
      }
      return next(err);
    }
  }
}
