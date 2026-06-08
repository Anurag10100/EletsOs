import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import type pg from 'pg';
import { markIntegrationSyncFailure } from '../integrations/syncStateRepository.js';

const LINKEDIN_AUTH_URL = 'https://www.linkedin.com/oauth/v2/authorization';
const LINKEDIN_TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
const READ_ONLY_SCOPES = ['openid', 'profile', 'email', 'r_organization_social'].join(' ');

export function buildLinkedInAuthorizeUrl(env: IntegrationWorkerEnv, state: string): string {
  if (!env.LINKEDIN_CLIENT_ID || !env.LINKEDIN_REDIRECT_URI) {
    throw new Error('LinkedIn OAuth is not configured');
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: env.LINKEDIN_CLIENT_ID,
    redirect_uri: env.LINKEDIN_REDIRECT_URI,
    scope: READ_ONLY_SCOPES,
    state,
  });
  return `${LINKEDIN_AUTH_URL}?${params.toString()}`;
}

interface LinkedInTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

export async function exchangeLinkedInCode(
  env: IntegrationWorkerEnv,
  code: string,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<void> {
  if (!env.LINKEDIN_CLIENT_ID || !env.LINKEDIN_CLIENT_SECRET || !env.LINKEDIN_REDIRECT_URI) {
    throw new Error('LinkedIn OAuth is not configured');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: env.LINKEDIN_CLIENT_ID,
    client_secret: env.LINKEDIN_CLIENT_SECRET,
    redirect_uri: env.LINKEDIN_REDIRECT_URI,
  });

  const response = await fetch(LINKEDIN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LinkedIn token exchange failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as LinkedInTokenResponse;
  const existing = await tokenRepository.get('linkedin', accountRef);

  await tokenRepository.upsert({
    integration: 'linkedin',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing?.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
}

export async function refreshLinkedInAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('linkedin', accountRef);
  if (!existing?.refreshToken) {
    throw new Error('LinkedIn refresh token unavailable');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: existing.refreshToken,
    client_id: env.LINKEDIN_CLIENT_ID!,
    client_secret: env.LINKEDIN_CLIENT_SECRET!,
  });

  const response = await fetch(LINKEDIN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    if (response.status === 400) {
      await tokenRepository.delete('linkedin', accountRef);
      await markIntegrationSyncFailure(
        pool,
        'linkedin',
        `LinkedIn access revoked for ${accountRef}. Reconnect LinkedIn in Integrations settings.`
      );
    }
    throw new Error(`LinkedIn token refresh failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as LinkedInTokenResponse;
  await tokenRepository.upsert({
    integration: 'linkedin',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
  return payload.access_token;
}

export async function getLinkedInAccessToken(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('linkedin', accountRef);
  if (!existing) {
    throw new Error('LinkedIn is not connected');
  }

  if (existing.expiresAt && existing.expiresAt.getTime() <= Date.now() + 60_000) {
    return refreshLinkedInAccessToken(env, pool, tokenRepository, accountRef);
  }

  return existing.accessToken;
}
