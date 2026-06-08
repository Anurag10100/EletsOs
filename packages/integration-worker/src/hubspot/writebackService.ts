import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { hubspotFetch } from './apiClient.js';
import { mapStageToHubspot } from './stageMapping.js';
import { getHubspotAccessToken } from './oauth.js';

interface DealRow {
  id: string;
  name: string;
  stage: string;
  amount: string | null;
  hubspot_deal_id: string | null;
}

export async function writeBackDealToHubspot(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository,
  dealId: string,
  accountRef = 'default'
): Promise<void> {
  const result = await pool.query<DealRow>(
    `SELECT id, name, stage, amount, hubspot_deal_id
     FROM deals
     WHERE id = $1`,
    [dealId]
  );
  const deal = result.rows[0];
  if (!deal?.hubspot_deal_id) {
    return;
  }

  const accessToken = await getHubspotAccessToken(env, tokenRepository, accountRef);
  const properties: Record<string, string> = {
    dealname: deal.name,
    dealstage: mapStageToHubspot(deal.stage as never),
  };
  if (deal.amount !== null) {
    properties.amount = String(deal.amount);
  }

  const response = await hubspotFetch(
    `/crm/v3/objects/deals/${deal.hubspot_deal_id}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ properties }),
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HubSpot deal write-back failed (${response.status}): ${text}`);
  }

  await pool.query(
    `UPDATE deals
     SET local_dirty = false, last_synced_at = now(), updated_at = now()
     WHERE id = $1`,
    [dealId]
  );
}
