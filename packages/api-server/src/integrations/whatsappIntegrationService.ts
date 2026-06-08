import type pg from 'pg';
import type { ApiServerEnv } from '../config/env.js';
import { WHATSAPP_API_LIMITATIONS } from './whatsappLimitations.js';

export interface WhatsappConnectionStatus {
  connected: boolean;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  businessAccountId: string | null;
}

export interface WhatsappWebhookInfo {
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  limitations: readonly string[];
}

export async function getWhatsappConnectionStatus(
  pool: pg.Pool
): Promise<WhatsappConnectionStatus> {
  const result = await pool.query<{
    phone_number_id: string;
    business_account_id: string | null;
    display_label: string | null;
  }>(
    `SELECT c.phone_number_id, c.business_account_id, c.display_label
     FROM whatsapp_connection_config c
     INNER JOIN oauth_tokens t
       ON t.integration = 'whatsapp' AND t.account_ref = c.phone_number_id
     ORDER BY c.updated_at DESC
     LIMIT 1`
  );
  const row = result.rows[0];
  return {
    connected: Boolean(row),
    phoneNumberId: row?.phone_number_id ?? null,
    displayPhoneNumber: row?.display_label ?? null,
    businessAccountId: row?.business_account_id ?? null,
  };
}

export async function getWhatsappWebhookInfo(env: ApiServerEnv): Promise<WhatsappWebhookInfo> {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  try {
    const response = await fetch(`${base}/whatsapp/webhook-info`);
    if (!response.ok) {
      throw new Error(`Worker returned ${response.status}`);
    }
    const payload = (await response.json()) as WhatsappWebhookInfo;
    return payload;
  } catch {
    return {
      webhookUrl: `${base}/webhooks/whatsapp`,
      verifyTokenConfigured: false,
      limitations: WHATSAPP_API_LIMITATIONS,
    };
  }
}

export async function connectWhatsapp(
  env: ApiServerEnv,
  input: {
    accessToken: string;
    phoneNumberId: string;
    businessAccountId?: string;
    displayLabel?: string;
  }
): Promise<{ phoneNumberId: string; displayPhoneNumber: string | null }> {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/whatsapp/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`WhatsApp connect failed (${response.status}): ${text}`);
  }

  return (await response.json()) as { phoneNumberId: string; displayPhoneNumber: string | null };
}

export async function disconnectWhatsapp(
  env: ApiServerEnv,
  phoneNumberId: string
): Promise<void> {
  const base = env.INTEGRATION_WORKER_PUBLIC_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/whatsapp/disconnect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumberId }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`WhatsApp disconnect failed (${response.status}): ${text}`);
  }
}
