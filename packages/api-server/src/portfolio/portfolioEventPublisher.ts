import type { Redis } from 'ioredis';
import { PORTFOLIO_EVENTS_CHANNEL, type PortfolioUpdatedEvent } from './channels.js';

export async function publishPortfolioUpdated(
  redisCache: Redis,
  payload: PortfolioUpdatedEvent
): Promise<void> {
  await redisCache.publish(PORTFOLIO_EVENTS_CHANNEL, JSON.stringify(payload));
}
