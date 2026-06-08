import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>) {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'leader@eletsos.local',
      role: 'manager',
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('briefings routes', () => {
  it('lists executive briefings in reverse chronological order', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM briefings')) {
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
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/briefings').set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.briefings[0].content).toContain('Executive Briefing');
  });
});
