import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import type { IntegrationQueues } from '../infra/queues.js';
import { createWebhookServer } from './app.js';

function mockEnv(): IntegrationWorkerEnv {
  return {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    REDIS_URL: 'redis://localhost:6379/0',
    WEBHOOK_PORT: 4100,
    OAUTH_ENCRYPTION_KEY: 'dev_oauth_encryption_key_change_me_32b',
    HUBSPOT_CLIENT_ID: 'hubspot-client-id',
    HUBSPOT_CLIENT_SECRET: 'hubspot-client-secret',
    HUBSPOT_REDIRECT_URI: 'http://localhost:4100/oauth/callback/hubspot',
    HUBSPOT_WEBHOOK_SECRET: null,
    HUBSPOT_SYNC_INTERVAL_MS: 900_000,
    GMAIL_CLIENT_ID: 'gmail-client-id',
    GMAIL_CLIENT_SECRET: 'gmail-client-secret',
    GMAIL_REDIRECT_URI: 'http://localhost:4100/oauth/callback/gmail',
    GMAIL_SYNC_INTERVAL_MS: 1_800_000,
    GMAIL_REQUEST_BUDGET_PER_SYNC: 40,
    ZOHO_CLIENT_ID: null,
    ZOHO_CLIENT_SECRET: null,
    ZOHO_REDIRECT_URI: 'http://localhost:4100/oauth/callback/zoho',
    ZOHO_ACCOUNTS_BASE: 'https://accounts.zoho.com',
    ZOHO_FORMS_API_BASE: 'https://forms.zoho.com/api',
    ZOHO_SYNC_INTERVAL_MS: 900_000,
    ZOHO_REQUEST_BUDGET_PER_SYNC: 50,
    WHATSAPP_GRAPH_API_BASE: 'https://graph.facebook.com/v21.0',
    WHATSAPP_APP_SECRET: null,
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify-token',
    WHATSAPP_WEBHOOK_PUBLIC_URL: 'http://localhost:4100',
    WHATSAPP_SYNC_INTERVAL_MS: 900_000,
    LINKEDIN_CLIENT_ID: 'linkedin-client-id',
    LINKEDIN_CLIENT_SECRET: 'linkedin-client-secret',
    LINKEDIN_REDIRECT_URI: 'http://localhost:4100/oauth/callback/linkedin',
    LINKEDIN_API_BASE: 'https://api.linkedin.com',
    LINKEDIN_SYNC_INTERVAL_MS: 3_600_000,
    LINKEDIN_REQUEST_BUDGET_PER_SYNC: 30,
    LINKEDIN_CONTACT_SYNC_LIMIT: 25,
    LINKEDIN_ORGANIZATION_SYNC_LIMIT: 10,
    LINKEDIN_MIN_REQUEST_INTERVAL_MS: 500,
    NEO4J_URI: null,
    NEO4J_USER: 'neo4j',
    NEO4J_PASSWORD: 'eletsos',
  };
}

function mockTokenRepository(): OAuthTokenRepository {
  return {
    upsert: vi.fn().mockResolvedValue(undefined),
    get: vi.fn(),
    delete: vi.fn(),
  } as unknown as OAuthTokenRepository;
}

function mockQueues(): IntegrationQueues {
  return {
    connectionOptions: { url: 'redis://localhost:6379/0' },
    syncTrigger: { add: vi.fn() } as never,
    dataDelivery: { add: vi.fn().mockResolvedValue(undefined) } as never,
  };
}

function mockPool() {
  return {
    query: vi.fn(async (sql: string) => {
      if (sql.includes('whatsapp_inbound_messages')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [] };
    }),
  };
}

function createApp() {
  const tokenRepository = mockTokenRepository();
  vi.mocked(tokenRepository.get).mockResolvedValue({
    integration: 'hubspot',
    accountRef: 'default',
    accessToken: 'access-token',
  });
  const app = createWebhookServer({
    env: mockEnv(),
    tokenRepository,
    pool: mockPool() as never,
    queues: mockQueues(),
    neo4j: null,
  });
  return { app, tokenRepository };
}

describe('webhook server', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns ok from GET /health', async () => {
    const { app } = createApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'integration-worker' });
  });

  it('redirects HubSpot authorize requests', async () => {
    const { app } = createApp();
    const res = await request(app).get('/oauth/authorize/hubspot?state=user-1');
    expect(res.status).toBe(302);
    expect(res.header.location).toContain('app.hubspot.com/oauth/authorize');
  });

  it('redirects LinkedIn authorize requests', async () => {
    const { app } = createApp();
    const res = await request(app).get('/oauth/authorize/linkedin?state=user-1');
    expect(res.status).toBe(302);
    expect(res.header.location).toContain('linkedin.com/oauth/v2/authorization');
  });

  it('redirects Gmail authorize requests', async () => {
    const { app } = createApp();
    const res = await request(app).get('/oauth/authorize/gmail?state=user-1');
    expect(res.status).toBe(302);
    expect(res.header.location).toContain('accounts.google.com/o/oauth2/v2/auth');
  });

  it('exchanges HubSpot OAuth callback and stores tokens', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: 'access-token',
          refresh_token: 'refresh-token',
          expires_in: 3600,
        }),
      })
    );

    const { app, tokenRepository } = createApp();
    const res = await request(app)
      .get('/oauth/callback/hubspot?code=authcode123&state=user-1')
      .expect(200);
    expect(res.body.status).toBe('connected');
    expect(tokenRepository.upsert).toHaveBeenCalledOnce();
  });

  it('verifies WhatsApp webhook subscription challenge', async () => {
    const { app } = createApp();
    const res = await request(app)
      .get('/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-token&hub.challenge=12345')
      .expect(200);
    expect(res.text).toBe('12345');
  });

  it('accepts WhatsApp message webhooks', async () => {
    const { app } = createApp();
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'phone-1' },
                contacts: [{ wa_id: '919876543210', profile: { name: 'Ravi' } }],
                messages: [
                  {
                    from: '919876543210',
                    id: 'wamid.1',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Hello' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const res = await request(app).post('/webhooks/whatsapp').send(payload);
    expect(res.status).toBe(202);
    expect(res.body.count).toBe(1);
  });

  it('accepts HubSpot webhooks without secret configured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: '1',
          properties: { firstname: 'Ana', lastname: 'Rao', email: 'ana@example.com' },
        }),
      })
    );

    const { app } = createApp();
    const res = await request(app)
      .post('/webhooks/hubspot')
      .send([{ subscriptionType: 'contact.creation', objectId: 1 }]);
    expect(res.status).toBe(202);
    expect(res.body.status).toBe('accepted');
  });
});
