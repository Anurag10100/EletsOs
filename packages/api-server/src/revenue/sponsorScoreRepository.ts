import type { Driver } from 'neo4j-driver';
import { withNeo4jSession, nodeToString } from '../graph/types.js';
import type { SponsorScore, SponsorScoreConfidence } from './sponsorScoreTypes.js';

function parseSignals(raw: unknown): string[] {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      return [];
    }
  }
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string');
  }
  return [];
}

export function mapSponsorScoreFromProps(props: Record<string, unknown>): SponsorScore | null {
  const likelihood = props.sponsorScoreLikelihood;
  if (likelihood === undefined || likelihood === null) {
    return null;
  }
  const numericLikelihood = Number(likelihood);
  if (!Number.isFinite(numericLikelihood)) {
    return null;
  }

  const confidenceRaw = nodeToString(props.sponsorScoreConfidence);
  const confidence: SponsorScoreConfidence = confidenceRaw === 'low' ? 'low' : 'high';

  return {
    likelihood: numericLikelihood,
    budgetMin:
      props.sponsorScoreBudgetMin !== undefined && props.sponsorScoreBudgetMin !== null
        ? Number(props.sponsorScoreBudgetMin)
        : null,
    budgetMax:
      props.sponsorScoreBudgetMax !== undefined && props.sponsorScoreBudgetMax !== null
        ? Number(props.sponsorScoreBudgetMax)
        : null,
    timing: nodeToString(props.sponsorScoreTiming) ?? 'Not assessed',
    signals: parseSignals(props.sponsorScoreSignals),
    confidence,
    updatedAt: nodeToString(props.sponsorScoreUpdatedAt),
  };
}

export async function updateOrganizationSponsorScore(
  driver: Driver,
  organizationId: string,
  score: Omit<SponsorScore, 'updatedAt'>
): Promise<SponsorScore | null> {
  const updatedAt = new Date().toISOString();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization {id: $id})
       SET o.sponsorScoreLikelihood = $likelihood,
           o.sponsorScoreBudgetMin = $budgetMin,
           o.sponsorScoreBudgetMax = $budgetMax,
           o.sponsorScoreTiming = $timing,
           o.sponsorScoreSignals = $signals,
           o.sponsorScoreConfidence = $confidence,
           o.sponsorScoreUpdatedAt = $updatedAt,
           o.updatedAt = datetime()
       RETURN o`,
      {
        id: organizationId,
        likelihood: score.likelihood,
        budgetMin: score.budgetMin,
        budgetMax: score.budgetMax,
        timing: score.timing,
        signals: JSON.stringify(score.signals),
        confidence: score.confidence,
        updatedAt,
      }
    );
    const record = result.records[0];
    if (!record) {
      return null;
    }
    const props = record.get('o').properties as Record<string, unknown>;
    return mapSponsorScoreFromProps(props);
  });
}

export async function getOrganizationSponsorScore(
  driver: Driver,
  organizationId: string
): Promise<SponsorScore | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(`MATCH (o:Organization {id: $id}) RETURN o`, {
      id: organizationId,
    });
    const record = result.records[0];
    if (!record) {
      return null;
    }
    return mapSponsorScoreFromProps(record.get('o').properties as Record<string, unknown>);
  });
}
