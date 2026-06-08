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

describe('events routes', () => {
  it('lists event drafts', async () => {
    const postgres = {
      query: vi.fn(async () => ({
        rows: [
          {
            id: 'draft-1',
            title: 'BFSI Forum',
            vertical: 'BFSI',
            geographic_focus: null,
            target_date: null,
            context: {},
            source_opportunity_id: null,
            status: 'pending',
            created_by: '11111111-1111-1111-1111-111111111111',
            generation_error: null,
            market_analysis: null,
            programme_plan: null,
            stakeholder_map: null,
            commercial_plan: null,
            overview: null,
            created_at: '2026-06-08T00:00:00Z',
            updated_at: '2026-06-08T00:00:00Z',
          },
        ],
      })),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/events/drafts').set(authHeader(deps));
    expect(res.status).toBe(200);
    expect(res.body.drafts[0].title).toBe('BFSI Forum');
  });

  it('requires title and vertical for brief submission', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/events/drafts')
      .set(authHeader(deps))
      .send({ title: ' ', vertical: 'BFSI' });

    expect(res.status).toBe(400);
  });
});
