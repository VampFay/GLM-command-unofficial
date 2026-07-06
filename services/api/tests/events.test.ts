import { describe, it, expect, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { bridgeRoutes } from '../src/routes/bridge.js';
import { sessionRoutes } from '../src/routes/sessions.js';
import { registerRealtimeHandlers } from '../src/ws/realtime.js';
import { eventStore } from '../src/store/index.js';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(cors, {});
  await app.register(websocket, {});
  await app.register(bridgeRoutes, { prefix: '/v1/bridge' });
  await app.register(sessionRoutes, { prefix: '/v1/sessions' });
  await app.register(registerRealtimeHandlers);
  return app;
}

const baseEvent = {
  eventId: 'evt_0001',
  sequence: 1,
  sessionId: 'ses_demo',
  bridgeId: 'brg_demo',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

const validSessionStarted = {
  ...baseEvent,
  eventType: 'session_started',
  payload: {
    provider: 'simulated',
    model: 'glm-4.6',
    projectId: 'proj_1',
    title: 'Test session',
    initialPlan: ['Step 1', 'Step 2'],
  },
} satisfies AgentEvent;

function withEventId(event: AgentEvent, eventId: string): AgentEvent {
  return { ...event, eventId };
}

function withSequence(event: AgentEvent, sequence: number): AgentEvent {
  return { ...event, sequence };
}

beforeEach(async () => {
  await eventStore.clear();
});

describe('POST /v1/bridge/events — validation', () => {
  it('rejects an empty body', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: null,
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: string };
    expect(body.error).toBe('invalid_event');
    await app.close();
  });

  it('rejects an event missing required fields', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { eventType: 'session_started' },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects an event with wrong protocolVersion', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...validSessionStarted, protocolVersion: '99.0.0' },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects a payload that does not match the eventType', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: {
        ...baseEvent,
        eventType: 'current_action_changed',
        payload: {
          // SessionStarted payload shape on a current_action_changed event
          provider: 'simulated',
          model: 'glm-4.6',
          projectId: 'proj_1',
          title: 'wrong',
          initialPlan: [],
        },
      },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe('POST /v1/bridge/events — ingestion', () => {
  it('accepts a valid event and returns 201 created', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: validSessionStarted,
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { status: string; eventId: string; sequence: number };
    expect(body.status).toBe('created');
    expect(body.eventId).toBe('evt_0001');
    expect(body.sequence).toBe(1);
    await app.close();
  });

  it('stores the event so GET /v1/sessions/:id/events can retrieve it', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: validSessionStarted,
    });
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_demo/events',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; events: AgentEvent[] };
    expect(body.count).toBe(1);
    expect(body.events[0].eventId).toBe('evt_0001');
    await app.close();
  });
});

describe('POST /v1/bridge/events — idempotency', () => {
  it('returns 200 duplicate (not 201) on re-delivery of the same eventId', async () => {
    const app = await buildApp();
    const first = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: validSessionStarted,
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: validSessionStarted, // same eventId
    });
    expect(second.statusCode).toBe(200);
    const body = second.json() as { status: string };
    expect(body.status).toBe('duplicate');

    // Store still has exactly one event.
    const list = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_demo/events',
    });
    expect((list.json() as { count: number }).count).toBe(1);
    await app.close();
  });

  it('treats (bridgeId, eventId) as the uniqueness key, not just eventId', async () => {
    const app = await buildApp();
    // Same eventId, different bridgeId → must be treated as distinct events.
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...validSessionStarted, bridgeId: 'brg_A' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...validSessionStarted, bridgeId: 'brg_B' },
    });
    expect(res.statusCode).toBe(201);
    await app.close();
  });
});

describe('POST /v1/bridge/events — ordering', () => {
  it('rejects an event whose sequence is below the session high-water mark', async () => {
    const app = await buildApp();
    // Ingest sequence=5 first.
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: withEventId(withSequence(validSessionStarted, 5), 'evt_5'),
    });
    // Now try sequence=3 — should be rejected as regression.
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: withEventId(withSequence(validSessionStarted, 3), 'evt_3'),
    });
    expect(res.statusCode).toBe(409);
    const body = res.json() as { error: string };
    expect(body.error).toBe('sequence_regression');
    await app.close();
  });

  it('accepts equal-or-higher sequence numbers', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: withEventId(withSequence(validSessionStarted, 1), 'evt_1'),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: withEventId(withSequence(validSessionStarted, 1), 'evt_1b'),
    });
    expect(res.statusCode).toBe(201);
    await app.close();
  });
});

describe('GET /v1/sessions/:sessionId/events — retrieval', () => {
  it('returns events ordered by sequence ascending', async () => {
    const app = await buildApp();
    // Ingest in sequence order: 1, 2, 3.
    // (Sequence 3 first would set the high-water mark and reject 1 + 2.)
    for (const seq of [1, 2, 3]) {
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: withEventId(withSequence(validSessionStarted, seq), `evt_${seq}`),
      });
    }
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_demo/events',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; events: AgentEvent[] };
    expect(body.count).toBe(3);
    expect(body.events.map((e) => e.sequence)).toEqual([1, 2, 3]);
    await app.close();
  });

  it('returns an empty list for an unknown session', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/does-not-exist/events',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; events: AgentEvent[] };
    expect(body.count).toBe(0);
    expect(body.events).toEqual([]);
    await app.close();
  });

  it('isolates events by sessionId', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...validSessionStarted, sessionId: 'ses_A', eventId: 'evt_A1' },
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...validSessionStarted, sessionId: 'ses_B', eventId: 'evt_B1' },
    });
    const a = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_A/events',
    });
    const b = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_B/events',
    });
    expect((a.json() as { count: number }).count).toBe(1);
    expect((b.json() as { count: number }).count).toBe(1);
    await app.close();
  });
});
