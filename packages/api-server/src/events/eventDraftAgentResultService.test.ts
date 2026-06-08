import { describe, expect, it, vi } from 'vitest';
import {
  applyEventDraftAgentResult,
  parseEventDraftAgentResult,
} from './eventDraftAgentResultService.js';

describe('eventDraftAgentResultService', () => {
  it('parses EventDraftSectionsReady payloads', () => {
    const parsed = parseEventDraftAgentResult({
      resultType: 'EventDraftSectionsReady',
      jobId: 'job-1',
      eventDraftId: 'draft-1',
      userId: 'user-1',
      status: 'ready',
      sections: {
        overview: { content: 'Overview text', sources: ['inference'] },
      },
    });

    expect(parsed?.resultType).toBe('EventDraftSectionsReady');
  });

  it('applies ready sections and notifies the user', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('UPDATE event_drafts SET')) {
          return {
            rows: [
              {
                id: 'draft-1',
                title: 'BFSI Forum',
                vertical: 'BFSI',
                geographic_focus: null,
                target_date: null,
                context: {},
                source_opportunity_id: null,
                status: 'ready',
                created_by: 'user-1',
                generation_error: null,
                market_analysis: null,
                programme_plan: null,
                stakeholder_map: null,
                commercial_plan: null,
                overview: {
                  content: 'Overview text',
                  sources: ['inference'],
                  manuallyEdited: false,
                  generatedAt: '2026-06-08T00:00:00Z',
                },
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: 'user-1',
                type: 'event_draft_ready',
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
    };

    const cache = { publish: vi.fn(async () => 1) };

    const outcome = await applyEventDraftAgentResult(postgres as never, cache as never, {
      resultType: 'EventDraftSectionsReady',
      jobId: 'job-1',
      eventDraftId: 'draft-1',
      userId: 'user-1',
      status: 'ready',
      sections: {
        overview: {
          content: 'Overview text',
          sources: ['inference'],
          manuallyEdited: false,
          generatedAt: '2026-06-08T00:00:00Z',
        },
      },
    });

    expect(outcome.status).toBe('ready');
    expect(cache.publish).toHaveBeenCalledOnce();
  });
});
