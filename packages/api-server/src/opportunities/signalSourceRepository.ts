import type pg from 'pg';
import type { SignalSourceRecord } from './types.js';

interface SignalSourceRow {
  id: string;
  slug: string;
  display_name: string;
  enabled: boolean;
  healthy: boolean;
  last_error: string | null;
  last_fetched_at: string | null;
  updated_at: string;
}

function mapRow(row: SignalSourceRow): SignalSourceRecord {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    enabled: row.enabled,
    healthy: row.healthy,
    lastError: row.last_error,
    lastFetchedAt: row.last_fetched_at,
    updatedAt: row.updated_at,
  };
}

export async function listSignalSources(pool: pg.Pool): Promise<SignalSourceRecord[]> {
  const result = await pool.query<SignalSourceRow>(
    `SELECT id, slug, display_name, enabled, healthy, last_error, last_fetched_at, updated_at
     FROM signal_sources
     ORDER BY display_name`
  );
  return result.rows.map(mapRow);
}

export async function getSignalSourceById(
  pool: pg.Pool,
  id: string
): Promise<SignalSourceRecord | null> {
  const result = await pool.query<SignalSourceRow>(
    `SELECT id, slug, display_name, enabled, healthy, last_error, last_fetched_at, updated_at
     FROM signal_sources WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function getSignalSourceBySlug(
  pool: pg.Pool,
  slug: string
): Promise<SignalSourceRecord | null> {
  const result = await pool.query<SignalSourceRow>(
    `SELECT id, slug, display_name, enabled, healthy, last_error, last_fetched_at, updated_at
     FROM signal_sources WHERE slug = $1`,
    [slug]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function updateSignalSourceHealth(
  pool: pg.Pool,
  slug: string,
  input: { healthy: boolean; lastError?: string | null }
): Promise<void> {
  await pool.query(
    `UPDATE signal_sources
     SET healthy = $2,
         last_error = $3,
         last_fetched_at = CASE WHEN $2 THEN now() ELSE last_fetched_at END,
         updated_at = now()
     WHERE slug = $1`,
    [slug, input.healthy, input.lastError ?? null]
  );
}

export async function updateSignalSource(
  pool: pg.Pool,
  id: string,
  input: { enabled?: boolean }
): Promise<SignalSourceRecord | null> {
  if (input.enabled === undefined) {
    return getSignalSourceById(pool, id);
  }

  const result = await pool.query<SignalSourceRow>(
    `UPDATE signal_sources
     SET enabled = $2
     WHERE id = $1
     RETURNING id, slug, display_name, enabled, healthy, last_error, last_fetched_at, updated_at`,
    [id, input.enabled]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
