import type pg from 'pg';

export interface IntegrationSyncState {
  integration: string;
  lastSyncedAt: string | null;
  cursor: string | null;
  healthy: boolean;
  lastError: string | null;
  updatedAt: string;
}

function mapRow(row: {
  integration: string;
  last_synced_at: string | null;
  cursor: string | null;
  healthy: boolean;
  last_error: string | null;
  updated_at: string;
}): IntegrationSyncState {
  return {
    integration: row.integration,
    lastSyncedAt: row.last_synced_at,
    cursor: row.cursor,
    healthy: row.healthy,
    lastError: row.last_error,
    updatedAt: row.updated_at,
  };
}

export async function listIntegrationSyncStates(pool: pg.Pool): Promise<IntegrationSyncState[]> {
  const result = await pool.query<{
    integration: string;
    last_synced_at: string | null;
    cursor: string | null;
    healthy: boolean;
    last_error: string | null;
    updated_at: string;
  }>(
    `SELECT integration, last_synced_at, cursor, healthy, last_error, updated_at
     FROM integration_sync_state
     ORDER BY integration`
  );
  return result.rows.map(mapRow);
}

export async function markIntegrationSyncSuccess(
  pool: pg.Pool,
  integration: string,
  cursor?: string | null
): Promise<void> {
  await pool.query(
    `INSERT INTO integration_sync_state (integration, last_synced_at, cursor, healthy, last_error)
     VALUES ($1, now(), $2, true, NULL)
     ON CONFLICT (integration) DO UPDATE SET
       last_synced_at = now(),
       cursor = COALESCE(EXCLUDED.cursor, integration_sync_state.cursor),
       healthy = true,
       last_error = NULL,
       updated_at = now()`,
    [integration, cursor ?? null]
  );
}

export async function markIntegrationSyncFailure(
  pool: pg.Pool,
  integration: string,
  errorMessage: string
): Promise<void> {
  await pool.query(
    `INSERT INTO integration_sync_state (integration, healthy, last_error)
     VALUES ($1, false, $2)
     ON CONFLICT (integration) DO UPDATE SET
       healthy = false,
       last_error = EXCLUDED.last_error,
       updated_at = now()`,
    [integration, errorMessage.slice(0, 2000)]
  );
}
