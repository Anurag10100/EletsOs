import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';

const HUBSPOT_AUTH_URL = 'https://app.hubspot.com/oauth/authorize';
const HUBSPOT_TOKEN_URL = 'https://api.hubapi.com/oauth/v1/token';

const DEFAULT_SCOPES = [
  'crm.objects.contacts.read',
  'crm.objects.deals.read',
  'crm.objects.deals.write',
].join(' ');

export function buildHubspotAuthorizeUrl(env: IntegrationWorkerEnv, state: string): string {
  if (!env.HUBSPOT_CLIENT_ID || !env.HUBSPOT_REDIRECT_URI) {
    throw new Error('HubSpot OAuth is not configured');
  }

  const params = new URLSearchParams({
    client_id: env.HUBSPOT_CLIENT_ID,
    redirect_uri: env.HUBSPOT_REDIRECT_URI,
    scope: DEFAULT_SCOPES,
    state,
  });
  return `${HUBSPOT_AUTH_URL}?${params.toString()}`;
}

interface HubspotTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

export async function exchangeHubspotCode(
  env: IntegrationWorkerEnv,
  code: string,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<void> {
  if (!env.HUBSPOT_CLIENT_ID || !env.HUBSPOT_CLIENT_SECRET || !env.HUBSPOT_REDIRECT_URI) {
    throw new Error('HubSpot OAuth is not configured');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.HUBSPOT_CLIENT_ID,
    client_secret: env.HUBSPOT_CLIENT_SECRET,
    redirect_uri: env.HUBSPOT_REDIRECT_URI,
    code,
  });

  const response = await fetch(HUBSPOT_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HubSpot token exchange failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as HubspotTokenResponse;
  await tokenRepository.upsert({
    integration: 'hubspot',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
}

export async function refreshHubspotAccessToken(
  env: IntegrationWorkerEnv,
  tokenRepository: OAuthTokenRepository,
  accountRef: string
): Promise<string> {
  const existing = await tokenRepository.get('hubspot', accountRef);
  if (!existing?.refreshToken) {
    throw new Error('HubSpot refresh token unavailable');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: env.HUBSPOT_CLIENT_ID!,
    client_secret: env.HUBSPOT_CLIENT_SECRET!,
    refresh_token: existing.refreshToken,
  });

  const response = await fetch(HUBSPOT_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HubSpot token refresh failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as HubspotTokenResponse;
  await tokenRepository.upsert({
    integration: 'hubspot',
    accountRef,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? existing.refreshToken,
    expiresAt: payload.expires_in
      ? new Date(Date.now() + payload.expires_in * 1000)
      : undefined,
  });
  return payload.access_token;
}

export async function getHubspotAccessToken(
  env: IntegrationWorkerEnv,
  tokenRepository: OAuthTokenRepository,
  accountRef = 'default'
): Promise<string> {
  const existing = await tokenRepository.get('hubspot', accountRef);
  if (!existing) {
    throw new Error('HubSpot is not connected');
  }

  if (existing.expiresAt && existing.expiresAt.getTime() <= Date.now() + 60_000) {
    return refreshHubspotAccessToken(env, tokenRepository, accountRef);
  }

  return existing.accessToken;
}
