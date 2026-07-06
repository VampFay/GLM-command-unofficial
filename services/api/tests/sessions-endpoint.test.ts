/**
 * Integration tests for GET /v1/sessions and GET /v1/sessions/:sessionId.
 *
 * Verifies the endpoints return derived summaries from the in-memory event
 * store, sorted correctly, with 404 for unknown sessions.
 */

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
  eventId: 'evt_x',
  sequence: 1,
  sessionId: 'ses_test',
  bridgeId: 'brg_test',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

function sessionStarted(sessionId: string, eventId: string, ts: string): AgentEvent {
  return {
    ...baseEvent,
    eventId,
    sequence: 1,
    sessionId,
    timestamp: ts,
    eventType: 'session_started',
    payload: {
      provider: 'simulated',
      model: 'glm-4.6',
      projectId: 'proj',
      title: 'Test',
      initialPlan: [],
    },
  };
}

function completedEvent(sessionId: string, eventId: string, seq: number, ts: string): AgentEvent {
  return {
    ...baseEvent,
    eventId,
    sequence: seq,
    sessionId,
    timestamp: ts,
    eventType: 'session_completed',
    payload: {
      summary: 'done',
      filesModified: 0,
      filesCreated: 0,
      filesDeleted: 0,
      testsPassed: null,
      testsFailed: null,
      durationMs: 100,
    },
  };
}

function failedEvent(sessionId: string, eventId: string, seq: number, ts: string): AgentEvent {
  return {
    ...baseEvent,
    eventId,
    sequence: seq,
    sessionId,
    timestamp: ts,
    eventType: 'session_failed',
    payload: {
      error: { code: 'E_X', message: 'failed', detail: null },
      partial: { filesModified: 0, commandsExecuted: 0 },
    },
  };
}

function cmdStarted(sessionId: string, eventId: string, seq: number, cmd: string): AgentEvent {
  return {
    ...baseEvent,
    eventId,
    sequence: seq,
    sessionId,
    eventType: 'command_started',
    payload: { commandId: `cmd_${seq}`, command: cmd, cwd: null },
  };
}

function cmdCompleted(
  sessionId: string,
  eventId: string,
  seq: number,
  exitCode: number | null,
): AgentEvent {
  return {
    ...baseEvent,
    eventId,
    sequence: seq,
    sessionId,
    eventType: 'command_completed',
    payload: {
      commandId: `cmd_${seq}`,
      exitCode,
      signal: null,
      durationMs: 500,
      stdoutPreview: null,
      stderrPreview: null,
    },
  };
}

beforeEach(async () => {
  await eventStore.clear();
});

describe('GET /v1/sessions', () => {
  it('returns an empty list when no events exist', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/v1/sessions' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; sessions: unknown[] };
    expect(body.count).toBe(0);
    expect(body.sessions).toEqual([]);
    await app.close();
  });

  it('returns derived summaries sorted by updatedAt descending', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_old', 'evt_1', '2026-01-01T00:00:00.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_new', 'evt_2', '2026-01-02T00:00:00.000Z'),
    });
    const res = await app.inject({ method: 'GET', url: '/v1/sessions' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      count: number;
      sessions: Array<{ sessionId: string; updatedAt: string }>;
    };
    expect(body.count).toBe(2);
    expect(body.sessions[0]!.sessionId).toBe('ses_new');
    expect(body.sessions[1]!.sessionId).toBe('ses_old');
    await app.close();
  });

  it('reflects completed and failed statuses', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_ok', 'evt_1', '2026-01-01T00:00:00.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: completedEvent('ses_ok', 'evt_2', 2, '2026-01-01T00:00:01.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_bad', 'evt_3', '2026-01-01T00:00:00.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: failedEvent('ses_bad', 'evt_4', 2, '2026-01-01T00:00:01.000Z'),
    });

    const res = await app.inject({ method: 'GET', url: '/v1/sessions' });
    const body = res.json() as {
      sessions: Array<{ sessionId: string; status: string; failureReason: string | null }>;
    };
    const ok = body.sessions.find((s) => s.sessionId === 'ses_ok')!;
    const bad = body.sessions.find((s) => s.sessionId === 'ses_bad')!;
    expect(ok.status).toBe('completed');
    expect(bad.status).toBe('failed');
    expect(bad.failureReason).toBe('failed');
    await app.close();
  });

  it('includes command and exitCode in the summary', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_cmd', 'evt_1', '2026-01-01T00:00:00.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: cmdStarted('ses_cmd', 'evt_2', 2, 'npm test'),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: cmdCompleted('ses_cmd', 'evt_3', 3, 0),
    });

    const res = await app.inject({ method: 'GET', url: '/v1/sessions' });
    const body = res.json() as {
      sessions: Array<{ command: string | null; exitCode: number | null }>;
    };
    expect(body.sessions[0]!.command).toBe('npm test');
    expect(body.sessions[0]!.exitCode).toBe(0);
    await app.close();
  });
});

describe('GET /v1/sessions/:sessionId', () => {
  it('returns 404 for an unknown session', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/v1/sessions/does-not-exist' });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('returns the derived summary for a known session', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: sessionStarted('ses_known', 'evt_1', '2026-01-01T00:00:00.000Z'),
    });
    const res = await app.inject({ method: 'GET', url: '/v1/sessions/ses_known' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { sessionId: string; status: string; eventCount: number };
    expect(body.sessionId).toBe('ses_known');
    expect(body.status).toBe('running');
    expect(body.eventCount).toBe(1);
    await app.close();
  });
});
