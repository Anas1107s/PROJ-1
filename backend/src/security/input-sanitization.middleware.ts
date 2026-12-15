import { BadRequestException, Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DANGEROUS_SCHEME_RE = /^(javascript|vbscript|data|file|intent):/i;
const URL_FIELD_RE = /(url|link)$/i;

/**
 * Defense against prototype pollution, NUL-byte injection, and unsafe URI schemes
 * (javascript:/data:/file:/intent:) on all JSON request bodies, route params, and query strings.
 */
@Injectable()
export class InputSanitizationMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    this.inspectObject(req.query, 'query');
    this.inspectObject(req.params, 'params');
    this.inspectObject(req.body, 'body');
    next();
  }

  private inspectObject(value: unknown, contextPath: string, depth = 0): void {
    if (value == null || depth > 12) return;

    if (typeof value === 'string') {
      if (value.includes('\u0000')) {
        throw new BadRequestException(`Null byte not allowed in ${contextPath}`);
      }
      return;
    }

    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        this.inspectObject(value[i], `${contextPath}[${i}]`, depth + 1);
      }
      return;
    }

    if (typeof value === 'object') {
      for (const key of Object.keys(value as Record<string, unknown>)) {
        if (FORBIDDEN_KEYS.has(key)) {
          throw new BadRequestException(`Forbidden property key "${key}" rejected`);
        }
        const fieldVal = (value as Record<string, unknown>)[key];
        if (typeof fieldVal === 'string') {
          if (fieldVal.includes('\u0000')) {
            throw new BadRequestException(`Null byte not allowed in ${contextPath}.${key}`);
          }
          if (URL_FIELD_RE.test(key) && DANGEROUS_SCHEME_RE.test(fieldVal.trim())) {
            throw new BadRequestException(`Unsafe URL scheme rejected in ${key}`);
          }
        } else {
          this.inspectObject(fieldVal, `${contextPath}.${key}`, depth + 1);
        }
      }
    }
  }
}
