import type { Redis } from 'ioredis';
import type { RefreshSessionRecord } from './types.js';

const KEY_PREFIX = 'auth:refresh:';

function key(refreshTokenId: string): string {
  return `${KEY_PREFIX}${refreshTokenId}`;
}

export async function storeRefreshSession(
  redis: Redis,
  refreshTokenId: string,
  record: RefreshSessionRecord,
  ttlSeconds: number
): Promise<void> {
  await redis.set(key(refreshTokenId), JSON.stringify(record), 'EX', ttlSeconds);
}

export async function getRefreshSession(
  redis: Redis,
  refreshTokenId: string
): Promise<RefreshSessionRecord | null> {
  const raw = await redis.get(key(refreshTokenId));
  if (!raw) {
    return null;
  }
  return JSON.parse(raw) as RefreshSessionRecord;
}

export async function deleteRefreshSession(redis: Redis, refreshTokenId: string): Promise<void> {
  await redis.del(key(refreshTokenId));
}
