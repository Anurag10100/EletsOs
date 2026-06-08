import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createMockDeps } from '../../test/helpers.js';

describe('internal opportunity events', () => {
  it('creates an opportunity and publishes lifecycle event', async () => {
    const publish = vi.fn(async () => 1);
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO opportunities')) {
          return {
            rows: [
              {
                id: 'opp-1',
                title: 'Healthcare AI demand',
                vertical: 'Healthcare',
                summary: 'Policy tailwinds',
                confidence: '0.750',
                status: 'active',
                recommended_action: 'Explore summit',
                resurfaced_at: null,
                dismiss_reason: null,
                dismissed_at: null,
                source_event_draft_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('FROM opportunities o') && sql.includes('GROUP BY o.id')) {
          return {
            rows: [
              {
                id: 'opp-1',
                title: 'Healthcare AI demand',
                vertical: 'Healthcare',
                summary: 'Policy tailwinds',
                confidence: '0.750',
                status: 'active',
                recommended_action: 'Explore summit',
                resurfaced_at: null,
                dismiss_reason: null,
                dismissed_at: null,
                source_event_draft_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
                signal_count: '0',
              },
            ],
          };
        }
        if (sql.includes('FROM signals s')) {
          return { rows: [] };
        }
        return { rows: [] };
      }),
      connect: vi.fn(async () => ({
        query: postgres.query,
        release: vi.fn(),
      })),
    };

    const cache = {
      publish,
      ping: async () => 'PONG',
      quit: async () => 'OK',
      set: async () => 'OK',
      get: async () => null,
      del: async () => 1,
      psubscribe: async () => undefined,
      punsubscribe: async () => undefined,
      on: () => cache,
      off: () => cache,
    };

    const deps = createMockDeps({
      postgres: postgres as never,
      redis: { queue: cache as never, cache: cache as never, subscriber: cache as never },
    });
    const app = createApp(deps);

    const res = await request(app)
      .post('/internal/opportunities')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({
        title: 'Healthcare AI demand',
        vertical: 'Healthcare',
        summary: 'Policy tailwinds',
        confidence: 0.75,
        recommendedAction: 'Explore summit',
      });

    expect(res.status).toBe(201);
    expect(res.body.opportunity.title).toBe('Healthcare AI demand');
    expect(publish).toHaveBeenCalledOnce();
  });
});
