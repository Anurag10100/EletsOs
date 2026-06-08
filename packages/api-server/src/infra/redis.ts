import { Redis } from 'ioredis';

export interface RedisClients {
  queue: Redis;
  cache: Redis;
  /** Dedicated subscriber connection for pub/sub (cannot share with regular commands). */
  subscriber: Redis;
}

export function createRedisClients(queueUrl: string, cacheUrl: string): RedisClients {
  return {
    queue: new Redis(queueUrl, { maxRetriesPerRequest: null }),
    cache: new Redis(cacheUrl, { maxRetriesPerRequest: null }),
    subscriber: new Redis(cacheUrl, { maxRetriesPerRequest: null }),
  };
}

export async function checkRedis(clients: RedisClients): Promise<boolean> {
  try {
    const [queuePong, cachePong] = await Promise.all([
      clients.queue.ping(),
      clients.cache.ping(),
    ]);
    return queuePong === 'PONG' && cachePong === 'PONG';
  } catch {
    return false;
  }
}

export async function closeRedisClients(clients: RedisClients): Promise<void> {
  await Promise.all([clients.queue.quit(), clients.cache.quit(), clients.subscriber.quit()]);
}
