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

describe('deals routes', () => {
  it('returns the pipeline grouped payload', async () => {
    const postgres = {
      query: vi.fn(async () => ({
        rows: [
          {
            id: 'deal-1',
            name: 'Anchor Sponsor',
            event_id: 'event-1',
            event_title: 'BFSI Forum',
            organization_id: 'org-1',
            hubspot_deal_id: null,
            idempotency_key: null,
            stage: 'qualified',
            amount: '250000',
            owner_id: '11111111-1111-1111-1111-111111111111',
            owner_name: 'Sales User',
            last_activity_at: '2026-06-08T00:00:00Z',
            closed_at: null,
            hubspot_updated_at: null,
            last_synced_at: null,
            local_dirty: false,
            created_at: '2026-06-08T00:00:00Z',
            updated_at: '2026-06-08T00:00:00Z',
            has_open_conflict: false,
          },
        ],
      })),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/deals/pipeline').set(authHeader(deps));
    expect(res.status).toBe(200);
    expect(res.body.deals[0].name).toBe('Anchor Sponsor');
  });

  it('requires deal linkage fields on create', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/deals')
      .set(authHeader(deps))
      .send({ name: 'Incomplete' });

    expect(res.status).toBe(400);
  });
});
