import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createMockDeps } from '../../test/helpers.js';

describe('internal agent-results', () => {
  it('accepts ProcessMemoryItemResult payloads', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM memory_items') && sql.includes('WHERE id')) {
          return {
            rows: [
              {
                id: 'mem-1',
                title: 'Notes',
                content: 'Old',
                transcript: null,
                summary: null,
                source: 'upload',
                source_external_id: null,
                content_type: 'document',
                content_at: null,
                file_path: null,
                processing_status: 'processing',
                uploaded_by: '11111111-1111-1111-1111-111111111111',
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('memory_item_links')) {
          return { rows: [] };
        }
        if (sql.includes('UPDATE memory_items')) {
          return {
            rows: [
              {
                id: 'mem-1',
                title: 'Notes',
                content: 'Updated body',
                transcript: null,
                summary: 'Summary text',
                source: 'upload',
                source_external_id: null,
                content_type: 'document',
                content_at: null,
                file_path: null,
                processing_status: 'ready',
                uploaded_by: '11111111-1111-1111-1111-111111111111',
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('DELETE FROM memory_item_embeddings')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO memory_item_embeddings')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: '11111111-1111-1111-1111-111111111111',
                type: 'memory_item_ready',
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
      .post('/internal/agent-results')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({
        resultType: 'ProcessMemoryItemResult',
        jobId: 'job-1',
        memoryItemId: 'mem-1',
        userId: '11111111-1111-1111-1111-111111111111',
        status: 'ready',
        content: 'Updated body',
        summary: 'Summary text',
        embeddings: [{ chunkIndex: 0, embedding: [0.1, 0.2, 0.3] }],
      });

    expect(res.status).toBe(200);
    expect(res.body.accepted).toBe(true);
  });
});
