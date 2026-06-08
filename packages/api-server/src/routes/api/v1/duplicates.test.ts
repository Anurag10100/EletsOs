import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>, role: 'admin' | 'manager' | 'user' = 'manager') {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'admin@eletsos.local',
      role,
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('duplicates routes', () => {
  it('lists pending duplicate candidates for managers', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('duplicate_candidates')) {
          return {
            rows: [
              {
                id: 'dup-1',
                entity_type: 'person',
                node_id_a: 'person-1',
                node_id_b: 'person-2',
                match_score: '0.950',
                status: 'pending',
                created_at: '2026-06-08T00:00:00Z',
                resolved_at: null,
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
      .get('/api/v1/graph/duplicates')
      .set(authHeader(deps, 'manager'));

    expect(res.status).toBe(200);
    expect(res.body.candidates[0].nodeIdA).toBe('person-1');
  });

  it('denies duplicate queue access to standard users', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/graph/duplicates')
      .set(authHeader(deps, 'user'));

    expect(res.status).toBe(403);
  });

  it('dismisses a duplicate candidate', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('SELECT * FROM duplicate_candidates WHERE id')) {
          return {
            rows: [
              {
                id: 'dup-1',
                entity_type: 'person',
                node_id_a: 'person-1',
                node_id_b: 'person-2',
                match_score: '0.950',
                status: 'pending',
                created_at: '2026-06-08T00:00:00Z',
                resolved_at: null,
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
      .post('/api/v1/graph/duplicates/dup-1/dismiss')
      .set(authHeader(deps, 'admin'));

    expect(res.status).toBe(200);
    expect(res.body.dismissed).toBe(true);
  });
});
