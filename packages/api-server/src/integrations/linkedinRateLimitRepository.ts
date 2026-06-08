import type pg from 'pg';

export interface LinkedInRateLimitEvent {
  id: string;
  endpoint: string;
  eventType: string;
  message: string | null;
  createdAt: string;
}

export async function listRecentLinkedInRateLimitEvents(
  pool: pg.Pool,
  limit = 20
): Promise<LinkedInRateLimitEvent[]> {
  const result = await pool.query<{
    id: string;
    endpoint: string;
    event_type: string;
    message: string | null;
    created_at: string;
  }>(
    `SELECT id, endpoint, event_type, message, created_at
     FROM linkedin_rate_limit_events
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );

  return result.rows.map((row) => ({
    id: row.id,
    endpoint: row.endpoint,
    eventType: row.event_type,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export async function countRecentLinkedInThrottleEvents(
  pool: pg.Pool,
  sinceMinutes = 60
): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM linkedin_rate_limit_events
     WHERE event_type = 'throttled'
       AND created_at >= now() - ($1::text || ' minutes')::interval`,
    [String(sinceMinutes)]
  );
  return Number(result.rows[0]?.count ?? 0);
}
