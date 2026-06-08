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

describe('memory query route', () => {
  it('returns a sync knowledge query result', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        answer: 'The summit focused on AI in banking.',
        citations: [{ memory_item_id: 'mem-1', title: 'Summit notes', score: 0.91 }],
        session_id: 'session-1',
        empty: false,
        ambiguous: false,
        model: 'gpt-4o-mini',
        provider: 'openai-compatible',
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/memory/query')
      .set(authHeader(deps))
      .send({ query: 'What was discussed at the summit?' });

    expect(res.status).toBe(200);
    expect(res.body.result.mode).toBe('sync');
    expect(res.body.result.answer).toContain('AI in banking');
    expect(res.body.result.citations[0].memoryItemId).toBe('mem-1');

    vi.unstubAllGlobals();
  });

  it('requires a non-empty query', async () => {
    const deps = createMockDeps();
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/memory/query')
      .set(authHeader(deps))
      .send({ query: '   ' });

    expect(res.status).toBe(400);
  });
});
