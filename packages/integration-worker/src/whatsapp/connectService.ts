import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { verifyWhatsappPhoneNumber } from './apiClient.js';

export interface WhatsappConnectInput {
  accessToken: string;
  phoneNumberId: string;
  businessAccountId?: string;
  displayLabel?: string;
}

export async function connectWhatsapp(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  input: WhatsappConnectInput
): Promise<{ phoneNumberId: string; displayPhoneNumber: string | null }> {
  const details = await verifyWhatsappPhoneNumber(env, input.accessToken, input.phoneNumberId);

  await tokenRepository.upsert({
    integration: 'whatsapp',
    accountRef: input.phoneNumberId,
    accessToken: input.accessToken,
  });

  await pool.query(
    `INSERT INTO whatsapp_connection_config (phone_number_id, business_account_id, display_label)
     VALUES ($1, $2, $3)
     ON CONFLICT (phone_number_id) DO UPDATE SET
       business_account_id = COALESCE(EXCLUDED.business_account_id, whatsapp_connection_config.business_account_id),
       display_label = COALESCE(EXCLUDED.display_label, whatsapp_connection_config.display_label)`,
    [input.phoneNumberId, input.businessAccountId ?? null, input.displayLabel ?? null]
  );

  return {
    phoneNumberId: details.id,
    displayPhoneNumber: details.display_phone_number ?? null,
  };
}

export async function disconnectWhatsapp(
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  phoneNumberId: string
): Promise<void> {
  await tokenRepository.delete('whatsapp', phoneNumberId);
  await pool.query(`DELETE FROM whatsapp_connection_config WHERE phone_number_id = $1`, [
    phoneNumberId,
  ]);
}
