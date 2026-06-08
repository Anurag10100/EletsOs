import { describe, expect, it, vi } from 'vitest';
import {
  applyBriefingAgentResult,
  parseBriefingAgentResult,
} from './briefingAgentResultService.js';

describe('briefingAgentResultService', () => {
  it('parses BriefingResult payloads', () => {
    const parsed = parseBriefingAgentResult({
      resultType: 'BriefingResult',
      jobId: 'job-1',
      status: 'ready',
      briefingType: 'scheduled',
      content: '# Executive Briefing',
      actionItems: [
        {
          label: 'Review BFSI Forum',
          link: '/events/event-1/workspace',
          entityType: 'event',
          entityId: 'event-1',
        },
      ],
    });

    expect(parsed?.resultType).toBe('BriefingResult');
    expect(parsed?.actionItems).toHaveLength(1);
  });

  it('stores ready briefings and notifies leadership', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO briefings')) {
          return {
            rows: [
              {
                id: 'briefing-1',
                type: 'scheduled',
                content: '# Executive Briefing',
                action_items: [],
                job_id: 'job-1',
                requested_by: null,
                generated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes("role IN ('admin', 'manager')")) {
          return { rows: [{ id: 'user-1' }] };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: 'user-1',
                type: 'briefing_ready',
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

    const redisCache = { publish: vi.fn(async () => 1) };

    const outcome = await applyBriefingAgentResult(postgres as never, redisCache as never, {
      resultType: 'BriefingResult',
      jobId: 'job-1',
      status: 'ready',
      briefingType: 'scheduled',
      content: '# Executive Briefing',
      actionItems: [],
    });

    expect(outcome.status).toBe('ready');
    expect(redisCache.publish).toHaveBeenCalled();
  });
});
