import type { Redis } from 'ioredis';
import type pg from 'pg';
import { DEFAULT_RISK_THRESHOLD_RATIO } from '../revenue/forecastService.js';

const DASHBOARD_CACHE_KEY = 'portfolio:dashboard';
const DEFAULT_CACHE_TTL_SECONDS = 60;

export interface PortfolioEventCard {
  eventId: string;
  title: string;
  eventDate: string | null;
  revenueTarget: number | null;
  weightedForecast: number | null;
  gapToTarget: number | null;
  pipelinePercent: number | null;
  taskCompletionPercent: number;
  tasksCompleted: number;
  tasksTotal: number;
  activeRiskFlags: number;
  highestRiskSeverity: 'low' | 'medium' | 'high' | null;
  atRiskRevenue: boolean;
}

export interface PortfolioDashboardView {
  events: PortfolioEventCard[];
  refreshedAt: string;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeGap(target: number | null, weighted: number | null): number | null {
  if (target === null || weighted === null || !Number.isFinite(target)) {
    return null;
  }
  return roundCurrency(target - weighted);
}

function computePipelinePercent(target: number | null, weighted: number | null): number | null {
  if (target === null || weighted === null || target <= 0) {
    return null;
  }
  return Math.min(100, Math.round((weighted / target) * 100));
}

function isAtRisk(
  target: number | null,
  weighted: number | null,
  thresholdRatio: number
): boolean {
  if (target === null || weighted === null || target <= 0) {
    return false;
  }
  return weighted < target * thresholdRatio;
}

async function queryPortfolioDashboard(
  pool: pg.Pool,
  thresholdRatio: number
): Promise<PortfolioDashboardView> {
  const result = await pool.query<{
    id: string;
    title: string;
    event_date: string | null;
    revenue_target: string | null;
    tasks_total: string;
    tasks_completed: string;
    active_risk_flags: string;
    highest_risk_severity: string | null;
    weighted_amount: string | null;
  }>(
    `SELECT e.id,
            e.title,
            e.event_date,
            e.revenue_target,
            count(t.id)::text AS tasks_total,
            count(t.id) FILTER (WHERE t.status = 'done')::text AS tasks_completed,
            count(rf.id) FILTER (WHERE rf.status = 'open')::text AS active_risk_flags,
            max(
              CASE rf.severity
                WHEN 'high' THEN 3
                WHEN 'medium' THEN 2
                WHEN 'low' THEN 1
                ELSE 0
              END
            )::text AS highest_risk_severity,
            latest_forecast.weighted_amount
     FROM events e
     LEFT JOIN tasks t ON t.event_id = e.id
     LEFT JOIN risk_flags rf ON rf.event_id = e.id
     LEFT JOIN LATERAL (
       SELECT weighted_amount
       FROM revenue_forecasts
       WHERE event_id = e.id
       ORDER BY calculated_at DESC
       LIMIT 1
     ) latest_forecast ON true
     WHERE e.status = 'active'
     GROUP BY e.id, e.title, e.event_date, e.revenue_target, latest_forecast.weighted_amount
     ORDER BY e.event_date NULLS LAST, e.created_at DESC`
  );

  const events: PortfolioEventCard[] = result.rows.map((row) => {
    const tasksTotal = Number(row.tasks_total);
    const tasksCompleted = Number(row.tasks_completed);
    const taskCompletionPercent =
      tasksTotal === 0 ? 0 : Math.round((tasksCompleted / tasksTotal) * 100);
    const revenueTarget = row.revenue_target ? Number(row.revenue_target) : null;
    const weightedForecast = row.weighted_amount ? Number(row.weighted_amount) : null;
    const severityRank = row.highest_risk_severity ? Number(row.highest_risk_severity) : 0;
    const highestRiskSeverity =
      severityRank >= 3 ? 'high' : severityRank === 2 ? 'medium' : severityRank === 1 ? 'low' : null;

    return {
      eventId: row.id,
      title: row.title,
      eventDate: row.event_date,
      revenueTarget,
      weightedForecast,
      gapToTarget: computeGap(revenueTarget, weightedForecast),
      pipelinePercent: computePipelinePercent(revenueTarget, weightedForecast),
      taskCompletionPercent,
      tasksCompleted,
      tasksTotal,
      activeRiskFlags: Number(row.active_risk_flags),
      highestRiskSeverity,
      atRiskRevenue: isAtRisk(revenueTarget, weightedForecast, thresholdRatio),
    };
  });

  return {
    events,
    refreshedAt: new Date().toISOString(),
  };
}

export async function getPortfolioDashboard(
  pool: pg.Pool,
  redisCache: Redis,
  options: { cacheTtlSeconds?: number; riskThresholdRatio?: number } = {}
): Promise<PortfolioDashboardView> {
  const cacheTtlSeconds = options.cacheTtlSeconds ?? DEFAULT_CACHE_TTL_SECONDS;
  const thresholdRatio = options.riskThresholdRatio ?? DEFAULT_RISK_THRESHOLD_RATIO;

  const cached = await redisCache.get(DASHBOARD_CACHE_KEY);
  if (cached) {
    return JSON.parse(cached) as PortfolioDashboardView;
  }

  const dashboard = await queryPortfolioDashboard(pool, thresholdRatio);
  await redisCache.setex(DASHBOARD_CACHE_KEY, cacheTtlSeconds, JSON.stringify(dashboard));
  return dashboard;
}

export async function refreshPortfolioDashboardCache(
  pool: pg.Pool,
  redisCache: Redis,
  options: { cacheTtlSeconds?: number; riskThresholdRatio?: number } = {}
): Promise<PortfolioDashboardView> {
  await redisCache.del(DASHBOARD_CACHE_KEY);
  return getPortfolioDashboard(pool, redisCache, options);
}

export async function invalidatePortfolioDashboardCache(redisCache: Redis): Promise<void> {
  await redisCache.del(DASHBOARD_CACHE_KEY);
}
