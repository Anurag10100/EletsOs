import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { createMockDeps } from './test/helpers.js';

describe('api-server routes', () => {
  const deps = createMockDeps();
  const app = createApp(deps);

  it('returns ok from GET /health when dependencies are healthy', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('api-server');
    expect(res.body.checks).toEqual({ postgres: 'ok', neo4j: 'ok', redis: 'ok' });
  });

  it('returns degraded from GET /health when a dependency fails', async () => {
    const failingDeps = createMockDeps({
      postgres: {
        query: async () => {
          throw new Error('connection refused');
        },
        end: async () => undefined,
      } as never,
    });
    const failingApp = createApp(failingDeps);
    const res = await request(failingApp).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.checks.postgres).toBe('error');
  });

  it('returns ok from GET /api/v1/status', async () => {
    const res = await request(app).get('/api/v1/status');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', apiVersion: 'v1' });
  });

  it('allows GET /internal/health from a private-network IP', async () => {
    const res = await request(app)
      .get('/internal/health')
      .set('X-Forwarded-For', '10.0.0.5');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', namespace: 'internal' });
  });

  it('blocks GET /internal/health from a public IP', async () => {
    const res = await request(app)
      .get('/internal/health')
      .set('X-Forwarded-For', '203.0.113.50');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns structured JSON for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
