import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { healthRoutes } from '../src/routes/health.js';

describe('GET /health', () => {
  it('returns ok', async () => {
    const app = Fastify();
    await app.register(healthRoutes);
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('glm-command-api');
    await app.close();
  });
});

describe('GET /health/ready', () => {
  it('returns ready with skipped checks (Phase 1)', async () => {
    const app = Fastify();
    await app.register(healthRoutes);
    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; checks: Record<string, string> };
    expect(body.status).toBe('ready');
    expect(body.checks.providers).toBe('ok');
    await app.close();
  });
});
