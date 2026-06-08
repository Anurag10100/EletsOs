import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(
  deps: ReturnType<typeof createMockDeps>,
  role: 'admin' | 'manager' | 'user' = 'manager'
) {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'leader@eletsos.local',
      role,
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('portfolio routes', () => {
  it('returns portfolio dashboard for leadership users', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM events e')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                event_date: '2026-09-15',
                revenue_target: '500000',
                tasks_total: '5',
                tasks_completed: '2',
                active_risk_flags: '1',
                highest_risk_severity: '2',
                weighted_amount: '250000',
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const redisCache = {
      get: vi.fn(async () => null),
      setex: vi.fn(async () => 'OK'),
      publish: vi.fn(async () => 1),
    };

    const deps = createMockDeps({
      postgres: postgres as never,
      redis: { queue: redisCache as never, cache: redisCache as never, subscriber: redisCache as never },
    });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/portfolio/dashboard')
      .set(authHeader(deps, 'manager'));

    expect(res.status).toBe(200);
    expect(res.body.dashboard.events[0].title).toBe('BFSI Forum');
  });

  it('restricts portfolio routes to leadership roles', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/portfolio/dashboard')
      .set(authHeader(deps, 'user'));

    expect(res.status).toBe(403);
  });
});
