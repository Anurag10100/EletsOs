import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import { markIntegrationSyncFailure } from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';

const ZOHO_FORMS_SCOPE = 'ZohoForms.forms.READ';

export function buildZohoAuthorizeUrl(env: IntegrationWorkerEnv, state: string): string {
  if (!env.ZOHO_CLIENT_ID || !env.ZOHO_REDIRECT_URI) {
    throw new Error('Zoho OAuth is not configured');
  }

  const params = new URLSearchParams({
    client_id: env.ZOHO_CLIENT_ID,
    redirect_uri: env.ZOHO_REDIRECT_URI,
    response_type: 'code',
    scope: ZOHO_FORMS_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${env.ZOHO_ACCOUNTS_BASE}/oauth/v2/auth?${params.toString()}`;
}

interface ZohoTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

export async function exchangeZohoCode(
  env: IntegrationWorkerEnv,
  code: string,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<void> {
  if (!env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET || !env.ZOHO_REDIRECT_URI) {
    throw new Error('Zoho OAuth is not configured');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.ZOHO_CLIENT_ID,
    client_secret: env.ZOHO_CLIENT_SECRET,
    redirect_uri: env.ZOHO_REDIRECT_URI,
    code,
  });

  const response = await fetch(`${env.ZOHO_ACCOUNTS_BASE}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Zoho token exchange failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as ZohoTokenResponse;
  const existing = await tokenRepository.get('zoho', accountRef);

  await tokenRepository.upsert({
    integration: 'zoho',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing?.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
}

export async function refreshZohoAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('zoho', accountRef);
  if (!existing?.refreshToken) {
    throw new Error('Zoho refresh token unavailable');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: env.ZOHO_CLIENT_ID!,
    client_secret: env.ZOHO_CLIENT_SECRET!,
    refresh_token: existing.refreshToken,
  });

  const response = await fetch(`${env.ZOHO_ACCOUNTS_BASE}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    if (response.status === 400 && text.includes('invalid_code')) {
      await tokenRepository.delete('zoho', accountRef);
      await markIntegrationSyncFailure(
        pool,
        'zoho',
        `Zoho access revoked for ${accountRef}. Reconnect Zoho Forms in Integrations settings.`
      );
    }
    throw new Error(`Zoho token refresh failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as ZohoTokenResponse;
  await tokenRepository.upsert({
    integration: 'zoho',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
  return payload.access_token;
}

export async function getZohoAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('zoho', accountRef);
  if (!existing) {
    throw new Error('Zoho is not connected');
  }

  if (existing.expiresAt && existing.expiresAt.getTime() <= Date.now() + 60_000) {
    return refreshZohoAccessToken(env, pool, tokenRepository, accountRef);
  }

  return existing.accessToken;
}
