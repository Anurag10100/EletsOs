import type { Driver } from 'neo4j-driver';
import { withNeo4jSession } from '../graph/types.js';

const DEFAULT_SPONSOR_LIKELIHOOD = 0.5;

/** Batch-load sponsor score likelihoods for deal organizations. */
export async function getOrganizationSponsorLikelihoods(
  driver: Driver,
  organizationIds: string[]
): Promise<Map<string, number>> {
  const uniqueIds = [...new Set(organizationIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return new Map();
  }

  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization)
       WHERE o.id IN $ids
       RETURN o.id AS id, o.sponsorScoreLikelihood AS likelihood`,
      { ids: uniqueIds }
    );

    const scores = new Map<string, number>();
    for (const record of result.records) {
      const id = String(record.get('id'));
      const raw = record.get('likelihood');
      const likelihood = raw === null || raw === undefined ? DEFAULT_SPONSOR_LIKELIHOOD : Number(raw);
      scores.set(id, Number.isFinite(likelihood) ? likelihood : DEFAULT_SPONSOR_LIKELIHOOD);
    }
    return scores;
  });
}

export function resolveSponsorLikelihood(
  scores: Map<string, number>,
  organizationId: string | null
): number {
  if (!organizationId) {
    return DEFAULT_SPONSOR_LIKELIHOOD;
  }
  return scores.get(organizationId) ?? DEFAULT_SPONSOR_LIKELIHOOD;
}
