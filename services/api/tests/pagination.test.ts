/**
 * Tests for pagination endpoints:
 *   GET /v1/sessions?limit=&offset=
 *   GET /v1/sessions/:sessionId/events?limit=&offset=&afterSequence=
 */

import { describe, it, expect, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { bridgeRoutes } from '../src/routes/bridge.js';
import { sessionRoutes } from '../src/routes/sessions.js';
import { healthRoutes } from '../src/routes/health.js';
import { registerRealtimeHandlers } from '../src/ws/realtime.js';
import { eventStore } from '../src/store/index.js';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(cors, {});
  await app.register(websocket, {});
  await app.register(healthRoutes);
  await app.register(bridgeRoutes, { prefix: '/v1/bridge' });
  await app.register(sessionRoutes, { prefix: '/v1/sessions' });
  await app.register(registerRealtimeHandlers);
  return app;
}

const base = {
  eventId: 'evt_x',
  sequence: 1,
  sessionId: 'ses_test',
  bridgeId: 'brg_test',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

function makeEvent(seq: number, sessionId: string, eventId?: string): AgentEvent {
  return {
    ...base,
    eventId: eventId ?? `evt_${sessionId}_${seq}`,
    sequence: seq,
    sessionId,
    eventType: 'agent_message',
    payload: { role: 'agent', content: `line-${seq}`, decisionId: null },
  };
}

function makeSessionStarted(sessionId: string, seq: number, ts: string): AgentEvent {
  return {
    ...base,
    eventId: `evt_ss_${sessionId}_${seq}`,
    sequence: seq,
    sessionId,
    timestamp: ts,
    eventType: 'session_started',
    payload: {
      provider: 'simulated',
      model: 'glm-5.2',
      projectId: 'proj',
      title: sessionId,
      initialPlan: [],
    },
  };
}

beforeEach(async () => {
  await eventStore.clear();
});

describe('GET /v1/sessions — pagination', () => {
  it('returns paginated sessions with default limit=50', async () => {
    const app = await buildApp();
    // Create 3 sessions.
    for (let i = 0; i < 3; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeSessionStarted(`ses_${i}`, 1, `2026-01-0${i + 1}T00:00:00.000Z`),
      });
    }
    const res = await app.inject({ method: 'GET', url: '/v1/sessions' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; totalCount: number; limit: number; offset: number };
    expect(body.count).toBe(3);
    expect(body.totalCount).toBe(3);
    expect(body.limit).toBe(50);
    expect(body.offset).toBe(0);
    await app.close();
  });

  it('respects limit and offset', async () => {
    const app = await buildApp();
    for (let i = 0; i < 5; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeSessionStarted(`ses_${i}`, 1, `2026-01-0${i + 1}T00:00:00.000Z`),
      });
    }
    const res = await app.inject({ method: 'GET', url: '/v1/sessions?limit=2&offset=1' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; totalCount: number; limit: number; offset: number };
    expect(body.count).toBe(2);
    expect(body.totalCount).toBe(5);
    expect(body.limit).toBe(2);
    expect(body.offset).toBe(1);
    await app.close();
  });

  it('rejects limit > 200', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/v1/sessions?limit=201' });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('invalid_pagination');
    await app.close();
  });

  it('rejects limit < 1', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/v1/sessions?limit=0' });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects negative offset', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/v1/sessions?offset=-1' });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe('GET /v1/sessions/:sessionId/events — pagination', () => {
  it('returns all events when no pagination params', async () => {
    const app = await buildApp();
    for (let i = 1; i <= 5; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeEvent(i, 'ses_pag'),
      });
    }
    const res = await app.inject({ method: 'GET', url: '/v1/sessions/ses_pag/events' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; totalCount: number };
    expect(body.count).toBe(5);
    expect(body.totalCount).toBe(5);
    await app.close();
  });

  it('respects limit', async () => {
    const app = await buildApp();
    for (let i = 1; i <= 10; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeEvent(i, 'ses_limit'),
      });
    }
    const res = await app.inject({ method: 'GET', url: '/v1/sessions/ses_limit/events?limit=3' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; totalCount: number; limit: number };
    expect(body.count).toBe(3);
    expect(body.totalCount).toBe(10);
    expect(body.limit).toBe(3);
    await app.close();
  });

  it('respects afterSequence', async () => {
    const app = await buildApp();
    for (let i = 1; i <= 10; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeEvent(i, 'ses_after'),
      });
    }
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_after/events?afterSequence=5&limit=100',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      count: number;
      totalCount: number;
      afterSequence: number;
      events: AgentEvent[];
    };
    expect(body.count).toBe(5); // sequences 6-10
    expect(body.totalCount).toBe(10);
    expect(body.afterSequence).toBe(5);
    expect(body.events[0]!.sequence).toBe(6);
    await app.close();
  });

  it('combines afterSequence + limit', async () => {
    const app = await buildApp();
    for (let i = 1; i <= 20; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeEvent(i, 'ses_combo'),
      });
    }
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_combo/events?afterSequence=10&limit=3',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; events: AgentEvent[] };
    expect(body.count).toBe(3);
    expect(body.events[0]!.sequence).toBe(11);
    expect(body.events[2]!.sequence).toBe(13);
    await app.close();
  });

  it('rejects limit > 1000', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_x/events?limit=1001',
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('returns empty list for afterSequence beyond last event', async () => {
    const app = await buildApp();
    for (let i = 1; i <= 5; i++) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: makeEvent(i, 'ses_beyond'),
      });
    }
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_beyond/events?afterSequence=100',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number };
    expect(body.count).toBe(0);
    await app.close();
  });
});

describe('GET /health/ready — store check', () => {
  it('returns ready with store ok in memory mode', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { checks: { store: string } };
    expect(body.checks.store).toBe('ok');
    await app.close();
  });
});
