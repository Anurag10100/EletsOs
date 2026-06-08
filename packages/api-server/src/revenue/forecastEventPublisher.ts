import type { Redis } from 'ioredis';
import {
  REVENUE_EVENTS_CHANNEL,
  type ForecastUpdatedEvent,
  type RevenueRiskAlertEvent,
} from './channels.js';

export async function publishForecastUpdated(
  redisCache: Redis,
  payload: ForecastUpdatedEvent
): Promise<void> {
  await redisCache.publish(REVENUE_EVENTS_CHANNEL, JSON.stringify(payload));
}

export async function publishRevenueRiskAlert(
  redisCache: Redis,
  payload: RevenueRiskAlertEvent
): Promise<void> {
  await redisCache.publish(REVENUE_EVENTS_CHANNEL, JSON.stringify(payload));
}
