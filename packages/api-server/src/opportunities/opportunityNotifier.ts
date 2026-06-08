import { Redis, type Redis as RedisClient } from 'ioredis';
import type pg from 'pg';
import { listActiveUserIds } from '../auth/userRepository.js';
import { publishNotification } from '../notifications/notificationService.js';
import { OPPORTUNITY_EVENTS_CHANNEL, type OpportunityLifecycleEvent } from './channels.js';
import {
  getOpportunityById,
  hasUserActedOnOpportunity,
  recordOpportunityNotification,
  wasOpportunityNotified,
} from './opportunityRepository.js';

export interface OpportunityNotifierDeps {
  postgres: pg.Pool;
  redisCache: RedisClient;
}

async function notifyEligibleUsers(
  deps: OpportunityNotifierDeps,
  opportunityId: string
): Promise<void> {
  const opportunity = await getOpportunityById(deps.postgres, opportunityId);
  if (!opportunity || opportunity.status !== 'active') {
    return;
  }

  const userIds = await listActiveUserIds(deps.postgres);
  for (const userId of userIds) {
    const alreadyNotified = await wasOpportunityNotified(deps.postgres, opportunityId, userId);
    const userActed = await hasUserActedOnOpportunity(deps.postgres, opportunityId, userId);
    if (alreadyNotified || userActed) {
      continue;
    }

    await publishNotification(deps.postgres, deps.redisCache, {
      userId,
      type: 'opportunity_created',
      payload: {
        opportunityId,
        title: opportunity.title,
        vertical: opportunity.vertical,
        confidence: opportunity.confidence,
        message: opportunity.resurfacedAt
          ? `Opportunity resurfaced: ${opportunity.title}`
          : `New opportunity: ${opportunity.title}`,
        resurfaced: Boolean(opportunity.resurfacedAt),
      },
    });
    await recordOpportunityNotification(deps.postgres, opportunityId, userId);
  }
}

export function createOpportunityNotifier(
  redisUrl: string,
  deps: OpportunityNotifierDeps
): { close: () => Promise<void> } {
  const subscriber = new Redis(redisUrl);

  const onMessage = (channel: string, message: string) => {
    if (channel !== OPPORTUNITY_EVENTS_CHANNEL) {
      return;
    }
    try {
      const event = JSON.parse(message) as OpportunityLifecycleEvent;
      if (event.type === 'OpportunityCreated' || event.type === 'OpportunityUpdated') {
        void notifyEligibleUsers(deps, event.opportunityId).catch((error) => {
          console.error('[opportunity-notifier] failed to deliver notifications', error);
        });
      }
    } catch (error) {
      console.error('[opportunity-notifier] malformed event payload', error);
    }
  };

  void subscriber.subscribe(OPPORTUNITY_EVENTS_CHANNEL);
  subscriber.on('message', onMessage);

  return {
    close: async () => {
      subscriber.off('message', onMessage);
      await subscriber.unsubscribe(OPPORTUNITY_EVENTS_CHANNEL);
      await subscriber.quit();
    },
  };
}

export { notifyEligibleUsers };
