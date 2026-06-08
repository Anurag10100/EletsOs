import { describe, expect, it, vi } from 'vitest';
import { ingestNormalizedDealRecord } from './dealIngestionService.js';

describe('dealIngestionService', () => {
  it('creates a deal from a normalized HubSpot record', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM users WHERE role')) {
          return { rows: [{ id: 'owner-1' }] };
        }
        if (sql.includes('WHERE d.idempotency_key')) {
          return { rows: [] };
        }
        if (sql.includes('WHERE d.hubspot_deal_id')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO deals')) {
          return { rows: [{ id: 'deal-1' }] };
        }
        if (sql.includes('UPDATE deals SET') && sql.includes('last_synced_at')) {
          return { rows: [] };
        }
        if (sql.includes('FROM deals d') && sql.includes('WHERE d.id = $1')) {
          return {
            rows: [
              {
                id: 'deal-1',
                name: 'Anchor Sponsor',
                event_id: 'event-1',
                event_title: 'BFSI Forum',
                organization_id: 'org-1',
                hubspot_deal_id: 'hs-1',
                idempotency_key: 'hubspot:hs-1',
                stage: 'qualified',
                amount: '250000',
                owner_id: 'owner-1',
                owner_name: 'Sales Lead',
                last_activity_at: '2026-06-08T00:00:00Z',
                closed_at: null,
                hubspot_updated_at: '2026-06-08T00:00:00Z',
                last_synced_at: '2026-06-08T00:00:00Z',
                local_dirty: false,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
                has_open_conflict: false,
              },
            ],
          };
        }
        if (sql.includes('DELETE FROM revenue_forecasts')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO revenue_forecasts')) {
          return { rows: [{ calculated_at: '2026-06-08T00:00:00Z' }] };
        }
        return { rows: [] };
      }),
    };

    const outcome = await ingestNormalizedDealRecord(
      postgres as never,
      {
        type: 'NormalizedDealRecord',
        integration: 'hubspot',
        externalId: 'hs-1',
        idempotencyKey: 'hubspot:hs-1',
        name: 'Anchor Sponsor',
        stage: 'qualified',
        amount: 250000,
        eventId: 'event-1',
        organizationId: 'org-1',
        hubspotUpdatedAt: '2026-06-08T00:00:00Z',
      },
      'owner-1'
    );

    expect(outcome.action).toBe('created');
    expect(outcome.dealId).toBe('deal-1');
  });
});
