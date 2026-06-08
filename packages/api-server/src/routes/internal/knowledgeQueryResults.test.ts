import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createMockDeps } from '../../test/helpers.js';

describe('internal knowledge query results', () => {
  it('accepts async knowledge query callbacks', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: '11111111-1111-1111-1111-111111111111',
                type: 'knowledge_query_ready',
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

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .post('/internal/knowledge-query-results')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({
        resultType: 'KnowledgeQueryResult',
        jobId: 'job-1',
        userId: '11111111-1111-1111-1111-111111111111',
        sessionId: 'session-1',
        status: 'ready',
        answer: 'Answer text',
        citations: [{ memoryItemId: 'mem-1', title: 'Notes', score: 0.8 }],
        empty: false,
        ambiguous: false,
      });

    expect(res.status).toBe(200);
    expect(res.body.accepted).toBe(true);
    expect(res.body.jobId).toBe('job-1');
  });
});
