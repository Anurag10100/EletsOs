import type { IntegrationWorkerEnv } from '../config/env.js';
import type { WhatsappPhoneNumberDetails } from './types.js';

function graphUrl(env: IntegrationWorkerEnv, path: string): string {
  const base = env.WHATSAPP_GRAPH_API_BASE.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function verifyWhatsappPhoneNumber(
  env: IntegrationWorkerEnv,
  accessToken: string,
  phoneNumberId: string
): Promise<WhatsappPhoneNumberDetails> {
  const response = await fetch(
    graphUrl(
      env,
      `/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name`
    ),
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`WhatsApp phone number verification failed (${response.status}): ${text}`);
  }

  return (await response.json()) as WhatsappPhoneNumberDetails;
}
