import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>, role: 'admin' | 'manager' | 'user' = 'admin') {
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

describe('integrations routes', () => {
  it('lists sync status for admins', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('integration_sync_state')) {
          return {
            rows: [
              {
                integration: 'hubspot',
                last_synced_at: '2026-06-08T10:00:00Z',
                cursor: null,
                healthy: true,
                last_error: null,
                updated_at: '2026-06-08T10:00:00Z',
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
      .get('/api/v1/integrations/sync-status')
      .set(authHeader(deps, 'admin'));

    expect(res.status).toBe(200);
    expect(res.body.integrations[0].integration).toBe('hubspot');
  });

  it('denies sync status to non-admin users', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/integrations/sync-status')
      .set(authHeader(deps, 'manager'));

    expect(res.status).toBe(403);
  });
});
