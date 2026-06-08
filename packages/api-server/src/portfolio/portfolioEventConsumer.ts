import { Redis } from 'ioredis';
import type pg from 'pg';
import { EVENT_ACTIVATED_CHANNEL } from '../events/channels.js';
import { RISK_EVENTS_CHANNEL } from '../apm/riskChannels.js';
import { REVENUE_EVENTS_CHANNEL } from '../revenue/channels.js';
import type { PortfolioUpdatedEvent } from './channels.js';
import { publishPortfolioUpdated } from './portfolioEventPublisher.js';
import {
  invalidatePortfolioDashboardCache,
  refreshPortfolioDashboardCache,
} from './portfolioService.js';
import {
  invalidateResourceAllocationCache,
  refreshResourceAllocationCache,
} from './resourceAllocationService.js';

export interface PortfolioEventConsumerDeps {
  postgres: pg.Pool;
  redisCache: Redis;
  cacheTtlSeconds: number;
  overCommitmentThreshold: number;
  riskThresholdRatio: number;
}

function reasonFromPayload(payload: { type?: string }): PortfolioUpdatedEvent['reason'] {
  switch (payload.type) {
    case 'RiskFlagCreated':
      return 'RiskFlagCreated';
    case 'RiskFlagResolved':
      return 'RiskFlagResolved';
    case 'RevenueRiskAlert':
      return 'RevenueRiskAlert';
    case 'ForecastUpdated':
      return 'ForecastUpdated';
    case 'EventActivated':
      return 'EventActivated';
    default:
      return 'cache_miss';
  }
}

export function createPortfolioEventConsumer(
  redisUrl: string,
  deps: PortfolioEventConsumerDeps
) {
  const subscriber = new Redis(redisUrl);

  const onMessage = (channel: string, raw: string) => {
    if (
      channel !== RISK_EVENTS_CHANNEL &&
      channel !== REVENUE_EVENTS_CHANNEL &&
      channel !== EVENT_ACTIVATED_CHANNEL
    ) {
      return;
    }

    void (async () => {
      let reason: PortfolioUpdatedEvent['reason'] = 'cache_miss';
      try {
        const payload = JSON.parse(raw) as { type?: string };
        reason = reasonFromPayload(payload);
      } catch {
        // Keep default reason.
      }

      await invalidatePortfolioDashboardCache(deps.redisCache);
      await invalidateResourceAllocationCache(deps.redisCache);
      await refreshPortfolioDashboardCache(deps.postgres, deps.redisCache, {
        cacheTtlSeconds: deps.cacheTtlSeconds,
        riskThresholdRatio: deps.riskThresholdRatio,
      });
      await refreshResourceAllocationCache(deps.postgres, deps.redisCache, {
        cacheTtlSeconds: deps.cacheTtlSeconds,
        overCommitmentThreshold: deps.overCommitmentThreshold,
      });

      await publishPortfolioUpdated(deps.redisCache, {
        type: 'PortfolioUpdated',
        refreshedAt: new Date().toISOString(),
        reason,
      });
    })().catch((error) => {
      console.error('[portfolio-event-consumer] refresh failed', error);
    });
  };

  void subscriber.subscribe(RISK_EVENTS_CHANNEL, REVENUE_EVENTS_CHANNEL, EVENT_ACTIVATED_CHANNEL);
  subscriber.on('message', onMessage);

  return {
    close: async () => {
      subscriber.off('message', onMessage);
      await subscriber.unsubscribe(
        RISK_EVENTS_CHANNEL,
        REVENUE_EVENTS_CHANNEL,
        EVENT_ACTIVATED_CHANNEL
      );
      await subscriber.quit();
    },
  };
}
