import type pg from 'pg';
import { dispatchGenerateEventDraft } from '../events/eventDraftDispatchService.js';
import { createEventDraft } from '../events/eventDraftRepository.js';
import {
  dismissRecommendation,
  getRecommendationById,
  markRecommendationActedOn,
  type RecommendationRecord,
} from './recommendationRepository.js';

export async function actOnRecommendation(
  pool: pg.Pool,
  recommendationId: string,
  userId: string,
  aiAgentServiceUrl: string
): Promise<{ recommendation: RecommendationRecord; eventDraftId: string; jobId: string } | null> {
  const existing = await getRecommendationById(pool, recommendationId);
  if (!existing || existing.status !== 'active') {
    return null;
  }

  const supporting = existing.supportingData;
  const title =
    typeof supporting.suggestedEventTitle === 'string'
      ? supporting.suggestedEventTitle
      : existing.title;
  const vertical =
    typeof supporting.vertical === 'string' ? supporting.vertical : 'General';

  const draft = await createEventDraft(pool, {
    title,
    vertical,
    createdBy: userId,
    context: {
      recommendationId: existing.id,
      recommendationTitle: existing.title,
      rationale: existing.rationale,
      supportingData: existing.supportingData,
    },
    status: 'pending',
  });

  const job = await dispatchGenerateEventDraft(aiAgentServiceUrl, {
    eventDraftId: draft.id,
    userId,
    title: draft.title,
    vertical: draft.vertical,
    context: draft.context,
  });

  const recommendation = await markRecommendationActedOn(pool, recommendationId, userId, draft.id);
  if (!recommendation) {
    return null;
  }

  return { recommendation, eventDraftId: draft.id, jobId: job.jobId };
}

export async function dismissRecommendationForUser(
  pool: pg.Pool,
  recommendationId: string,
  userId: string
): Promise<RecommendationRecord | null> {
  return dismissRecommendation(pool, recommendationId, userId);
}
