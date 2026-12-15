import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerStorage } from '@nestjs/throttler';
import { getSharedRedisClient } from './redis-client.util';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

const LUA_INCR_EXPIRE = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local pttl = redis.call('PTTL', KEYS[1])
return { current, pttl }
`;

/**
 * Distributed Redis-backed rate-limiter storage for @nestjs/throttler.
 * Automatically degrades to a bounded in-memory store if Redis is unreachable.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly fallbackHits = new Map<string, { count: number; expiresAt: number; blockedUntil: number }>();

  constructor(private readonly configService: ConfigService) {}

  onModuleDestroy() {
    this.fallbackHits.clear();
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const ttlMs = Math.max(1000, ttl);
    const blockMs = Math.max(0, blockDuration);
    const hitKey = `sc:rl:${throttlerName}:${key}`;
    const blockKey = `${hitKey}:blocked`;

    const redis = getSharedRedisClient(this.configService, this.logger);
    if (redis) {
      try {
        const blockedPttl = Number(await redis.pttl(blockKey));
        if (blockedPttl > 0) {
          return {
            totalHits: limit + 1,
            timeToExpire: Math.ceil(ttlMs / 1000),
            isBlocked: true,
            timeToBlockExpire: Math.ceil(blockedPttl / 1000),
          };
        }

        const res = await redis.evalIncrExpire(hitKey, ttlMs);
        const totalHits = Number(res?.[0] ?? 1);
        const rawPttl = Math.max(100, Number(res?.[1] ?? ttlMs));
        let isBlocked = false;
        let timeToBlockExpire = 0;

        if (totalHits > limit && blockMs > 0) {
          await redis.set(blockKey, '1', 'PX', blockMs);
          isBlocked = true;
          timeToBlockExpire = Math.ceil(blockMs / 1000);
        }

        return {
          totalHits,
          timeToExpire: Math.ceil(rawPttl / 1000),
          isBlocked,
          timeToBlockExpire,
        };
      } catch {
        // Fallback to local counters when Redis is unavailable
      }
    }

    const now = Date.now();
    const existing = this.fallbackHits.get(hitKey);
    if (existing && existing.blockedUntil > now) {
      return {
        totalHits: limit + 1,
        timeToExpire: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.ceil((existing.blockedUntil - now) / 1000),
      };
    }

    if (!existing || existing.expiresAt <= now) {
      this.fallbackHits.set(hitKey, {
        count: 1,
        expiresAt: now + ttlMs,
        blockedUntil: 0,
      });
      return {
        totalHits: 1,
        timeToExpire: Math.ceil(ttlMs / 1000),
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }

    existing.count += 1;
    let isBlocked = false;
    let timeToBlockExpire = 0;
    if (existing.count > limit && blockMs > 0) {
      existing.blockedUntil = now + blockMs;
      isBlocked = true;
      timeToBlockExpire = Math.ceil(blockMs / 1000);
    }

    return {
      totalHits: existing.count,
      timeToExpire: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
      isBlocked,
      timeToBlockExpire,
    };
  }
}
