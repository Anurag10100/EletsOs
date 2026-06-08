import type { Redis } from 'ioredis';
import { MEMORY_EVENTS_CHANNEL, type MemoryLifecycleEvent } from './channels.js';

export async function publishMemoryLifecycleEvent(
  redisCache: Redis,
  event: Omit<MemoryLifecycleEvent, 'at'> & { at?: string }
): Promise<void> {
  const payload: MemoryLifecycleEvent = {
    ...event,
    at: event.at ?? new Date().toISOString(),
  };
  await redisCache.publish(MEMORY_EVENTS_CHANNEL, JSON.stringify(payload));
}
