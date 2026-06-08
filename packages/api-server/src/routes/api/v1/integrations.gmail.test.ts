import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>) {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'admin@eletsos.local',
      role: 'admin',
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('gmail integration routes', () => {
  it('returns Gmail connection and sync status', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes("integration = 'gmail'") && sql.includes('oauth_tokens')) {
          return {
            rows: [
              {
                account_ref: '11111111-1111-1111-1111-111111111111',
                expires_at: '2026-06-09T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('FROM integration_sync_state')) {
          return {
            rows: [
              {
                integration: 'gmail',
                last_synced_at: '2026-06-08T00:00:00Z',
                cursor: '1717776000',
                healthy: true,
                last_error: null,
                updated_at: '2026-06-08T00:00:00Z',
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
      .get('/api/v1/integrations/gmail/status')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.connection.connected).toBe(true);
    expect(res.body.sync.integration).toBe('gmail');
  });

  it('returns a Gmail connect URL', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/integrations/gmail/connect-url')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.url).toContain('/oauth/authorize/gmail');
  });
});
