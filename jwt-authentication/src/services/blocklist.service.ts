import Redis from 'ioredis';
import { env } from '../config/env';

const redis = new Redis(env.REDIS_URL);

const BLOCKLIST_PREFIX = 'blocklist:jti:';

export async function blockJti(jti: string, ttlSeconds: number): Promise<void> {
  await redis.set(`${BLOCKLIST_PREFIX}${jti}`, '1', 'EX', ttlSeconds);
}

export async function isBlocked(jti: string): Promise<boolean> {
  const result = await redis.get(`${BLOCKLIST_PREFIX}${jti}`);
  return result !== null;
}

export { redis };
