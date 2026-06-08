import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues } from '../infra/queues.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { listHubspotObjects } from './apiClient.js';
import { mapHubspotContact, mapHubspotDeal } from './mappers.js';
import { getHubspotAccessToken } from './oauth.js';
import type { HubspotContact, HubspotDeal } from './types.js';

export interface HubspotSyncDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
  accountRef?: string;
}

async function listTrackedHubspotDealIds(pool: pg.Pool): Promise<Set<string>> {
  const result = await pool.query<{ hubspot_deal_id: string }>(
    `SELECT hubspot_deal_id FROM deals WHERE hubspot_deal_id IS NOT NULL`
  );
  return new Set(result.rows.map((row) => row.hubspot_deal_id));
}

export async function runHubspotScheduledSync(deps: HubspotSyncDeps): Promise<void> {
  const accountRef = deps.accountRef ?? 'default';
  const batchId = randomUUID();

  try {
    const accessToken = await getHubspotAccessToken(deps.env, deps.tokenRepository, accountRef);
    const trackedDealIds = await listTrackedHubspotDealIds(deps.pool);

    const contacts = await listHubspotObjects<HubspotContact>(
      '/crm/v3/objects/contacts',
      accessToken,
      ['firstname', 'lastname', 'email', 'jobtitle', 'company', 'hs_lastmodifieddate']
    );

    for (const contact of contacts) {
      await deps.queues.dataDelivery.add('NormalizedContactRecord', mapHubspotContact(contact, batchId), {
        removeOnComplete: 200,
      });
    }

    const deals = await listHubspotObjects<HubspotDeal>(
      '/crm/v3/objects/deals',
      accessToken,
      ['dealname', 'dealstage', 'amount', 'hs_lastmodifieddate']
    );

    for (const deal of deals) {
      if (!trackedDealIds.has(deal.id)) {
        continue;
      }
      await deps.queues.dataDelivery.add('NormalizedDealRecord', mapHubspotDeal(deal, batchId), {
        removeOnComplete: 200,
      });
    }

    await deps.queues.dataDelivery.add(
      'IntegrationIngestionBatchComplete',
      {
        type: 'IntegrationIngestionBatchComplete',
        integration: 'hubspot',
        batchId,
        recordCount: contacts.length + deals.length,
      },
      { removeOnComplete: 200 }
    );

    await markIntegrationSyncSuccess(deps.pool, 'hubspot', batchId);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'HubSpot sync failed';
    await markIntegrationSyncFailure(deps.pool, 'hubspot', message);
    throw error;
  }
}
