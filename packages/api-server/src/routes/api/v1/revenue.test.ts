import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>) {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'user@eletsos.local',
      role: 'user',
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('revenue routes', () => {
  it('returns the revenue forecast view', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM events e')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                revenue_target: '500000',
                weighted_amount: '200000',
                best_case_amount: '400000',
                worst_case_amount: '100000',
                calculated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/revenue/forecast').set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.forecast.events[0].eventTitle).toBe('BFSI Forum');
    expect(res.body.forecast.portfolio.weightedAmount).toBe(200000);
  });
});
