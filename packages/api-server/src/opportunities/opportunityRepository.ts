import type pg from 'pg';
import type {
  OpportunityDetail,
  OpportunityListFilters,
  OpportunitySignalSummary,
  OpportunityStatus,
  OpportunitySummary,
  PaginatedOpportunities,
} from './types.js';

interface OpportunityRow {
  id: string;
  title: string;
  vertical: string | null;
  summary: string | null;
  confidence: string | null;
  status: OpportunityStatus;
  recommended_action: string | null;
  resurfaced_at: string | null;
  dismiss_reason: string | null;
  dismissed_at: string | null;
  source_event_draft_id: string | null;
  created_at: string;
  updated_at: string;
  signal_count?: string;
}

function parsePagination(pageRaw: unknown, pageSizeRaw: unknown): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number(pageRaw) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(pageSizeRaw) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function sortClause(sortBy: OpportunityListFilters['sortBy']): string {
  return sortBy === 'confidence' ? 'o.confidence DESC NULLS LAST, o.created_at DESC' : 'o.created_at DESC';
}

function mapSummary(row: OpportunityRow): OpportunitySummary {
  return {
    id: row.id,
    title: row.title,
    vertical: row.vertical,
    summary: row.summary,
    confidence: row.confidence === null ? null : Number(row.confidence),
    status: row.status,
    recommendedAction: row.recommended_action,
    resurfacedAt: row.resurfaced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    signalCount: Number(row.signal_count ?? 0),
  };
}

function mapSignal(row: Record<string, unknown>): OpportunitySignalSummary {
  return {
    id: String(row.id),
    source: String(row.source),
    title: String(row.title),
    body: row.body === null || row.body === undefined ? null : String(row.body),
    vertical: row.vertical === null || row.vertical === undefined ? null : String(row.vertical),
    observedAt: String(row.observed_at),
  };
}

export interface CreateOpportunityInput {
  title: string;
  vertical?: string | null;
  summary?: string | null;
  confidence?: number | null;
  recommendedAction?: string | null;
  signalIds?: string[];
}

export async function createOpportunity(
  pool: pg.Pool,
  input: CreateOpportunityInput
): Promise<OpportunityDetail> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<OpportunityRow>(
      `INSERT INTO opportunities (title, vertical, summary, confidence, recommended_action, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       RETURNING *`,
      [
        input.title.trim(),
        input.vertical ?? null,
        input.summary ?? null,
        input.confidence ?? null,
        input.recommendedAction ?? null,
      ]
    );
    const row = result.rows[0]!;

    if (input.signalIds?.length) {
      for (const signalId of input.signalIds) {
        await client.query(
          `INSERT INTO opportunity_signals (opportunity_id, signal_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [row.id, signalId]
        );
      }
    }

    await client.query('COMMIT');
    const detail = await getOpportunityById(pool, row.id);
    return detail!;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listOpportunities(
  pool: pg.Pool,
  filters: OpportunityListFilters
): Promise<PaginatedOpportunities> {
  const { page, pageSize, offset } = parsePagination(filters.page, filters.pageSize);
  const params: unknown[] = [];
  const where: string[] = [];

  const status = filters.status ?? 'active';
  if (status !== 'all') {
    params.push(status);
    where.push(`o.status = $${params.length}`);
  }

  if (filters.vertical) {
    params.push(filters.vertical);
    where.push(`o.vertical = $${params.length}`);
  }

  if (filters.confidenceMin !== undefined) {
    params.push(filters.confidenceMin);
    where.push(`o.confidence >= $${params.length}`);
  }

  if (filters.confidenceMax !== undefined) {
    params.push(filters.confidenceMax);
    where.push(`o.confidence <= $${params.length}`);
  }

  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    where.push(`o.created_at >= $${params.length}::timestamptz`);
  }

  if (filters.dateTo) {
    params.push(filters.dateTo);
    where.push(`o.created_at <= $${params.length}::timestamptz`);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM opportunities o ${whereClause}`,
    params
  );

  const listParams = [...params, pageSize, offset];
  const result = await pool.query<OpportunityRow>(
    `SELECT o.*, COUNT(os.signal_id)::text AS signal_count
     FROM opportunities o
     LEFT JOIN opportunity_signals os ON os.opportunity_id = o.id
     ${whereClause}
     GROUP BY o.id
     ORDER BY ${sortClause(filters.sortBy)}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams
  );

  return {
    opportunities: result.rows.map(mapSummary),
    total: Number.parseInt(countResult.rows[0]?.total ?? '0', 10),
    page,
    pageSize,
  };
}

export async function getOpportunityById(
  pool: pg.Pool,
  id: string
): Promise<OpportunityDetail | null> {
  const result = await pool.query<OpportunityRow>(
    `SELECT o.*, COUNT(os.signal_id)::text AS signal_count
     FROM opportunities o
     LEFT JOIN opportunity_signals os ON os.opportunity_id = o.id
     WHERE o.id = $1
     GROUP BY o.id`,
    [id]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const signalsResult = await pool.query(
    `SELECT s.id, s.source, s.title, s.body, s.vertical, s.observed_at
     FROM signals s
     JOIN opportunity_signals os ON os.signal_id = s.id
     WHERE os.opportunity_id = $1
     ORDER BY s.observed_at DESC`,
    [id]
  );

  const summary = mapSummary(row);
  return {
    ...summary,
    dismissReason: row.dismiss_reason,
    dismissedAt: row.dismissed_at,
    sourceEventDraftId: row.source_event_draft_id,
    signals: signalsResult.rows.map(mapSignal),
  };
}

export async function countOpportunitySignals(pool: pg.Pool, opportunityId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM opportunity_signals WHERE opportunity_id = $1`,
    [opportunityId]
  );
  return Number.parseInt(result.rows[0]?.count ?? '0', 10);
}

export async function dismissOpportunity(
  pool: pg.Pool,
  opportunityId: string,
  reason: string | null,
  signalCount: number
): Promise<OpportunityDetail | null> {
  const result = await pool.query<OpportunityRow>(
    `UPDATE opportunities
     SET status = 'dismissed',
         dismissed_at = now(),
         dismiss_reason = $2,
         dismissed_signal_count = $3,
         resurfaced_at = NULL
     WHERE id = $1 AND status IN ('active', 'in_progress')
     RETURNING *`,
    [opportunityId, reason, signalCount]
  );
  if (!result.rows[0]) {
    return null;
  }
  return getOpportunityById(pool, opportunityId);
}

export async function markOpportunityInProgress(
  pool: pg.Pool,
  opportunityId: string,
  eventDraftId: string
): Promise<OpportunityDetail | null> {
  const result = await pool.query(
    `UPDATE opportunities
     SET status = 'in_progress', source_event_draft_id = $2
     WHERE id = $1 AND status = 'active'
     RETURNING id`,
    [opportunityId, eventDraftId]
  );
  if (!result.rows[0]) {
    return null;
  }
  return getOpportunityById(pool, opportunityId);
}

export async function resurfaceOpportunityIfNewSignals(
  pool: pg.Pool,
  opportunityId: string
): Promise<OpportunityDetail | null> {
  const result = await pool.query<{ dismissed_signal_count: number | null }>(
    `SELECT dismissed_signal_count FROM opportunities WHERE id = $1 AND status = 'dismissed'`,
    [opportunityId]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const currentCount = await countOpportunitySignals(pool, opportunityId);
  const dismissedCount = row.dismissed_signal_count ?? 0;
  if (currentCount <= dismissedCount) {
    return null;
  }

  await pool.query(
    `UPDATE opportunities
     SET status = 'active', resurfaced_at = now(), dismissed_at = NULL, dismiss_reason = NULL
     WHERE id = $1`,
    [opportunityId]
  );
  await pool.query(`DELETE FROM opportunity_user_actions WHERE opportunity_id = $1`, [opportunityId]);
  await pool.query(`DELETE FROM opportunity_user_notifications WHERE opportunity_id = $1`, [opportunityId]);
  return getOpportunityById(pool, opportunityId);
}

export async function markOpportunityActivated(
  client: pg.PoolClient,
  opportunityId: string
): Promise<void> {
  await client.query(
    `UPDATE opportunities
     SET status = 'acted_on'
     WHERE id = $1 AND status IN ('active', 'in_progress')`,
    [opportunityId]
  );
}

export async function recordOpportunityUserAction(
  pool: pg.Pool,
  opportunityId: string,
  userId: string,
  action: 'dismissed' | 'acted_on'
): Promise<void> {
  await pool.query(
    `INSERT INTO opportunity_user_actions (opportunity_id, user_id, action)
     VALUES ($1, $2, $3)
     ON CONFLICT (opportunity_id, user_id) DO UPDATE SET action = EXCLUDED.action, created_at = now()`,
    [opportunityId, userId, action]
  );
}

export async function hasUserActedOnOpportunity(
  pool: pg.Pool,
  opportunityId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM opportunity_user_actions WHERE opportunity_id = $1 AND user_id = $2 LIMIT 1`,
    [opportunityId, userId]
  );
  return result.rows.length > 0;
}

export async function recordOpportunityNotification(
  pool: pg.Pool,
  opportunityId: string,
  userId: string
): Promise<void> {
  await pool.query(
    `INSERT INTO opportunity_user_notifications (opportunity_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [opportunityId, userId]
  );
}

export async function wasOpportunityNotified(
  pool: pg.Pool,
  opportunityId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM opportunity_user_notifications WHERE opportunity_id = $1 AND user_id = $2 LIMIT 1`,
    [opportunityId, userId]
  );
  return result.rows.length > 0;
}

export async function updateOpportunity(
  pool: pg.Pool,
  opportunityId: string,
  input: {
    title?: string;
    vertical?: string | null;
    summary?: string | null;
    confidence?: number | null;
    recommendedAction?: string | null;
    signalIds?: string[];
  }
): Promise<OpportunityDetail | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE opportunities
       SET title = COALESCE($2, title),
           vertical = COALESCE($3, vertical),
           summary = COALESCE($4, summary),
           confidence = COALESCE($5, confidence),
           recommended_action = COALESCE($6, recommended_action)
       WHERE id = $1`,
      [
        opportunityId,
        input.title ?? null,
        input.vertical ?? null,
        input.summary ?? null,
        input.confidence ?? null,
        input.recommendedAction ?? null,
      ]
    );

    if (input.signalIds?.length) {
      for (const signalId of input.signalIds) {
        await client.query(
          `INSERT INTO opportunity_signals (opportunity_id, signal_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [opportunityId, signalId]
        );
      }
    }

    await client.query('COMMIT');
    return getOpportunityById(pool, opportunityId);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
