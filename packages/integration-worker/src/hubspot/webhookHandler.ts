import { randomUUID } from 'node:crypto';
import type { IntegrationQueues } from '../infra/queues.js';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type pg from 'pg';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { hubspotFetch } from './apiClient.js';
import { mapHubspotContact, mapHubspotDeal } from './mappers.js';
import { getHubspotAccessToken } from './oauth.js';
import type { HubspotContact, HubspotDeal, HubspotWebhookEvent } from './types.js';

const CONTACT_EVENTS = new Set(['contact.creation', 'contact.propertyChange']);
const DEAL_EVENTS = new Set(['deal.creation', 'deal.propertyChange']);

export async function processHubspotWebhookBatch(
  deps: {
    env: IntegrationWorkerEnv;
    pool: pg.Pool;
    queues: IntegrationQueues;
    tokenRepository: OAuthTokenRepository;
  },
  events: HubspotWebhookEvent[]
): Promise<void> {
  const accessToken = await getHubspotAccessToken(deps.env, deps.tokenRepository);
  const batchId = randomUUID();

  for (const event of events) {
    const subscriptionType = event.subscriptionType ?? '';
    const objectId = event.objectId ? String(event.objectId) : null;
    if (!objectId) {
      continue;
    }

    if (CONTACT_EVENTS.has(subscriptionType)) {
      const response = await hubspotFetch(
        `/crm/v3/objects/contacts/${objectId}?properties=firstname,lastname,email,jobtitle,company,hs_lastmodifieddate`,
        accessToken
      );
      if (!response.ok) {
        continue;
      }
      const contact = (await response.json()) as HubspotContact;
      await deps.queues.dataDelivery.add(
        'NormalizedContactRecord',
        mapHubspotContact(contact, batchId),
        { removeOnComplete: 200 }
      );
      continue;
    }

    if (DEAL_EVENTS.has(subscriptionType)) {
      const tracked = await deps.pool.query<{ hubspot_deal_id: string }>(
        `SELECT hubspot_deal_id FROM deals WHERE hubspot_deal_id = $1 LIMIT 1`,
        [objectId]
      );
      if ((tracked.rowCount ?? 0) === 0) {
        continue;
      }

      const response = await hubspotFetch(
        `/crm/v3/objects/deals/${objectId}?properties=dealname,dealstage,amount,hs_lastmodifieddate`,
        accessToken
      );
      if (!response.ok) {
        continue;
      }
      const deal = (await response.json()) as HubspotDeal;
      await deps.queues.dataDelivery.add(
        'NormalizedDealRecord',
        mapHubspotDeal(deal, batchId),
        { removeOnComplete: 200 }
      );
    }
  }

  if (events.length > 0) {
    await deps.queues.dataDelivery.add(
      'IntegrationIngestionBatchComplete',
      {
        type: 'IntegrationIngestionBatchComplete',
        integration: 'hubspot',
        batchId,
        recordCount: events.length,
      },
      { removeOnComplete: 200 }
    );
  }
}
