/**
 * Fixture-driven API tests.
 *
 * Loads every JSON fixture from `packages/protocol/fixtures/events/` and
 * verifies the API can ingest, store, and stream each one. Also covers
 * ordering, idempotency, sequence regression, and per-type acceptance.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { AgentEvent } from '@glm-command/protocol';
import { bridgeRoutes } from '../src/routes/bridge.js';
import { sessionRoutes } from '../src/routes/sessions.js';
import { registerRealtimeHandlers } from '../src/ws/realtime.js';
import { eventStore } from '../src/store/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(
  __dirname,
  '..',
  '..',
  '..',
  'packages',
  'protocol',
  'fixtures',
  'events',
);

function loadFixtures(): Array<{ filename: string; event: AgentEvent; raw: unknown }> {
  const files = readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'));
  const out = files.map((filename) => {
    const text = readFileSync(join(FIXTURES_DIR, filename), 'utf8');
    return { filename, event: JSON.parse(text) as AgentEvent, raw: JSON.parse(text) };
  });
  // Sort by sequence so tests that ingest them in order respect the high-water rule.
  return out.sort((a, b) => a.event.sequence - b.event.sequence);
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(cors, {});
  await app.register(websocket, {});
  await app.register(bridgeRoutes, { prefix: '/v1/bridge' });
  await app.register(sessionRoutes, { prefix: '/v1/sessions' });
  await app.register(registerRealtimeHandlers);
  return app;
}

const fixtures = loadFixtures();

beforeEach(async () => {
  await eventStore.clear();
});

describe('POST /v1/bridge/events — every fixture accepted', () => {
  for (const { filename, event } of fixtures) {
    it(`accepts ${filename}`, async () => {
      const app = await buildApp();
      const res = await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: event,
      });
      expect(res.statusCode, `${filename} should be 201`).toBe(201);
      const body = res.json() as { status: string; eventId: string };
      expect(body.status).toBe('created');
      expect(body.eventId).toBe(event.eventId);
      await app.close();
    });
  }
});

describe('POST /v1/bridge/events — invalid fixture mutations rejected', () => {
  const sample = fixtures[0]!.event;

  it('rejects a fixture with wrong protocolVersion', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...sample, protocolVersion: '99.0.0' },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects a fixture with missing payload', async () => {
    const app = await buildApp();
    const { payload: _omit, ...rest } = sample;
    void _omit;
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: rest,
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects a fixture with a mutated payload field type', async () => {
    const app = await buildApp();
    // session_started fixture: initialPlan must be an array
    if (sample.eventType !== 'session_started') {
      await app.close();
      return;
    }
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: {
        ...sample,
        payload: { ...sample.payload, initialPlan: 'not-an-array' },
      },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe('GET /v1/sessions/:sessionId/events — every fixture retrievable', () => {
  it('stores and retrieves all 12 fixture event types in one session', async () => {
    const app = await buildApp();
    // Rewrite each fixture to share a sessionId so they group together.
    const sharedSession = 'ses_all_types';
    for (const f of fixtures) {
      const evt = { ...f.event, sessionId: sharedSession } as AgentEvent;
      const res = await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: evt,
      });
      expect(res.statusCode, `ingest ${f.filename}`).toBe(201);
    }

    const list = await app.inject({
      method: 'GET',
      url: `/v1/sessions/${sharedSession}/events`,
    });
    expect(list.statusCode).toBe(200);
    const body = list.json() as { count: number; events: AgentEvent[] };
    expect(body.count).toBe(12);
    expect(body.events.map((e) => e.eventType).sort()).toEqual(
      fixtures.map((f) => f.event.eventType).sort(),
    );
    await app.close();
  });
});

describe('idempotency — exact duplicate returns 200, not 201', () => {
  it('re-posting the same fixture is idempotent', async () => {
    const app = await buildApp();
    const event = fixtures[0]!.event;
    const first = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: event,
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: event,
    });
    expect(second.statusCode).toBe(200);
    const body = second.json() as { status: string };
    expect(body.status).toBe('duplicate');

    // Store has exactly one event for this session.
    const list = await app.inject({
      method: 'GET',
      url: `/v1/sessions/${event.sessionId}/events`,
    });
    expect((list.json() as { count: number }).count).toBe(1);
    await app.close();
  });

  it('idempotency is checked BEFORE sequence regression (true duplicate is still idempotent even if sequence is below high-water)', async () => {
    const app = await buildApp();
    const baseEvent = fixtures[0]!.event;
    const session = 'ses_idempotency_first';
    // Ingest seq=5 (sets high-water=5).
    const firstEvent = { ...baseEvent, eventId: 'evt_high', sequence: 5, sessionId: session };
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: firstEvent,
    });
    // Re-post the SAME event (eventId=evt_high, sequence=5).
    // sequence=5 is NOT below high-water (it equals), so this also passes regression.
    const dup = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: firstEvent,
    });
    expect(dup.statusCode).toBe(200);
    expect((dup.json() as { status: string }).status).toBe('duplicate');
    await app.close();
  });

  it('a DIFFERENT event with old sequence is rejected as regression (not idempotent)', async () => {
    const app = await buildApp();
    const baseEvent = fixtures[0]!.event;
    const session = 'ses_regression_test';
    // Ingest seq=5 first.
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...baseEvent, eventId: 'evt_high', sequence: 5, sessionId: session },
    });
    // Now try a DIFFERENT eventId with seq=3 (below high-water 5).
    const res = await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: { ...baseEvent, eventId: 'evt_low', sequence: 3, sessionId: session },
    });
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('sequence_regression');
    await app.close();
  });
});

describe('ordering — events returned in sequence order', () => {
  it('preserves sequence order across all 12 fixture event types', async () => {
    const app = await buildApp();
    const session = 'ses_ordering';
    // Ingest fixtures in their fixture order (sequence 1..12).
    for (const f of fixtures) {
      const evt = { ...f.event, sessionId: session } as AgentEvent;
      await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: evt,
      });
    }
    const list = await app.inject({
      method: 'GET',
      url: `/v1/sessions/${session}/events`,
    });
    const body = list.json() as { events: AgentEvent[] };
    const sequences = body.events.map((e) => e.sequence);
    const sorted = [...sequences].sort((a, b) => a - b);
    expect(sequences).toEqual(sorted);
    await app.close();
  });
});

describe('realtime — every event type is broadcast to WS subscribers', () => {
  it('subscribers receive an event frame for every fixture event type', async () => {
    const app = await buildApp();
    const session = 'ses_realtime';

    // Use the in-process eventStore directly — Fastify inject doesn't easily
    // upgrade to WS in tests. Subscribe via the EventEmitter API.
    const received: AgentEvent[] = [];
    const onEvent = (e: AgentEvent) => {
      if (e.sessionId === session) received.push(e);
    };
    eventStore.on('event', onEvent);

    // Ingest every fixture, rewriting sessionId.
    for (const f of fixtures) {
      const evt = { ...f.event, sessionId: session } as AgentEvent;
      const res = await app.inject({
        method: 'POST',
        url: '/v1/bridge/events',
        payload: evt,
      });
      expect(res.statusCode).toBe(201);
    }

    expect(received).toHaveLength(12);
    expect(received.map((e) => e.eventType).sort()).toEqual(
      fixtures.map((f) => f.event.eventType).sort(),
    );

    eventStore.off('event', onEvent);
    await app.close();
  });
});
