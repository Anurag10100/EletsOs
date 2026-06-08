import type { Redis } from 'ioredis';
import type pg from 'pg';
import { publishNotification } from '../notifications/notificationService.js';
import {
  createBriefing,
  type BriefingActionItem,
  type BriefingRecord,
} from './briefingRepository.js';
import { publishBriefingLifecycleEvent } from './briefingEventPublisher.js';
import { listLeadershipUserIds } from './leadershipUsers.js';

export interface BriefingResultPayload {
  resultType: 'BriefingResult';
  jobId: string;
  status: 'ready' | 'failed';
  briefingType: 'scheduled' | 'on_demand';
  content?: string;
  actionItems?: BriefingActionItem[];
  requestedBy?: string | null;
  error?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseActionItems(raw: unknown): BriefingActionItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter((entry): entry is Record<string, unknown> => isObject(entry))
    .filter(
      (entry) =>
        typeof entry.label === 'string' &&
        typeof entry.link === 'string' &&
        typeof entry.entityType === 'string' &&
        typeof entry.entityId === 'string'
    )
    .map((entry) => ({
      label: entry.label as string,
      link: entry.link as string,
      entityType: entry.entityType as BriefingActionItem['entityType'],
      entityId: entry.entityId as string,
    }));
}

export function parseBriefingAgentResult(body: unknown): BriefingResultPayload | null {
  if (!isObject(body) || body.resultType !== 'BriefingResult') {
    return null;
  }
  if (typeof body.jobId !== 'string') {
    return null;
  }

  return {
    resultType: 'BriefingResult',
    jobId: body.jobId,
    status: body.status === 'failed' ? 'failed' : 'ready',
    briefingType: body.briefingType === 'on_demand' ? 'on_demand' : 'scheduled',
    content: typeof body.content === 'string' ? body.content : undefined,
    actionItems: parseActionItems(body.actionItems),
    requestedBy: typeof body.requestedBy === 'string' ? body.requestedBy : null,
    error: typeof body.error === 'string' ? body.error : undefined,
  };
}

export async function applyBriefingAgentResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: BriefingResultPayload
): Promise<{ status: 'ready' | 'failed'; briefing?: BriefingRecord }> {
  if (result.status === 'failed' || !result.content) {
    return { status: 'failed' };
  }

  const briefing = await createBriefing(pool, {
    type: result.briefingType,
    content: result.content,
    actionItems: result.actionItems ?? [],
    jobId: result.jobId,
    requestedBy: result.requestedBy ?? null,
  });

  const leadershipIds = await listLeadershipUserIds(pool);
  const notifyIds = new Set(leadershipIds);
  if (result.requestedBy) {
    notifyIds.add(result.requestedBy);
  }

  await Promise.all(
    [...notifyIds].map((userId) =>
      publishNotification(pool, redisCache, {
        userId,
        type: 'briefing_ready',
        payload: {
          briefingId: briefing.id,
          title: 'New executive briefing',
          message: 'A new executive briefing is ready to review.',
        },
      })
    )
  );

  await publishBriefingLifecycleEvent(redisCache, {
    type: 'BriefingReady',
    briefingId: briefing.id,
    briefingType: briefing.type,
    generatedAt: briefing.generatedAt,
  });

  return { status: 'ready', briefing };
}
