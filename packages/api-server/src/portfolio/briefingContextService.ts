import type { Redis } from 'ioredis';
import type pg from 'pg';
import { getPortfolioDashboard } from './portfolioService.js';

export async function getBriefingContext(pool: pg.Pool, redisCache: Redis) {
  const dashboard = await getPortfolioDashboard(pool, redisCache);

  const risksResult = await pool.query<{
    event_id: string;
    event_title: string;
    severity: string;
    reason: string;
  }>(
    `SELECT rf.event_id, e.title AS event_title, rf.severity, rf.reason
     FROM risk_flags rf
     INNER JOIN events e ON e.id = rf.event_id
     WHERE rf.status = 'open' AND e.status = 'active'
     ORDER BY rf.created_at DESC
     LIMIT 20`
  );

  const opportunitiesResult = await pool.query<{
    id: string;
    title: string;
    vertical: string | null;
    summary: string | null;
    confidence: string | null;
    created_at: string;
  }>(
    `SELECT id, title, vertical, summary, confidence, created_at
     FROM opportunities
     WHERE status = 'active'
     ORDER BY created_at DESC
     LIMIT 10`
  );

  const pipelineMovesResult = await pool.query<{
    id: string;
    name: string;
    event_id: string | null;
    event_title: string | null;
    stage: string;
    amount: string | null;
    created_at: string;
  }>(
    `SELECT d.id, d.name, d.event_id, e.title AS event_title, d.stage, d.amount, d.created_at
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     WHERE d.created_at >= now() - interval '7 days'
       AND d.amount IS NOT NULL
       AND d.amount::numeric >= 100000
     ORDER BY d.created_at DESC
     LIMIT 15`
  );

  return {
    portfolio: dashboard,
    riskFlags: risksResult.rows.map((row) => ({
      eventId: row.event_id,
      eventTitle: row.event_title,
      severity: row.severity,
      reason: row.reason,
    })),
    newOpportunities: opportunitiesResult.rows.map((row) => ({
      id: row.id,
      title: row.title,
      vertical: row.vertical,
      summary: row.summary,
      confidence: row.confidence ? Number(row.confidence) : null,
      createdAt: row.created_at,
    })),
    pipelineMovements: pipelineMovesResult.rows.map((row) => ({
      dealId: row.id,
      title: row.name,
      eventId: row.event_id,
      eventTitle: row.event_title,
      stage: row.stage,
      amount: row.amount ? Number(row.amount) : null,
      updatedAt: row.created_at,
    })),
  };
}
