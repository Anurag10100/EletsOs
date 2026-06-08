import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>, role: 'admin' | 'manager' | 'user' = 'user') {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'user@eletsos.local',
      role,
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('memory routes', () => {
  it('lists memory items for authenticated users', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('count(*)') && sql.includes('memory_items')) {
          return { rows: [{ total: '1' }] };
        }
        if (sql.includes('FROM memory_items m')) {
          return {
            rows: [
              {
                id: 'mem-1',
                title: 'Summit notes',
                content: 'Notes body',
                transcript: null,
                summary: null,
                source: 'upload',
                source_external_id: null,
                content_type: 'document',
                content_at: '2026-06-01T00:00:00Z',
                file_path: null,
                processing_status: 'ready',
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
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/memory/items')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.items[0].title).toBe('Summit notes');
    expect(res.body.total).toBe(1);
  });

  it('requires authentication', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/memory/items');
    expect(res.status).toBe(401);
  });

  it('restricts delete to managers and admins', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .delete('/api/v1/memory/items/mem-1')
      .set(authHeader(deps, 'user'));

    expect(res.status).toBe(403);
  });
});
