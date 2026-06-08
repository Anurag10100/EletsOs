import type pg from 'pg';
import type { ApiServerEnv } from '../config/env.js';

export interface ZohoConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export async function getZohoConnectionStatus(pool: pg.Pool): Promise<ZohoConnectionStatus> {
  const result = await pool.query<{
    account_ref: string;
    expires_at: string | null;
  }>(
    `SELECT account_ref, expires_at
     FROM oauth_tokens
     WHERE integration = 'zoho'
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

export function buildZohoConnectUrl(env: ApiServerEnv, accountRef: string): string {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const params = new URLSearchParams({ state: accountRef });
  return `${base}/oauth/authorize/zoho?${params.toString()}`;
}

export async function disconnectZoho(pool: pg.Pool, accountRef: string): Promise<void> {
  await pool.query(`DELETE FROM oauth_tokens WHERE integration = 'zoho' AND account_ref = $1`, [
    accountRef,
  ]);
}

export async function listAvailableZohoForms(
  env: ApiServerEnv
): Promise<Array<{ formId: string; formName: string }>> {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/zoho/forms`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to list Zoho forms (${response.status}): ${text}`);
  }
  const payload = (await response.json()) as {
    forms?: Array<{ formId: string; formName: string }>;
  };
  return payload.forms ?? [];
}
