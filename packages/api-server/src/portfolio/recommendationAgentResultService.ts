import type { Redis } from 'ioredis';
import type pg from 'pg';
import { publishNotification } from '../notifications/notificationService.js';
import { publishBriefingLifecycleEvent } from './briefingEventPublisher.js';
import { listLeadershipUserIds } from './leadershipUsers.js';
import {
  createRecommendation,
  findActiveRecommendationByPattern,
  type RecommendationRecord,
} from './recommendationRepository.js';

export interface RecommendationResultPayload {
  resultType: 'RecommendationResult';
  jobId: string;
  status: 'ready' | 'failed' | 'skipped';
  title?: string;
  rationale?: string;
  supportingData?: Record<string, unknown>;
  patternKey?: string;
  error?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseRecommendationAgentResult(body: unknown): RecommendationResultPayload | null {
  if (!isObject(body) || body.resultType !== 'RecommendationResult') {
    return null;
  }
  if (typeof body.jobId !== 'string') {
    return null;
  }

  const status =
    body.status === 'failed' ? 'failed' : body.status === 'skipped' ? 'skipped' : 'ready';

  return {
    resultType: 'RecommendationResult',
    jobId: body.jobId,
    status,
    title: typeof body.title === 'string' ? body.title : undefined,
    rationale: typeof body.rationale === 'string' ? body.rationale : undefined,
    supportingData: isObject(body.supportingData) ? body.supportingData : undefined,
    patternKey: typeof body.patternKey === 'string' ? body.patternKey : undefined,
    error: typeof body.error === 'string' ? body.error : undefined,
  };
}

export async function applyRecommendationAgentResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: RecommendationResultPayload
): Promise<{ status: 'ready' | 'failed' | 'skipped'; recommendation?: RecommendationRecord }> {
  if (result.status === 'failed' || result.status === 'skipped') {
    return { status: result.status };
  }

  if (!result.title || !result.patternKey) {
    return { status: 'failed' };
  }

  const existing = await findActiveRecommendationByPattern(pool, result.patternKey);
  if (existing) {
    return { status: 'skipped' };
  }

  const recommendation = await createRecommendation(pool, {
    title: result.title,
    rationale: result.rationale ?? null,
    supportingData: result.supportingData ?? {},
    patternKey: result.patternKey,
  });

  const leadershipIds = await listLeadershipUserIds(pool);
  await Promise.all(
    leadershipIds.map((userId) =>
      publishNotification(pool, redisCache, {
        userId,
        type: 'recommendation_created',
        payload: {
          recommendationId: recommendation.id,
          title: recommendation.title,
          message: `New strategic recommendation: ${recommendation.title}`,
        },
      })
    )
  );

  await publishBriefingLifecycleEvent(redisCache, {
    type: 'RecommendationCreated',
    recommendationId: recommendation.id,
    title: recommendation.title,
    createdAt: recommendation.createdAt,
  });

  return { status: 'ready', recommendation };
}
