import { randomUUID } from 'node:crypto';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { LinkedInOrganizationPost, LinkedInUserInfo } from './types.js';

function apiUrl(env: IntegrationWorkerEnv, path: string): string {
  const base = env.LINKEDIN_API_BASE.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function fetchLinkedInUserInfo(
  env: IntegrationWorkerEnv,
  accessToken: string
): Promise<LinkedInUserInfo> {
  const response = await fetch(apiUrl(env, '/v2/userinfo'), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LinkedIn userinfo failed (${response.status}): ${text}`);
  }

  return (await response.json()) as LinkedInUserInfo;
}

export async function fetchLinkedInProfileById(
  env: IntegrationWorkerEnv,
  accessToken: string,
  linkedinId: string
): Promise<LinkedInUserInfo> {
  const response = await fetch(
    apiUrl(
      env,
      `/v2/people/(id:${encodeURIComponent(linkedinId)})?projection=(id,localizedFirstName,localizedLastName)`
    ),
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LinkedIn profile fetch failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as {
    id?: string;
    localizedFirstName?: string;
    localizedLastName?: string;
  };

  return {
    sub: payload.id ?? linkedinId,
    name: [payload.localizedFirstName, payload.localizedLastName].filter(Boolean).join(' ').trim(),
  };
}

export async function fetchOrganizationPosts(
  env: IntegrationWorkerEnv,
  accessToken: string,
  organizationId: string
): Promise<LinkedInOrganizationPost[]> {
  const response = await fetch(
    apiUrl(env, `/v2/ugcPosts?q=authors&authors=List(urn:li:organization:${organizationId})&count=10`),
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LinkedIn organization posts failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as {
    elements?: Array<{
      id?: string;
      author?: string;
      specificContent?: {
        'com.linkedin.ugc.ShareContent'?: {
          shareCommentary?: { text?: string };
        };
      };
      created?: { time?: number };
      lifecycleState?: string;
    }>;
  };

  return (payload.elements ?? []).map((element) => ({
    id: element.id ?? randomUUID(),
    author: element.author ?? `urn:li:organization:${organizationId}`,
    commentary:
      element.specificContent?.['com.linkedin.ugc.ShareContent']?.shareCommentary?.text ?? undefined,
    createdAt: element.created?.time
      ? new Date(element.created.time).toISOString()
      : new Date().toISOString(),
    lifecycleState: element.lifecycleState,
  }));
}
