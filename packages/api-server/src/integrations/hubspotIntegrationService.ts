import type pg from 'pg';
import type { ApiServerEnv } from '../config/env.js';

export interface HubspotConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export async function getHubspotConnectionStatus(pool: pg.Pool): Promise<HubspotConnectionStatus> {
  const result = await pool.query<{
    account_ref: string;
    expires_at: string | null;
  }>(
    `SELECT account_ref, expires_at
     FROM oauth_tokens
     WHERE integration = 'hubspot'
     ORDER BY updated_at DESC
     LIMIT 1`
  );
  const row = result.rows[0];
  return {
    connected: Boolean(row),
    accountRef: row?.account_ref ?? null,
    expiresAt: row?.expires_at ?? null,
  };
}

export function buildHubspotConnectUrl(env: ApiServerEnv, accountRef: string): string {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const params = new URLSearchParams({ state: accountRef });
  return `${base}/oauth/authorize/hubspot?${params.toString()}`;
}

export async function disconnectHubspot(pool: pg.Pool, accountRef = 'default'): Promise<void> {
  await pool.query(`DELETE FROM oauth_tokens WHERE integration = 'hubspot' AND account_ref = $1`, [
    accountRef,
  ]);
}
