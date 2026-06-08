import type pg from 'pg';

export type RecommendationStatus = 'active' | 'dismissed' | 'acted_on';

export interface RecommendationRecord {
  id: string;
  title: string;
  rationale: string | null;
  supportingData: Record<string, unknown>;
  patternKey: string | null;
  status: RecommendationStatus;
  resultEventDraftId: string | null;
  dismissedAt: string | null;
  dismissedBy: string | null;
  actedOnAt: string | null;
  actedOnBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RecommendationRow {
  id: string;
  title: string;
  rationale: string | null;
  supporting_data: Record<string, unknown>;
  pattern_key: string | null;
  status: string;
  result_event_draft_id: string | null;
  dismissed_at: string | null;
  dismissed_by: string | null;
  acted_on_at: string | null;
  acted_on_by: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: RecommendationRow): RecommendationRecord {
  return {
    id: row.id,
    title: row.title,
    rationale: row.rationale,
    supportingData: row.supporting_data ?? {},
    patternKey: row.pattern_key,
    status: row.status as RecommendationStatus,
    resultEventDraftId: row.result_event_draft_id,
    dismissedAt: row.dismissed_at,
    dismissedBy: row.dismissed_by,
    actedOnAt: row.acted_on_at,
    actedOnBy: row.acted_on_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findActiveRecommendationByPattern(
  pool: pg.Pool,
  patternKey: string
): Promise<RecommendationRecord | null> {
  const result = await pool.query<RecommendationRow>(
    `SELECT id, title, rationale, supporting_data, pattern_key, status,
            result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
            created_at, updated_at
     FROM recommendations
     WHERE pattern_key = $1 AND status = 'active'
     LIMIT 1`,
    [patternKey]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function createRecommendation(
  pool: pg.Pool,
  input: {
    title: string;
    rationale?: string | null;
    supportingData: Record<string, unknown>;
    patternKey?: string | null;
  }
): Promise<RecommendationRecord> {
  const result = await pool.query<RecommendationRow>(
    `INSERT INTO recommendations (title, rationale, supporting_data, pattern_key)
     VALUES ($1, $2, $3::jsonb, $4)
     RETURNING id, title, rationale, supporting_data, pattern_key, status,
               result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
               created_at, updated_at`,
    [
      input.title.trim(),
      input.rationale ?? null,
      JSON.stringify(input.supportingData),
      input.patternKey ?? null,
    ]
  );
  return mapRow(result.rows[0]!);
}

export async function listActiveRecommendations(pool: pg.Pool): Promise<RecommendationRecord[]> {
  const result = await pool.query<RecommendationRow>(
    `SELECT id, title, rationale, supporting_data, pattern_key, status,
            result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
            created_at, updated_at
     FROM recommendations
     WHERE status = 'active'
     ORDER BY created_at DESC`
  );
  return result.rows.map(mapRow);
}

export async function getRecommendationById(
  pool: pg.Pool,
  id: string
): Promise<RecommendationRecord | null> {
  const result = await pool.query<RecommendationRow>(
    `SELECT id, title, rationale, supporting_data, pattern_key, status,
            result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
            created_at, updated_at
     FROM recommendations
     WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function dismissRecommendation(
  pool: pg.Pool,
  id: string,
  userId: string
): Promise<RecommendationRecord | null> {
  const result = await pool.query<RecommendationRow>(
    `UPDATE recommendations
     SET status = 'dismissed',
         dismissed_at = now(),
         dismissed_by = $2
     WHERE id = $1 AND status = 'active'
     RETURNING id, title, rationale, supporting_data, pattern_key, status,
               result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
               created_at, updated_at`,
    [id, userId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function markRecommendationActedOn(
  pool: pg.Pool,
  id: string,
  userId: string,
  eventDraftId: string
): Promise<RecommendationRecord | null> {
  const result = await pool.query<RecommendationRow>(
    `UPDATE recommendations
     SET status = 'acted_on',
         result_event_draft_id = $2,
         acted_on_at = now(),
         acted_on_by = $3
     WHERE id = $1 AND status = 'active'
     RETURNING id, title, rationale, supporting_data, pattern_key, status,
               result_event_draft_id, dismissed_at, dismissed_by, acted_on_at, acted_on_by,
               created_at, updated_at`,
    [id, eventDraftId, userId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
