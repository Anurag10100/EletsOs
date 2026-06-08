import type { Driver } from 'neo4j-driver';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { DealStage } from '../deals/types.js';
import { getEventById } from '../events/eventRepository.js';
import { publishForecastUpdated, publishRevenueRiskAlert } from './forecastEventPublisher.js';
import {
  getOrganizationSponsorLikelihoods,
  resolveSponsorLikelihood,
} from './sponsorScoreLookup.js';

const STAGE_WEIGHTS: Record<DealStage, number> = {
  prospecting: 0.1,
  qualified: 0.25,
  proposal: 0.5,
  negotiation: 0.75,
  won: 1,
  lost: 0,
};

export const DEFAULT_RISK_THRESHOLD_RATIO = 0.7;

export interface RevenueForecastSnapshot {
  eventId: string;
  weightedAmount: number;
  bestCaseAmount: number;
  worstCaseAmount: number;
  calculatedAt: string;
}

export interface EventForecastView {
  eventId: string;
  eventTitle: string;
  revenueTarget: number | null;
  weightedAmount: number;
  bestCaseAmount: number;
  worstCaseAmount: number;
  gapToTarget: number | null;
  gapPercent: number | null;
  calculatedAt: string | null;
  atRisk: boolean;
}

export interface RevenueForecastView {
  riskThresholdRatio: number;
  events: EventForecastView[];
  portfolio: {
    weightedAmount: number;
    bestCaseAmount: number;
    worstCaseAmount: number;
    revenueTarget: number | null;
    gapToTarget: number | null;
    atRisk: boolean;
  };
  riskAlerts: Array<{
    eventId: string;
    eventTitle: string;
    weightedAmount: number;
    revenueTarget: number;
    gapToTarget: number;
    message: string;
  }>;
}

export interface ForecastRecalcContext {
  neo4j?: Driver;
  redisCache?: Redis;
  riskThresholdRatio?: number;
}

interface DealRow {
  stage: DealStage;
  amount: string | null;
  organization_id: string | null;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeGap(target: number | null, weighted: number): number | null {
  if (target === null || !Number.isFinite(target)) {
    return null;
  }
  return roundCurrency(target - weighted);
}

function computeGapPercent(target: number | null, weighted: number): number | null {
  if (target === null || !Number.isFinite(target) || target <= 0) {
    return null;
  }
  return roundCurrency((weighted / target) * 100);
}

function isAtRisk(
  target: number | null,
  weighted: number,
  thresholdRatio: number
): boolean {
  if (target === null || !Number.isFinite(target) || target <= 0) {
    return false;
  }
  return weighted < target * thresholdRatio;
}

export async function recalculateEventForecast(
  pool: pg.Pool,
  eventId: string,
  context: ForecastRecalcContext = {}
): Promise<RevenueForecastSnapshot> {
  const result = await pool.query<DealRow>(
    `SELECT stage, amount, organization_id FROM deals WHERE event_id = $1`,
    [eventId]
  );

  const organizationIds = result.rows
    .map((row) => row.organization_id)
    .filter((id): id is string => Boolean(id));
  const sponsorScores = context.neo4j
    ? await getOrganizationSponsorLikelihoods(context.neo4j, organizationIds)
    : new Map<string, number>();

  let weighted = 0;
  let bestCase = 0;
  let worstCase = 0;

  for (const row of result.rows) {
    const amount = row.amount ? Number(row.amount) : 0;
    if (!Number.isFinite(amount) || amount <= 0) {
      continue;
    }
    const stageWeight = STAGE_WEIGHTS[row.stage];
    const sponsorLikelihood = resolveSponsorLikelihood(sponsorScores, row.organization_id);
    const sponsorAdjustedWeight = stageWeight * sponsorLikelihood;

    weighted += amount * sponsorAdjustedWeight;
    if (row.stage === 'lost') {
      continue;
    }
    bestCase += amount * sponsorLikelihood;
    worstCase += amount * (row.stage === 'won' ? 1 : sponsorAdjustedWeight * 0.5);
  }

  weighted = roundCurrency(weighted);
  bestCase = roundCurrency(bestCase);
  worstCase = roundCurrency(worstCase);

  await pool.query(`DELETE FROM revenue_forecasts WHERE event_id = $1`, [eventId]);
  const upsert = await pool.query<{ calculated_at: string }>(
    `INSERT INTO revenue_forecasts (event_id, weighted_amount, best_case_amount, worst_case_amount)
     VALUES ($1, $2, $3, $4)
     RETURNING calculated_at`,
    [eventId, weighted, bestCase, worstCase]
  );

  const snapshot: RevenueForecastSnapshot = {
    eventId,
    weightedAmount: weighted,
    bestCaseAmount: bestCase,
    worstCaseAmount: worstCase,
    calculatedAt: upsert.rows[0]?.calculated_at ?? new Date().toISOString(),
  };

  if (context.redisCache) {
    const event = await getEventById(pool, eventId);
    if (event) {
      const revenueTarget = event.revenueTarget ? Number(event.revenueTarget) : null;
      const thresholdRatio = context.riskThresholdRatio ?? DEFAULT_RISK_THRESHOLD_RATIO;
      const gapToTarget = computeGap(revenueTarget, weighted);

      await publishForecastUpdated(context.redisCache, {
        type: 'ForecastUpdated',
        eventId,
        eventTitle: event.title,
        weightedAmount: weighted,
        bestCaseAmount: bestCase,
        worstCaseAmount: worstCase,
        revenueTarget,
        gapToTarget,
        calculatedAt: snapshot.calculatedAt,
      });

      if (isAtRisk(revenueTarget, weighted, thresholdRatio) && revenueTarget !== null) {
        const gap = gapToTarget ?? revenueTarget - weighted;
        await publishRevenueRiskAlert(context.redisCache, {
          type: 'RevenueRiskAlert',
          eventId,
          eventTitle: event.title,
          weightedAmount: weighted,
          revenueTarget,
          thresholdRatio,
          gapToTarget: gap,
          message: `Weighted forecast is below ${Math.round(thresholdRatio * 100)}% of the revenue target for ${event.title}.`,
          alertedAt: new Date().toISOString(),
        });
      }
    }
  }

  return snapshot;
}

export async function getRevenueForecastView(
  pool: pg.Pool,
  context: ForecastRecalcContext = {}
): Promise<RevenueForecastView> {
  const thresholdRatio = context.riskThresholdRatio ?? DEFAULT_RISK_THRESHOLD_RATIO;

  const result = await pool.query<{
    id: string;
    title: string;
    revenue_target: string | null;
    weighted_amount: string | null;
    best_case_amount: string | null;
    worst_case_amount: string | null;
    calculated_at: string | null;
  }>(
    `SELECT e.id,
            e.title,
            e.revenue_target,
            rf.weighted_amount,
            rf.best_case_amount,
            rf.worst_case_amount,
            rf.calculated_at
     FROM events e
     LEFT JOIN LATERAL (
       SELECT weighted_amount, best_case_amount, worst_case_amount, calculated_at
       FROM revenue_forecasts
       WHERE event_id = e.id
       ORDER BY calculated_at DESC
       LIMIT 1
     ) rf ON true
     WHERE e.status = 'active'
     ORDER BY e.created_at DESC`
  );

  const events: EventForecastView[] = [];
  const riskAlerts: RevenueForecastView['riskAlerts'] = [];

  let portfolioWeighted = 0;
  let portfolioBest = 0;
  let portfolioWorst = 0;
  let portfolioTarget = 0;
  let hasPortfolioTarget = false;

  for (const row of result.rows) {
    let weighted = row.weighted_amount ? Number(row.weighted_amount) : null;
    let bestCase = row.best_case_amount ? Number(row.best_case_amount) : null;
    let worstCase = row.worst_case_amount ? Number(row.worst_case_amount) : null;
    let calculatedAt = row.calculated_at;

    if (weighted === null && context.neo4j) {
      const snapshot = await recalculateEventForecast(pool, row.id, context);
      weighted = snapshot.weightedAmount;
      bestCase = snapshot.bestCaseAmount;
      worstCase = snapshot.worstCaseAmount;
      calculatedAt = snapshot.calculatedAt;
    }

    const revenueTarget = row.revenue_target ? Number(row.revenue_target) : null;
    const weightedAmount = weighted ?? 0;
    const bestCaseAmount = bestCase ?? 0;
    const worstCaseAmount = worstCase ?? 0;
    const gapToTarget = computeGap(revenueTarget, weightedAmount);
    const atRisk = isAtRisk(revenueTarget, weightedAmount, thresholdRatio);

    events.push({
      eventId: row.id,
      eventTitle: row.title,
      revenueTarget,
      weightedAmount,
      bestCaseAmount,
      worstCaseAmount,
      gapToTarget,
      gapPercent: computeGapPercent(revenueTarget, weightedAmount),
      calculatedAt,
      atRisk,
    });

    portfolioWeighted += weightedAmount;
    portfolioBest += bestCaseAmount;
    portfolioWorst += worstCaseAmount;
    if (revenueTarget !== null && Number.isFinite(revenueTarget)) {
      hasPortfolioTarget = true;
      portfolioTarget += revenueTarget;
    }

    if (atRisk && revenueTarget !== null) {
      riskAlerts.push({
        eventId: row.id,
        eventTitle: row.title,
        weightedAmount,
        revenueTarget,
        gapToTarget: gapToTarget ?? revenueTarget - weightedAmount,
        message: `Weighted forecast is below ${Math.round(thresholdRatio * 100)}% of target.`,
      });
    }
  }

  const portfolioRevenueTarget = hasPortfolioTarget ? roundCurrency(portfolioTarget) : null;
  const portfolioWeightedAmount = roundCurrency(portfolioWeighted);

  return {
    riskThresholdRatio: thresholdRatio,
    events,
    portfolio: {
      weightedAmount: portfolioWeightedAmount,
      bestCaseAmount: roundCurrency(portfolioBest),
      worstCaseAmount: roundCurrency(portfolioWorst),
      revenueTarget: portfolioRevenueTarget,
      gapToTarget: computeGap(portfolioRevenueTarget, portfolioWeightedAmount),
      atRisk: isAtRisk(portfolioRevenueTarget, portfolioWeightedAmount, thresholdRatio),
    },
    riskAlerts,
  };
}
