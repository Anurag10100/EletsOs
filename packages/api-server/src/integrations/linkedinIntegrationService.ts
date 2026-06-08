import type pg from 'pg';
import type { ApiServerEnv } from '../config/env.js';
import {
  countRecentLinkedInThrottleEvents,
  listRecentLinkedInRateLimitEvents,
} from './linkedinRateLimitRepository.js';

export interface LinkedInConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export async function getLinkedInConnectionStatus(pool: pg.Pool): Promise<LinkedInConnectionStatus> {
  const result = await pool.query<{
    account_ref: string;
    expires_at: string | null;
  }>(
    `SELECT account_ref, expires_at
     FROM oauth_tokens
     WHERE integration = 'linkedin'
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

export function buildLinkedInConnectUrl(env: ApiServerEnv, accountRef: string): string {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const params = new URLSearchParams({ state: accountRef });
  return `${base}/oauth/authorize/linkedin?${params.toString()}`;
}

export async function disconnectLinkedIn(pool: pg.Pool, accountRef: string): Promise<void> {
  await pool.query(`DELETE FROM oauth_tokens WHERE integration = 'linkedin' AND account_ref = $1`, [
    accountRef,
  ]);
}

export async function getLinkedInRateLimitHealth(pool: pg.Pool): Promise<{
  healthy: boolean;
  recentThrottleCount: number;
  events: Awaited<ReturnType<typeof listRecentLinkedInRateLimitEvents>>;
}> {
  const [recentThrottleCount, events] = await Promise.all([
    countRecentLinkedInThrottleEvents(pool),
    listRecentLinkedInRateLimitEvents(pool),
  ]);

  return {
    healthy: recentThrottleCount < 5,
    recentThrottleCount,
    events,
  };
}
