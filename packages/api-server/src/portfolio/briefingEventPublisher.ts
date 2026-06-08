import type { Redis } from 'ioredis';
import {
  BRIEFING_EVENTS_CHANNEL,
  type BriefingLifecycleEvent,
} from './briefingChannels.js';

export async function publishBriefingLifecycleEvent(
  redisCache: Redis,
  payload: BriefingLifecycleEvent
): Promise<void> {
  await redisCache.publish(BRIEFING_EVENTS_CHANNEL, JSON.stringify(payload));
}
