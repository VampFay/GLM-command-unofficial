/**
 * Tests for decision response endpoints.
 *
 * Covers:
 *   - accepting valid option selection
 *   - accepting valid rejection
 *   - accepting valid free-text response
 *   - rejecting response for missing decision
 *   - rejecting invalid responseType
 *   - rejecting option_selected without selectedOptionId
 *   - rejecting free_text without freeText
 *   - rejecting oversized freeText
 *   - rejecting invalid selectedOptionId (not in the decision's options)
 *   - one-response-per-decision behavior
 *   - listing responses by decision
 *   - bridge session decision response endpoint
 */

import { describe, it, expect, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { bridgeRoutes } from '../src/routes/bridge.js';
import { sessionRoutes } from '../src/routes/sessions.js';
import { bridgeDecisionRoutes, decisionRoutes } from '../src/routes/decisions.js';
import { registerRealtimeHandlers } from '../src/ws/realtime.js';
import { eventStore, decisionResponseStore } from '../src/store/index.js';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(cors, {});
  await app.register(websocket, {});
  await app.register(bridgeRoutes, { prefix: '/v1/bridge' });
  await app.register(bridgeDecisionRoutes, { prefix: '/v1/bridge' });
  await app.register(sessionRoutes, { prefix: '/v1/sessions' });
  await app.register(decisionRoutes, { prefix: '/v1/sessions' });
  await app.register(registerRealtimeHandlers);
  return app;
}

const base = {
  eventId: 'evt_x',
  sequence: 1,
  sessionId: 'ses_dec',
  bridgeId: 'brg_dec',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

function decisionRequiredEvent(overrides: Partial<AgentEvent> = {}): AgentEvent {
  return {
    ...base,
    eventId: 'evt_dec_1',
    sequence: 1,
    eventType: 'decision_required',
    payload: {
      decisionId: 'dec_001',
      kind: 'architecture_decision',
      priority: 'high',
      title: 'Breaking API change required',
      summary: 'Refactor requires changing validate_token signature.',
      options: [
        {
          id: 'A',
          label: 'Approve API change',
          description: 'Modify all 17 call sites.',
          recommended: true,
        },
        {
          id: 'B',
          label: 'Preserve current API',
          description: 'Add compatibility layer.',
          recommended: false,
        },
      ],
      attachments: [],
      deadline: null,
    },
    ...overrides,
  };
}

beforeEach(async () => {
  await eventStore.clear();
  await decisionResponseStore.clear();
});

describe('POST /v1/sessions/:sessionId/decisions/:decisionId/responses', () => {
  it('accepts a valid option_selected response', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'A' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as {
      responseId: string;
      responseType: string;
      selectedOptionId: string;
    };
    expect(body.responseType).toBe('option_selected');
    expect(body.selectedOptionId).toBe('A');
    expect(body.responseId).toMatch(/^resp_/);
    await app.close();
  });

  it('accepts a valid rejected response', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'rejected', freeText: 'Do not proceed.' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { responseType: string; freeText: string };
    expect(body.responseType).toBe('rejected');
    expect(body.freeText).toBe('Do not proceed.');
    await app.close();
  });

  it('accepts a valid free_text response', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: {
        responseType: 'free_text',
        freeText: 'Preserve backwards compatibility and continue.',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { responseType: string; freeText: string };
    expect(body.responseType).toBe('free_text');
    await app.close();
  });

  it('rejects response for a missing decision (404)', async () => {
    const app = await buildApp();
    // No decision_required event ingested.
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/does_not_exist/responses',
      payload: { responseType: 'rejected' },
    });
    expect(res.statusCode).toBe(404);
    expect((res.json() as { error: string }).error).toBe('decision_not_found');
    await app.close();
  });

  it('rejects invalid responseType', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'nonsense' },
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('invalid_response_type');
    await app.close();
  });

  it('rejects option_selected without selectedOptionId', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected' },
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('missing_selected_option_id');
    await app.close();
  });

  it('rejects free_text without freeText', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'free_text' },
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('missing_free_text');
    await app.close();
  });

  it('rejects oversized freeText (> 4000 chars)', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: {
        responseType: 'free_text',
        freeText: 'x'.repeat(4001),
      },
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('free_text_too_long');
    await app.close();
  });

  it('rejects selectedOptionId not in the decision options', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'Z' },
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('invalid_option_id');
    await app.close();
  });

  it('enforces one-response-per-decision (409 on duplicate)', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const first = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'A' },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'B' },
    });
    expect(second.statusCode).toBe(409);
    expect((second.json() as { error: string }).error).toBe('response_already_recorded');
    await app.close();
  });

  it('rejects non-object body', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      headers: { 'content-type': 'application/json' },
      payload: '"not-an-object"',
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('invalid_body');
    await app.close();
  });
});

describe('GET /v1/sessions/:sessionId/decisions/:decisionId/responses', () => {
  it('returns an empty list when no responses exist', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number; responses: unknown[] };
    expect(body.count).toBe(0);
    expect(body.responses).toEqual([]);
    await app.close();
  });

  it('returns the recorded response after POST', async () => {
    const app = await buildApp();
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent(),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'A' },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      count: number;
      responses: Array<{ responseType: string; selectedOptionId: string }>;
    };
    expect(body.count).toBe(1);
    expect(body.responses[0]!.responseType).toBe('option_selected');
    expect(body.responses[0]!.selectedOptionId).toBe('A');
    await app.close();
  });
});

describe('GET /v1/bridge/sessions/:sessionId/decision-responses', () => {
  it('returns all decision responses for a session (bridge poll)', async () => {
    const app = await buildApp();
    // Two decisions in the same session.
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: decisionRequiredEvent({ eventId: 'evt_d1' }),
    });
    const secondDecision: AgentEvent = {
      ...base,
      eventId: 'evt_d2',
      sequence: 2,
      eventType: 'decision_required',
      payload: {
        decisionId: 'dec_002',
        kind: 'architecture_decision',
        priority: 'medium',
        title: 'Second decision',
        summary: 'Another one.',
        options: [
          { id: 'X', label: 'X', description: null, recommended: false },
          { id: 'Y', label: 'Y', description: null, recommended: false },
        ],
        attachments: [],
        deadline: null,
      },
    };
    await app.inject({
      method: 'POST',
      url: '/v1/bridge/events',
      payload: secondDecision,
    });

    // Respond to both.
    await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_001/responses',
      payload: { responseType: 'option_selected', selectedOptionId: 'A' },
    });
    await app.inject({
      method: 'POST',
      url: '/v1/sessions/ses_dec/decisions/dec_002/responses',
      payload: { responseType: 'rejected' },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/v1/bridge/sessions/ses_dec/decision-responses',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      count: number;
      responses: Array<{ decisionId: string; responseType: string }>;
    };
    expect(body.count).toBe(2);
    const ids = body.responses.map((r) => r.decisionId).sort();
    expect(ids).toEqual(['dec_001', 'dec_002']);
    await app.close();
  });

  it('returns an empty list for a session with no responses', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/v1/bridge/sessions/ses_none/decision-responses',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { count: number };
    expect(body.count).toBe(0);
    await app.close();
  });
});
