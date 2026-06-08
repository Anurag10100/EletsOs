import type { IntegrationWorkerEnv } from '../config/env.js';

export interface ZohoFormSummary {
  form_id: string;
  display_name?: string;
  form_name?: string;
  link_name?: string;
}

export interface ZohoSubmission {
  submission_id: string;
  added_time?: string;
  form_id?: string;
  data?: Record<string, unknown>;
}

interface ZohoFormsListResponse {
  forms?: ZohoFormSummary[];
}

interface ZohoSubmissionsResponse {
  submissions?: ZohoSubmission[];
  has_next_page?: boolean;
}

function authHeaders(accessToken: string): Record<string, string> {
  return {
    Authorization: `Zoho-oauthtoken ${accessToken}`,
    Accept: 'application/json',
  };
}

export async function listZohoForms(
  env: IntegrationWorkerEnv,
  accessToken: string
): Promise<ZohoFormSummary[]> {
  const response = await fetch(`${env.ZOHO_FORMS_API_BASE}/forms`, {
    headers: authHeaders(accessToken),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Zoho list forms failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as ZohoFormsListResponse;
  return payload.forms ?? [];
}

export async function listZohoFormSubmissions(
  env: IntegrationWorkerEnv,
  accessToken: string,
  formId: string,
  start = 0,
  limit = 200
): Promise<ZohoSubmission[]> {
  const params = new URLSearchParams({
    start: String(start),
    limit: String(limit),
  });
  const response = await fetch(
    `${env.ZOHO_FORMS_API_BASE}/forms/${encodeURIComponent(formId)}/submissions?${params}`,
    { headers: authHeaders(accessToken) }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Zoho list submissions failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as ZohoSubmissionsResponse;
  return payload.submissions ?? [];
}
