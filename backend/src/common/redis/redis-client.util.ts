import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';
import * as tls from 'tls';

export interface LightweightRedisClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, pxFlag: 'PX', pxMs: number, nxFlag?: 'NX'): Promise<'OK' | null>;
  pttl(key: string): Promise<number>;
  evalIncrExpire(key: string, ttlMs: number): Promise<[number, number]>;
}

const clients = new Map<string, LightweightRedisClient>();

function encodeRespCommand(args: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'utf8')];
  for (const arg of args) {
    const buf = Buffer.from(arg, 'utf8');
    parts.push(Buffer.from(`$${buf.length}\r\n`, 'utf8'));
    parts.push(buf);
    parts.push(Buffer.from('\r\n', 'utf8'));
  }
  return Buffer.concat(parts);
}

function parseNextRespValue(buf: Buffer, offset = 0): { value: any; nextOffset: number } | null {
  if (offset >= buf.length) return null;
  const lineEnd = buf.indexOf('\r\n', offset);
  if (lineEnd === -1) return null;

  const prefix = String.fromCharCode(buf[offset]);
  const line = buf.subarray(offset + 1, lineEnd).toString('utf8');

  if (prefix === '+' || prefix === ':') {
    return {
      value: prefix === ':' ? Number(line) : line,
      nextOffset: lineEnd + 2,
    };
  }
  if (prefix === '-') {
    throw new Error(`Redis error: ${line}`);
  }
  if (prefix === '$') {
    const len = parseInt(line, 10);
    if (len === -1) return { value: null, nextOffset: lineEnd + 2 };
    const start = lineEnd + 2;
    const end = start + len;
    if (buf.length < end + 2) return null;
    return {
      value: buf.subarray(start, end).toString('utf8'),
      nextOffset: end + 2,
    };
  }
  if (prefix === '*') {
    const count = parseInt(line, 10);
    if (count === -1) return { value: null, nextOffset: lineEnd + 2 };
    const items: any[] = [];
    let cur = lineEnd + 2;
    for (let i = 0; i < count; i++) {
      const parsed = parseNextRespValue(buf, cur);
      if (!parsed) return null;
      items.push(parsed.value);
      cur = parsed.nextOffset;
    }
    return { value: items, nextOffset: cur };
  }
  throw new Error(`Unsupported RESP prefix: ${prefix}`);
}

class NativeRespRedisClient implements LightweightRedisClient {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly password?: string,
    private readonly useTls = false,
  ) {}

  private execBatch(commands: string[][]): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const allCmds = this.password ? [['AUTH', this.password], ...commands] : commands;
      const socket = this.useTls
        ? tls.connect({ host: this.host, port: this.port, rejectUnauthorized: true })
        : net.createConnection({ host: this.host, port: this.port });

      let received = Buffer.alloc(0);
      const expectedCount = allCmds.length;
      let settled = false;

      const finishError = (err: Error) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(err);
      };

      socket.setTimeout(1500);
      socket.on('timeout', () => finishError(new Error('Redis timeout')));
      socket.on('error', (err) => finishError(err));
      socket.on('connect', () => {
        const payload = Buffer.concat(allCmds.map((c) => encodeRespCommand(c)));
        socket.write(payload);
      });
      socket.on('data', (chunk: Buffer) => {
        received = Buffer.concat([received, chunk]);
        try {
          const results: any[] = [];
          let offset = 0;
          while (results.length < expectedCount) {
            const parsed = parseNextRespValue(received, offset);
            if (!parsed) return; // Wait for more bytes
            results.push(parsed.value);
            offset = parsed.nextOffset;
          }
          settled = true;
          socket.end();
          resolve(this.password ? results.slice(1) : results);
        } catch (err) {
          finishError(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });
  }

  async get(key: string): Promise<string | null> {
    const [val] = await this.execBatch([['GET', key]]);
    return val === null || val === undefined ? null : String(val);
  }

  async set(
    key: string,
    value: string,
    pxFlag: 'PX',
    pxMs: number,
    nxFlag?: 'NX',
  ): Promise<'OK' | null> {
    const args = ['SET', key, value, pxFlag, String(pxMs)];
    if (nxFlag) args.push(nxFlag);
    const [res] = await this.execBatch([args]);
    return res === 'OK' ? 'OK' : null;
  }

  async pttl(key: string): Promise<number> {
    const [val] = await this.execBatch([['PTTL', key]]);
    return Number(val ?? -2);
  }

  async evalIncrExpire(key: string, ttlMs: number): Promise<[number, number]> {
    const script =
      "local c=redis.call('INCR',KEYS[1]); if c==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return {c, redis.call('PTTL',KEYS[1])}";
    const [res] = await this.execBatch([['EVAL', script, '1', key, String(ttlMs)]]);
    return [Number(res?.[0] ?? 1), Number(res?.[1] ?? ttlMs)];
  }
}

/**
 * Returns a shared zero-dependency Redis client when REDIS_HOST is configured.
 * Returns null in unit tests or when Redis is intentionally disabled.
 */
export function getSharedRedisClient(
  configService?: ConfigService,
  _logger?: Logger,
): LightweightRedisClient | null {
  const host = configService?.get<string>('REDIS_HOST') || process.env.REDIS_HOST;
  if (!host) {
    return null;
  }
  const port = Number(configService?.get<number>('REDIS_PORT') ?? process.env.REDIS_PORT ?? 6379);
  const password = configService?.get<string>('REDIS_PASSWORD') ?? process.env.REDIS_PASSWORD;
  const useTls =
    (configService?.get<string>('REDIS_TLS') ?? process.env.REDIS_TLS) === 'true';

  const cacheKey = `${host}:${port}:${useTls ? 'tls' : 'tcp'}`;
  let client = clients.get(cacheKey);
  if (!client) {
    client = new NativeRespRedisClient(host, port, password, useTls);
    clients.set(cacheKey, client);
  }
  return client;
}

export async function closeAllSharedRedisClients(): Promise<void> {
  clients.clear();
}
