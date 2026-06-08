import type { Redis } from 'ioredis';
import {
  RISK_EVENTS_CHANNEL,
  type RiskFlagCreatedEvent,
  type RiskFlagResolvedEvent,
} from './riskChannels.js';

export async function publishRiskFlagCreated(
  redisCache: Redis,
  payload: RiskFlagCreatedEvent
): Promise<void> {
  await redisCache.publish(RISK_EVENTS_CHANNEL, JSON.stringify(payload));
}

export async function publishRiskFlagResolved(
  redisCache: Redis,
  payload: RiskFlagResolvedEvent
): Promise<void> {
  await redisCache.publish(RISK_EVENTS_CHANNEL, JSON.stringify(payload));
}
