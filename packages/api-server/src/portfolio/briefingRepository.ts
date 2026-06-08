import type pg from 'pg';

export interface BriefingActionItem {
  label: string;
  link: string;
  entityType: 'event' | 'opportunity' | 'deal' | 'recommendation';
  entityId: string;
}

export interface BriefingRecord {
  id: string;
  type: 'scheduled' | 'on_demand';
  content: string;
  actionItems: BriefingActionItem[];
  jobId: string | null;
  requestedBy: string | null;
  generatedAt: string;
}

interface BriefingRow {
  id: string;
  type: string;
  content: string;
  action_items: BriefingActionItem[];
  job_id: string | null;
  requested_by: string | null;
  generated_at: string;
}

function mapRow(row: BriefingRow): BriefingRecord {
  return {
    id: row.id,
    type: row.type as BriefingRecord['type'],
    content: row.content,
    actionItems: Array.isArray(row.action_items) ? row.action_items : [],
    jobId: row.job_id,
    requestedBy: row.requested_by,
    generatedAt: row.generated_at,
  };
}

export async function createBriefing(
  pool: pg.Pool,
  input: {
    type: 'scheduled' | 'on_demand';
    content: string;
    actionItems: BriefingActionItem[];
    jobId?: string | null;
    requestedBy?: string | null;
  }
): Promise<BriefingRecord> {
  const result = await pool.query<BriefingRow>(
    `INSERT INTO briefings (type, content, action_items, job_id, requested_by)
     VALUES ($1, $2, $3::jsonb, $4, $5)
     RETURNING id, type, content, action_items, job_id, requested_by, generated_at`,
    [
      input.type,
      input.content,
      JSON.stringify(input.actionItems),
      input.jobId ?? null,
      input.requestedBy ?? null,
    ]
  );
  return mapRow(result.rows[0]!);
}

export async function listBriefings(pool: pg.Pool, limit = 50): Promise<BriefingRecord[]> {
  const result = await pool.query<BriefingRow>(
    `SELECT id, type, content, action_items, job_id, requested_by, generated_at
     FROM briefings
     ORDER BY generated_at DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows.map(mapRow);
}

export async function getBriefingById(pool: pg.Pool, id: string): Promise<BriefingRecord | null> {
  const result = await pool.query<BriefingRow>(
    `SELECT id, type, content, action_items, job_id, requested_by, generated_at
     FROM briefings
     WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
