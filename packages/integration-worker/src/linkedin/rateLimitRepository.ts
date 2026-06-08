import type pg from 'pg';

export async function logLinkedInRateLimitEvent(
  pool: pg.Pool,
  endpoint: string,
  eventType: 'throttled' | 'retry' | 'success' | 'error',
  message?: string
): Promise<void> {
  await pool.query(
    `INSERT INTO linkedin_rate_limit_events (endpoint, event_type, message)
     VALUES ($1, $2, $3)`,
    [endpoint, eventType, message?.slice(0, 2000) ?? null]
  );
}
