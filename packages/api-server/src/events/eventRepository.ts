import type pg from 'pg';

export interface EventRecord {
  id: string;
  title: string;
  vertical: string | null;
  status: 'active' | 'completed' | 'cancelled';
  eventDate: string | null;
  revenueTarget: string | null;
  sourceDraftId: string | null;
  leadUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface EventRow {
  id: string;
  title: string;
  vertical: string | null;
  status: string;
  event_date: string | null;
  revenue_target: string | null;
  source_draft_id: string | null;
  lead_user_id: string | null;
  created_at: string;
  updated_at: string;
}

function mapEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    title: row.title,
    vertical: row.vertical,
    status: row.status as EventRecord['status'],
    eventDate: row.event_date,
    revenueTarget: row.revenue_target,
    sourceDraftId: row.source_draft_id,
    leadUserId: row.lead_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface CreateEventInput {
  title: string;
  vertical?: string | null;
  eventDate?: string | null;
  revenueTarget?: number | null;
  sourceDraftId: string;
  leadUserId?: string | null;
}

export async function createEventRecord(
  client: pg.PoolClient,
  input: CreateEventInput
): Promise<EventRecord> {
  const result = await client.query<EventRow>(
    `INSERT INTO events (title, vertical, event_date, revenue_target, source_draft_id, lead_user_id, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'active')
     RETURNING id, title, vertical, status, event_date, revenue_target, source_draft_id, lead_user_id, created_at, updated_at`,
    [
      input.title.trim(),
      input.vertical ?? null,
      input.eventDate ?? null,
      input.revenueTarget ?? null,
      input.sourceDraftId,
      input.leadUserId ?? null,
    ]
  );
  return mapEvent(result.rows[0]!);
}

export interface EventSummary {
  id: string;
  title: string;
  vertical: string | null;
  eventDate: string | null;
  status: EventRecord['status'];
}

export async function listActiveEvents(pool: pg.Pool): Promise<EventSummary[]> {
  const result = await pool.query<{
    id: string;
    title: string;
    vertical: string | null;
    event_date: string | null;
    status: string;
  }>(
    `SELECT id, title, vertical, event_date, status
     FROM events
     WHERE status = 'active'
     ORDER BY created_at DESC`
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    vertical: row.vertical,
    eventDate: row.event_date,
    status: row.status as EventRecord['status'],
  }));
}

export async function getEventById(pool: pg.Pool, eventId: string): Promise<EventRecord | null> {
  const result = await pool.query<EventRow>(
    `SELECT id, title, vertical, status, event_date, revenue_target, source_draft_id, lead_user_id, created_at, updated_at
     FROM events WHERE id = $1`,
    [eventId]
  );
  const row = result.rows[0];
  return row ? mapEvent(row) : null;
}
