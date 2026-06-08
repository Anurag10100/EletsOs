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

describe('opportunities routes', () => {
  it('lists active opportunities', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('COUNT(*)') && sql.includes('opportunities')) {
          return { rows: [{ total: '1' }] };
        }
        if (sql.includes('FROM opportunities o')) {
          return {
            rows: [
              {
                id: 'opp-1',
                title: 'BFSI summit demand',
                vertical: 'BFSI',
                summary: 'Strong sponsor interest',
                confidence: '0.820',
                status: 'active',
                recommended_action: 'Host a roundtable',
                resurfaced_at: null,
                dismiss_reason: null,
                dismissed_at: null,
                source_event_draft_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
                signal_count: '2',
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
      .get('/api/v1/opportunities')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.opportunities[0].title).toBe('BFSI summit demand');
    expect(res.body.total).toBe(1);
  });

  it('requires authentication', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/opportunities');
    expect(res.status).toBe(401);
  });

  it('restricts signal source config to admins', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/opportunities/signal-sources')
      .set(authHeader(deps, 'manager'));

    expect(res.status).toBe(403);
  });
});
