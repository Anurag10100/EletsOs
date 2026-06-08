import type { Redis } from 'ioredis';
import {
  OPPORTUNITY_EVENTS_CHANNEL,
  type OpportunityEventType,
  type OpportunityLifecycleEvent,
} from './channels.js';

export async function publishOpportunityEvent(
  redisCache: Redis,
  event: { type: OpportunityEventType; opportunityId: string; at?: string }
): Promise<void> {
  const payload: OpportunityLifecycleEvent = {
    type: event.type,
    opportunityId: event.opportunityId,
    at: event.at ?? new Date().toISOString(),
  };
  await redisCache.publish(OPPORTUNITY_EVENTS_CHANNEL, JSON.stringify(payload));
}
