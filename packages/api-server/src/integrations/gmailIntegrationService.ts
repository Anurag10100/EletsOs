import type pg from 'pg';
import type { ApiServerEnv } from '../config/env.js';

export interface GmailConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export async function getGmailConnectionStatus(pool: pg.Pool): Promise<GmailConnectionStatus> {
  const result = await pool.query<{
    account_ref: string;
    expires_at: string | null;
  }>(
    `SELECT account_ref, expires_at
     FROM oauth_tokens
     WHERE integration = 'gmail'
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

export function buildGmailConnectUrl(env: ApiServerEnv, accountRef: string): string {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const params = new URLSearchParams({ state: accountRef });
  return `${base}/oauth/authorize/gmail?${params.toString()}`;
}

export async function disconnectGmail(pool: pg.Pool, accountRef: string): Promise<void> {
  await pool.query(`DELETE FROM oauth_tokens WHERE integration = 'gmail' AND account_ref = $1`, [
    accountRef,
  ]);
}
