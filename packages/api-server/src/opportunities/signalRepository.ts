import type pg from 'pg';

export interface UpsertSignalInput {
  source: string;
  externalId: string;
  title: string;
  body?: string | null;
  vertical?: string | null;
  observedAt?: string | null;
}

export interface PersistedSignalRef {
  id: string;
  source: string;
  externalId: string;
  title: string;
  vertical: string | null;
}

export async function upsertSignals(
  pool: pg.Pool,
  signals: UpsertSignalInput[]
): Promise<PersistedSignalRef[]> {
  const results: PersistedSignalRef[] = [];

  for (const signal of signals) {
    const row = await pool.query<{
      id: string;
      source: string;
      external_id: string;
      title: string;
      vertical: string | null;
    }>(
      `INSERT INTO signals (source, external_id, title, body, vertical, observed_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, now()))
       ON CONFLICT (source, external_id) DO UPDATE SET
         title = EXCLUDED.title,
         body = COALESCE(EXCLUDED.body, signals.body),
         vertical = COALESCE(EXCLUDED.vertical, signals.vertical),
         observed_at = EXCLUDED.observed_at
       RETURNING id, source, external_id, title, vertical`,
      [
        signal.source,
        signal.externalId,
        signal.title,
        signal.body ?? null,
        signal.vertical ?? null,
        signal.observedAt ?? null,
      ]
    );

    const persisted = row.rows[0];
    if (persisted) {
      results.push({
        id: persisted.id,
        source: persisted.source,
        externalId: persisted.external_id,
        title: persisted.title,
        vertical: persisted.vertical,
      });
    }
  }

  return results;
}

export async function linkSignalsToOpportunity(
  pool: pg.Pool,
  opportunityId: string,
  signalIds: string[]
): Promise<void> {
  for (const signalId of signalIds) {
    await pool.query(
      `INSERT INTO opportunity_signals (opportunity_id, signal_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [opportunityId, signalId]
    );
  }
}
