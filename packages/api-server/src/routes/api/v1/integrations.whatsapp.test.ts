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

describe('whatsapp integration routes', () => {
  it('returns WhatsApp connection, sync status, and limitations', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          webhookUrl: 'http://localhost:4100/webhooks/whatsapp',
          verifyTokenConfigured: true,
          limitations: ['Webhook-only history'],
        }),
      })
    );

    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('whatsapp_connection_config')) {
          return {
            rows: [
              {
                phone_number_id: 'phone-1',
                business_account_id: 'waba-1',
                display_label: '+91 98765 43210',
              },
            ],
          };
        }
        if (sql.includes('FROM integration_sync_state')) {
          return {
            rows: [
              {
                integration: 'whatsapp',
                last_synced_at: '2026-06-08T00:00:00Z',
                cursor: null,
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
      .get('/api/v1/integrations/whatsapp/status')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.connection.connected).toBe(true);
    expect(res.body.webhook.limitations).toContain('Webhook-only history');
    expect(res.body.sync.integration).toBe('whatsapp');
  });
});
