import { describe, expect, it } from 'vitest';
import { mapHubspotDeal, mapHubspotContact } from './mappers.js';
import { mapHubspotStage } from './stageMapping.js';

describe('hubspot mappers', () => {
  it('maps HubSpot stages to EletsOS deal stages', () => {
    expect(mapHubspotStage('closedwon')).toBe('won');
    expect(mapHubspotStage('qualifiedtobuy')).toBe('qualified');
  });

  it('maps contacts and deals to normalized records', () => {
    const contact = mapHubspotContact({
      id: '1',
      properties: {
        firstname: 'Ana',
        lastname: 'Rao',
        email: 'ana@example.com',
        company: 'Acme',
      },
    });
    expect(contact.name).toBe('Ana Rao');

    const deal = mapHubspotDeal({
      id: '99',
      properties: {
        dealname: 'Sponsorship',
        dealstage: 'closedwon',
        amount: '100000',
        hs_lastmodifieddate: '2026-06-08T00:00:00Z',
      },
    });
    expect(deal.stage).toBe('won');
    expect(deal.amount).toBe(100000);
  });
});
