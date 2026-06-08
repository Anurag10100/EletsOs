import { Redis, type Redis as RedisClient } from 'ioredis';
import type pg from 'pg';
import { getEventById } from '../events/eventRepository.js';
import { publishNotification } from '../notifications/notificationService.js';
import { RISK_EVENTS_CHANNEL, type RiskLifecycleEvent } from './riskChannels.js';
import {
  getRiskFlagById,
  recordRiskFlagNotification,
  wasRiskFlagNotifiedRecently,
} from './riskFlagRepository.js';

export interface EscalationNotifierDeps {
  postgres: pg.Pool;
  redisCache: RedisClient;
  reescalationIntervalMs: number;
}

async function notifyUser(
  deps: EscalationNotifierDeps,
  flagId: string,
  userId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const recentlyNotified = await wasRiskFlagNotifiedRecently(
    deps.postgres,
    flagId,
    userId,
    deps.reescalationIntervalMs
  );
  if (recentlyNotified) {
    return;
  }

  const isRenotification = await deps.postgres.query(
    `SELECT 1 FROM risk_flag_notifications WHERE risk_flag_id = $1 AND user_id = $2`,
    [flagId, userId]
  );

  await publishNotification(deps.postgres, deps.redisCache, {
    userId,
    type: 'risk_flag_escalation',
    payload,
  });

  await recordRiskFlagNotification(
    deps.postgres,
    flagId,
    userId,
    (isRenotification.rowCount ?? 0) > 0
  );
}

async function handleRiskFlagCreated(
  deps: EscalationNotifierDeps,
  event: Extract<RiskLifecycleEvent, { type: 'RiskFlagCreated' }>
): Promise<void> {
  const flag = await getRiskFlagById(deps.postgres, event.eventId, event.riskFlagId);
  if (!flag || flag.status !== 'open') {
    return;
  }

  const eventRecord = await getEventById(deps.postgres, event.eventId);
  const recipients = new Set<string>();

  if (eventRecord?.leadUserId) {
    recipients.add(eventRecord.leadUserId);
  }

  if (flag.taskId) {
    const taskResult = await deps.postgres.query<{ assignee_id: string | null }>(
      `SELECT assignee_id FROM tasks WHERE id = $1`,
      [flag.taskId]
    );
    const assigneeId = taskResult.rows[0]?.assignee_id;
    if (assigneeId) {
      recipients.add(assigneeId);
    }
  }

  const payload = {
    riskFlagId: flag.id,
    eventId: flag.eventId,
    taskId: flag.taskId,
    milestoneId: flag.milestoneId,
    severity: flag.severity,
    reason: flag.reason,
    message: `Risk flagged: ${flag.reason}`,
  };

  for (const userId of recipients) {
    await notifyUser(deps, flag.id, userId, payload);
  }
}

export function createEscalationNotifier(
  redisUrl: string,
  deps: EscalationNotifierDeps
): { close: () => Promise<void> } {
  const subscriber = new Redis(redisUrl);

  const onMessage = (channel: string, message: string) => {
    if (channel !== RISK_EVENTS_CHANNEL) {
      return;
    }
    try {
      const event = JSON.parse(message) as RiskLifecycleEvent;
      if (event.type === 'RiskFlagCreated') {
        void handleRiskFlagCreated(deps, event).catch((error) => {
          console.error('[escalation-notifier] failed to deliver notifications', error);
        });
      }
    } catch (error) {
      console.error('[escalation-notifier] malformed event payload', error);
    }
  };

  void subscriber.subscribe(RISK_EVENTS_CHANNEL);
  subscriber.on('message', onMessage);

  return {
    close: async () => {
      subscriber.off('message', onMessage);
      await subscriber.unsubscribe(RISK_EVENTS_CHANNEL);
      await subscriber.quit();
    },
  };
}

export { handleRiskFlagCreated };
