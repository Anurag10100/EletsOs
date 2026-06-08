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

describe('accounts routes', () => {
  it('returns account intelligence for an organization', async () => {
    const neo4j = {
      session: vi.fn(() => ({
        run: vi.fn(async (query: string) => {
          if (query.includes('MATCH (o:Organization {id: $id})') && query.includes('RETURN o')) {
            return {
              records: [
                {
                  get: (key: string) =>
                    key === 'o'
                      ? {
                          properties: {
                            id: 'org-1',
                            name: 'Acme Bank',
                            website: 'https://acme.example',
                            sector: 'BFSI',
                            sponsorScoreLikelihood: 0.8,
                            sponsorScoreBudgetMin: 100000,
                            sponsorScoreBudgetMax: 300000,
                            sponsorScoreTiming: 'Q3 outreach',
                            sponsorScoreSignals: JSON.stringify(['Open pipeline']),
                            sponsorScoreConfidence: 'high',
                            sponsorScoreUpdatedAt: '2026-06-08T00:00:00Z',
                          },
                        }
                      : undefined,
                },
              ],
            };
          }
          if (query.includes('WarmIntroduction')) {
            return { records: [] };
          }
          if (query.includes('engagementHistory') || query.includes('ATTENDED')) {
            return { records: [] };
          }
          return { records: [] };
        }),
        close: vi.fn(async () => undefined),
      })),
    };

    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM deals')) {
          return { rows: [] };
        }
        if (sql.includes('memory_item_links')) {
          return { rows: [] };
        }
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ neo4j: neo4j as never, postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/accounts/org-1/intelligence')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.intelligence.name).toBe('Acme Bank');
    expect(res.body.intelligence.sponsorScore.likelihood).toBe(0.8);
  });

  it('returns 404 for unknown organizations', async () => {
    const neo4j = {
      session: vi.fn(() => ({
        run: vi.fn(async () => ({ records: [] })),
        close: vi.fn(async () => undefined),
      })),
    };

    const deps = createMockDeps({ neo4j: neo4j as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/accounts/missing/intelligence')
      .set(authHeader(deps));

    expect(res.status).toBe(404);
  });
});
