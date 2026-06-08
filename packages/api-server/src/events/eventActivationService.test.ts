import { describe, expect, it, vi } from 'vitest';
import { activateEventDraft } from './eventActivationService.js';

const readyDraftRow = {
  id: 'draft-1',
  title: 'BFSI Forum',
  vertical: 'BFSI',
  geographic_focus: null,
  target_date: '2026-09-15',
  context: { revenueTargets: [500000] },
  source_opportunity_id: null,
  status: 'ready',
  created_by: 'user-1',
  generation_error: null,
  market_analysis: null,
  programme_plan: { content: '- Confirm keynote speakers', sources: ['inference'], manuallyEdited: false, generatedAt: '2026-06-08T00:00:00Z' },
  stakeholder_map: { content: '- Outreach to sponsors', sources: ['inference'], manuallyEdited: false, generatedAt: '2026-06-08T00:00:00Z' },
  commercial_plan: { content: '- Secure anchor sponsor', sources: ['inference'], manuallyEdited: false, generatedAt: '2026-06-08T00:00:00Z' },
  overview: null,
  created_at: '2026-06-08T00:00:00Z',
  updated_at: '2026-06-08T00:00:00Z',
};

describe('activateEventDraft', () => {
  it('creates an event, seeds tasks, and marks the draft activated', async () => {
    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO events')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                vertical: 'BFSI',
                status: 'active',
                event_date: '2026-09-15',
                revenue_target: '500000',
                source_draft_id: 'draft-1',
                lead_user_id: 'user-1',
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO milestones')) {
          return { rows: [{ id: `milestone-${Math.random()}` }] };
        }
        if (sql.includes('INSERT INTO tasks')) {
          return { rows: [{ id: `task-${Math.random()}` }] };
        }
        if (sql.includes(`SET status = 'activated'`)) {
          return { rows: [{ ...readyDraftRow, status: 'activated' }] };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };

    const pool = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM event_drafts WHERE id')) {
          return { rows: [readyDraftRow] };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: 'user-1',
                type: 'event_activated',
                payload: {},
                status: 'delivered',
                created_at: new Date('2026-06-08T00:00:00Z'),
                read_at: null,
              },
            ],
          };
        }
        return { rows: [] };
      }),
      connect: vi.fn(async () => client),
    };

    const cache = { publish: vi.fn(async () => 1) };

    const result = await activateEventDraft(pool as never, cache as never, 'draft-1', 'user-1');

    expect(result.event.id).toBe('event-1');
    expect(result.draft.status).toBe('activated');
    expect(result.tasks.length).toBeGreaterThan(0);
    expect(cache.publish).toHaveBeenCalled();
  });
});
