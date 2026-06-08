import type { Redis } from 'ioredis';
import type pg from 'pg';
import { dispatchGenerateEventDraft } from '../events/eventDraftDispatchService.js';
import { createEventDraft } from '../events/eventDraftRepository.js';
import { publishOpportunityEvent } from './opportunityEventPublisher.js';
import {
  countOpportunitySignals,
  createOpportunity,
  dismissOpportunity,
  getOpportunityById,
  markOpportunityInProgress,
  recordOpportunityUserAction,
  resurfaceOpportunityIfNewSignals,
  type CreateOpportunityInput,
} from './opportunityRepository.js';
import type { OpportunityDetail } from './types.js';

export async function ingestOpportunity(
  pool: pg.Pool,
  redisCache: Redis,
  input: CreateOpportunityInput
): Promise<OpportunityDetail> {
  const opportunity = await createOpportunity(pool, input);
  await publishOpportunityEvent(redisCache, {
    type: 'OpportunityCreated',
    opportunityId: opportunity.id,
  });
  return opportunity;
}

export async function actOnOpportunity(
  pool: pg.Pool,
  opportunityId: string,
  userId: string,
  aiAgentServiceUrl: string
): Promise<{ opportunity: OpportunityDetail; eventDraftId: string; jobId: string } | null> {
  const existing = await getOpportunityById(pool, opportunityId);
  if (!existing || existing.status !== 'active') {
    return null;
  }

  const draft = await createEventDraft(pool, {
    title: existing.title,
    vertical: existing.vertical ?? 'General',
    sourceOpportunityId: existing.id,
    createdBy: userId,
    context: {
      summary: existing.summary,
      recommendedAction: existing.recommendedAction,
      vertical: existing.vertical,
      confidence: existing.confidence,
      signals: existing.signals.map((signal) => ({
        id: signal.id,
        source: signal.source,
        title: signal.title,
      })),
    },
    status: 'pending',
  });

  const opportunity = await markOpportunityInProgress(pool, opportunityId, draft.id);
  if (!opportunity) {
    return null;
  }

  const job = await dispatchGenerateEventDraft(aiAgentServiceUrl, {
    eventDraftId: draft.id,
    userId,
    title: draft.title,
    vertical: draft.vertical,
    opportunityId: existing.id,
    context: draft.context,
  });

  await recordOpportunityUserAction(pool, opportunityId, userId, 'acted_on');
  return { opportunity, eventDraftId: draft.id, jobId: job.jobId };
}

export async function dismissOpportunityForUser(
  pool: pg.Pool,
  opportunityId: string,
  userId: string,
  reason: string | null
): Promise<OpportunityDetail | null> {
  const existing = await getOpportunityById(pool, opportunityId);
  if (!existing || !['active', 'in_progress'].includes(existing.status)) {
    return null;
  }

  const signalCount = await countOpportunitySignals(pool, opportunityId);
  const opportunity = await dismissOpportunity(pool, opportunityId, reason, signalCount);
  if (!opportunity) {
    return null;
  }

  await recordOpportunityUserAction(pool, opportunityId, userId, 'dismissed');
  return opportunity;
}

export async function checkOpportunityResurface(
  pool: pg.Pool,
  redisCache: Redis,
  opportunityId: string
): Promise<OpportunityDetail | null> {
  const resurfaced = await resurfaceOpportunityIfNewSignals(pool, opportunityId);
  if (!resurfaced) {
    return null;
  }

  await publishOpportunityEvent(redisCache, {
    type: 'OpportunityUpdated',
    opportunityId,
  });
  return resurfaced;
}
