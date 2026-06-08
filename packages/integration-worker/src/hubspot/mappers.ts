import type { HubspotContact, HubspotDeal } from './types.js';
import { mapHubspotStage } from './stageMapping.js';

export interface NormalizedContactMessage {
  type: 'NormalizedContactRecord';
  integration: 'hubspot';
  batchId?: string;
  externalId: string;
  name: string;
  email?: string;
  title?: string;
  organizationName?: string;
}

export interface NormalizedDealMessage {
  type: 'NormalizedDealRecord';
  integration: 'hubspot';
  batchId?: string;
  externalId: string;
  idempotencyKey: string;
  name: string;
  stage: string;
  amount?: number | null;
  hubspotUpdatedAt: string;
  lastActivityAt?: string;
}

export function mapHubspotContact(
  contact: HubspotContact,
  batchId?: string
): NormalizedContactMessage {
  const first = contact.properties.firstname?.trim() ?? '';
  const last = contact.properties.lastname?.trim() ?? '';
  const name = `${first} ${last}`.trim() || contact.properties.email || `Contact ${contact.id}`;

  return {
    type: 'NormalizedContactRecord',
    integration: 'hubspot',
    batchId,
    externalId: contact.id,
    name,
    email: contact.properties.email ?? undefined,
    title: contact.properties.jobtitle ?? undefined,
    organizationName: contact.properties.company ?? undefined,
  };
}

export function mapHubspotDeal(deal: HubspotDeal, batchId?: string): NormalizedDealMessage {
  const amountRaw = deal.properties.amount;
  const amount = amountRaw ? Number(amountRaw) : null;
  const updatedAt =
    deal.properties.hs_lastmodifieddate ?? new Date().toISOString();

  return {
    type: 'NormalizedDealRecord',
    integration: 'hubspot',
    batchId,
    externalId: deal.id,
    idempotencyKey: `hubspot:${deal.id}`,
    name: deal.properties.dealname?.trim() || `Deal ${deal.id}`,
    stage: mapHubspotStage(deal.properties.dealstage),
    amount: Number.isFinite(amount) ? amount : null,
    hubspotUpdatedAt: updatedAt,
    lastActivityAt: updatedAt,
  };
}
