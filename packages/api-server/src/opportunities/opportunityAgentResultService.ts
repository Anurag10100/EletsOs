import type { Redis } from 'ioredis';
import type pg from 'pg';
import { checkOpportunityResurface, ingestOpportunity } from './opportunityService.js';
import { upsertSignals } from './signalRepository.js';
import { updateSignalSourceHealth } from './signalSourceRepository.js';
import { updateOpportunity } from './opportunityRepository.js';

export interface SignalBatchSourceStatus {
  slug: string;
  healthy: boolean;
  lastError?: string | null;
  signalCount: number;
}

export interface SignalBatchSignalInput {
  source: string;
  externalId: string;
  title: string;
  body?: string | null;
  vertical?: string | null;
  observedAt?: string | null;
}

export interface SignalBatchResult {
  resultType: 'SignalBatchResult';
  jobId: string;
  signals: SignalBatchSignalInput[];
  sources: SignalBatchSourceStatus[];
}

export interface OpportunityCreatedPayload {
  title: string;
  vertical?: string | null;
  summary?: string | null;
  confidence?: number | null;
  recommendedAction?: string | null;
  signalIds: string[];
}

export interface OpportunityCreatedResult {
  resultType: 'OpportunityCreatedResult';
  jobId: string;
  action: 'create' | 'update';
  opportunityId?: string | null;
  opportunity: OpportunityCreatedPayload;
}

export type OpportunityAgentJobResult = SignalBatchResult | OpportunityCreatedResult;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseSignalBatchResult(body: Record<string, unknown>): SignalBatchResult | null {
  if (body.resultType !== 'SignalBatchResult') {
    return null;
  }

  const signals = Array.isArray(body.signals)
    ? body.signals
        .filter((entry): entry is Record<string, unknown> => isObject(entry))
        .filter((entry) => typeof entry.source === 'string' && typeof entry.externalId === 'string')
        .map((entry) => ({
          source: entry.source as string,
          externalId: entry.externalId as string,
          title: typeof entry.title === 'string' ? entry.title : String(entry.externalId),
          body: typeof entry.body === 'string' ? entry.body : null,
          vertical: typeof entry.vertical === 'string' ? entry.vertical : null,
          observedAt: typeof entry.observedAt === 'string' ? entry.observedAt : null,
        }))
    : [];

  const sources = Array.isArray(body.sources)
    ? body.sources
        .filter((entry): entry is Record<string, unknown> => isObject(entry))
        .filter((entry) => typeof entry.slug === 'string')
        .map((entry) => ({
          slug: entry.slug as string,
          healthy: entry.healthy !== false,
          lastError: typeof entry.lastError === 'string' ? entry.lastError : null,
          signalCount: typeof entry.signalCount === 'number' ? entry.signalCount : 0,
        }))
    : [];

  return {
    resultType: 'SignalBatchResult',
    jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
    signals,
    sources,
  };
}

function parseOpportunityCreatedResult(body: Record<string, unknown>): OpportunityCreatedResult | null {
  if (body.resultType !== 'OpportunityCreatedResult' || !isObject(body.opportunity)) {
    return null;
  }

  const opportunity = body.opportunity;
  const signalIds = Array.isArray(opportunity.signalIds)
    ? opportunity.signalIds.filter((value): value is string => typeof value === 'string')
    : [];

  if (typeof opportunity.title !== 'string' || !opportunity.title.trim()) {
    return null;
  }

  return {
    resultType: 'OpportunityCreatedResult',
    jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
    action: body.action === 'update' ? 'update' : 'create',
    opportunityId: typeof body.opportunityId === 'string' ? body.opportunityId : null,
    opportunity: {
      title: opportunity.title,
      vertical: typeof opportunity.vertical === 'string' ? opportunity.vertical : null,
      summary: typeof opportunity.summary === 'string' ? opportunity.summary : null,
      confidence: typeof opportunity.confidence === 'number' ? opportunity.confidence : null,
      recommendedAction:
        typeof opportunity.recommendedAction === 'string' ? opportunity.recommendedAction : null,
      signalIds,
    },
  };
}

export function parseOpportunityAgentResult(body: unknown): OpportunityAgentJobResult | null {
  if (!isObject(body) || typeof body.resultType !== 'string') {
    return null;
  }

  if (body.resultType === 'SignalBatchResult') {
    return parseSignalBatchResult(body);
  }

  if (body.resultType === 'OpportunityCreatedResult') {
    return parseOpportunityCreatedResult(body);
  }

  return null;
}

export async function applySignalBatchResult(
  pool: pg.Pool,
  result: SignalBatchResult
): Promise<{ signalIds: string[]; signals: Awaited<ReturnType<typeof upsertSignals>> }> {
  const persisted = await upsertSignals(pool, result.signals);

  for (const source of result.sources) {
    await updateSignalSourceHealth(pool, source.slug, {
      healthy: source.healthy,
      lastError: source.lastError ?? null,
    });
  }

  return {
    signalIds: persisted.map((signal) => signal.id),
    signals: persisted,
  };
}

export async function applyOpportunityCreatedResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: OpportunityCreatedResult
): Promise<{ opportunityId: string }> {
  const payload = result.opportunity;

  if (result.action === 'update' && result.opportunityId) {
    const updated = await updateOpportunity(pool, result.opportunityId, {
      title: payload.title,
      vertical: payload.vertical,
      summary: payload.summary,
      confidence: payload.confidence,
      recommendedAction: payload.recommendedAction,
      signalIds: payload.signalIds,
    });
    if (!updated) {
      throw new Error(`Opportunity not found for update: ${result.opportunityId}`);
    }

    await checkOpportunityResurface(pool, redisCache, updated.id);
    return { opportunityId: updated.id };
  }

  const created = await ingestOpportunity(pool, redisCache, {
    title: payload.title,
    vertical: payload.vertical,
    summary: payload.summary,
    confidence: payload.confidence,
    recommendedAction: payload.recommendedAction,
    signalIds: payload.signalIds,
  });

  return { opportunityId: created.id };
}

export async function applyOpportunityAgentResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: OpportunityAgentJobResult
): Promise<Record<string, unknown>> {
  if (result.resultType === 'SignalBatchResult') {
    const batch = await applySignalBatchResult(pool, result);
    return {
      accepted: true,
      signalIds: batch.signalIds,
      signals: batch.signals,
    };
  }

  const created = await applyOpportunityCreatedResult(pool, redisCache, result);
  return {
    accepted: true,
    opportunityId: created.opportunityId,
  };
}
