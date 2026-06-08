import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { markIntegrationSyncFailure } from '../integrations/syncStateRepository.js';
import type pg from 'pg';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export function buildGmailAuthorizeUrl(env: IntegrationWorkerEnv, state: string): string {
  if (!env.GMAIL_CLIENT_ID || !env.GMAIL_REDIRECT_URI) {
    throw new Error('Gmail OAuth is not configured');
  }

  const params = new URLSearchParams({
    client_id: env.GMAIL_CLIENT_ID,
    redirect_uri: env.GMAIL_REDIRECT_URI,
    response_type: 'code',
    scope: GMAIL_READONLY_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

export async function exchangeGmailCode(
  env: IntegrationWorkerEnv,
  code: string,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<void> {
  if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET || !env.GMAIL_REDIRECT_URI) {
    throw new Error('Gmail OAuth is not configured');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.GMAIL_CLIENT_ID,
    client_secret: env.GMAIL_CLIENT_SECRET,
    redirect_uri: env.GMAIL_REDIRECT_URI,
    code,
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gmail token exchange failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as GoogleTokenResponse;
  const existing = await tokenRepository.get('gmail', accountRef);

  await tokenRepository.upsert({
    integration: 'gmail',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing?.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
}

export async function refreshGmailAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('gmail', accountRef);
  if (!existing?.refreshToken) {
    throw new Error('Gmail refresh token unavailable');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: env.GMAIL_CLIENT_ID!,
    client_secret: env.GMAIL_CLIENT_SECRET!,
    refresh_token: existing.refreshToken,
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    if (response.status === 400 && text.includes('invalid_grant')) {
      await tokenRepository.delete('gmail', accountRef);
      await markIntegrationSyncFailure(
        pool,
        'gmail',
        `Gmail access revoked for ${accountRef}. Reconnect Gmail in Integrations settings.`
      );
    }
    throw new Error(`Gmail token refresh failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as GoogleTokenResponse;
  await tokenRepository.upsert({
    integration: 'gmail',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
  return payload.access_token;
}

export async function getGmailAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('gmail', accountRef);
  if (!existing) {
    throw new Error('Gmail is not connected');
  }

  if (existing.expiresAt && existing.expiresAt.getTime() <= Date.now() + 60_000) {
    return refreshGmailAccessToken(env, pool, tokenRepository, accountRef);
  }

  return existing.accessToken;
}
