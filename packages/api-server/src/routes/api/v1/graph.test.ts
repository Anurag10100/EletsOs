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

function mockNeo4j(recordsByQuery: Array<{ match: RegExp; records: unknown[] }>) {
  return {
    session: vi.fn(() => ({
      run: vi.fn(async (query: string) => {
        const entry = recordsByQuery.find((item) => item.match.test(query));
        return { records: entry?.records ?? [] };
      }),
      close: vi.fn(async () => undefined),
    })),
    verifyConnectivity: async () => undefined,
    close: async () => undefined,
  };
}

describe('graph routes', () => {
  it('creates a person', async () => {
    const neo4j = mockNeo4j([
      {
        match: /MATCH \(p:Person\)/,
        records: [],
      },
      {
        match: /CREATE \(p:Person/,
        records: [
          {
            get: (key: string) =>
              key === 'p'
                ? {
                    properties: {
                      id: 'person-1',
                      name: 'Anita Sharma',
                      email: 'anita@example.com',
                      title: 'Director',
                      createdAt: '2026-06-08T00:00:00Z',
                      updatedAt: '2026-06-08T00:00:00Z',
                    },
                  }
                : undefined,
          },
        ],
      },
    ]);

    const deps = createMockDeps({ neo4j: neo4j as never });
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/graph/people')
      .set(authHeader(deps))
      .send({ name: 'Anita Sharma', email: 'anita@example.com', title: 'Director' });

    expect(res.status).toBe(201);
    expect(res.body.person.name).toBe('Anita Sharma');
  });

  it('searches the directory', async () => {
    const neo4j = mockNeo4j([
      {
        match: /MATCH \(p:Person\)/,
        records: [
          {
            get: (key: string) => {
              const map: Record<string, unknown> = {
                entityType: 'person',
                id: 'person-1',
                name: 'Anita Sharma',
                subtitle: 'Director',
                primaryOrganization: 'Elets Technomedia',
                updatedAt: '2026-06-08T00:00:00Z',
                score: 1,
              };
              return map[key];
            },
          },
        ],
      },
      {
        match: /MATCH \(o:Organization\)/,
        records: [],
      },
    ]);

    const deps = createMockDeps({ neo4j: neo4j as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/graph/search')
      .query({ q: 'Anita' })
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.results[0].name).toBe('Anita Sharma');
    expect(res.body.results[0].entityType).toBe('person');
  });

  it('requires authentication', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);
    const res = await request(app).get('/api/v1/graph/people');
    expect(res.status).toBe(401);
  });

  it('lists topics', async () => {
    const neo4j = mockNeo4j([
      {
        match: /MATCH \(t:Topic\)/,
        records: [
          {
            get: (key: string) =>
              key === 't'
                ? {
                    properties: {
                      id: 'topic-1',
                      name: 'AI',
                      createdAt: '2026-06-08T00:00:00Z',
                    },
                  }
                : undefined,
          },
        ],
      },
    ]);

    const deps = createMockDeps({ neo4j: neo4j as never });
    const app = createApp(deps);

    const res = await request(app).get('/api/v1/graph/topics').set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.topics[0].name).toBe('AI');
  });

  it('returns conflict for duplicate relationships', async () => {
    const neo4j = mockNeo4j([
      {
        match: /MATCH \(from \{id: \$fromId\}\)-\[r:RELATED_TO/,
        records: [{ get: () => 1 }],
      },
    ]);

    const deps = createMockDeps({ neo4j: neo4j as never });
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/graph/relationships')
      .set(authHeader(deps))
      .send({ fromId: 'person-1', toId: 'event-1', kind: 'attended' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RELATIONSHIP');
  });
});
