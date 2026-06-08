import type { Driver } from 'neo4j-driver';
import { updateOrganizationSponsorScore } from './sponsorScoreRepository.js';
import type { SponsorScoreConfidence, SponsorScoreResultPayload } from './sponsorScoreTypes.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseSponsorScoreAgentResult(body: unknown): SponsorScoreResultPayload | null {
  if (!isObject(body) || body.resultType !== 'SponsorScoreResult') {
    return null;
  }
  if (typeof body.organizationId !== 'string' || typeof body.timing !== 'string') {
    return null;
  }

  const likelihood = Number(body.likelihood);
  if (!Number.isFinite(likelihood)) {
    return null;
  }

  const confidence: SponsorScoreConfidence = body.confidence === 'low' ? 'low' : 'high';
  const signals = Array.isArray(body.signals)
    ? body.signals.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    resultType: 'SponsorScoreResult',
    jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
    organizationId: body.organizationId,
    likelihood: Math.max(0, Math.min(1, likelihood)),
    budgetMin: typeof body.budgetMin === 'number' ? body.budgetMin : null,
    budgetMax: typeof body.budgetMax === 'number' ? body.budgetMax : null,
    timing: body.timing,
    signals,
    confidence,
  };
}

export async function applySponsorScoreAgentResult(
  driver: Driver,
  result: SponsorScoreResultPayload
) {
  const score = await updateOrganizationSponsorScore(driver, result.organizationId, {
    likelihood: result.likelihood,
    budgetMin: result.budgetMin ?? null,
    budgetMax: result.budgetMax ?? null,
    timing: result.timing,
    signals: result.signals,
    confidence: result.confidence,
  });

  return {
    organizationId: result.organizationId,
    sponsorScore: score,
  };
}
