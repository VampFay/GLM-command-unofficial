/**
 * Bridge routes.
 *
 *   POST /v1/bridge/events   — ingest a single AgentEvent from a Bridge
 *
 * Future phase will add: register, revoke, /me, and the WebSocket ingestion
 * endpoint. Phase 0.5 only needs the HTTP POST ingestion path.
 */

import type { FastifyPluginAsync } from 'fastify';
import { parseAgentEvent, PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { eventStore } from '../store/index.js';

export const bridgeRoutes: FastifyPluginAsync = async (app) => {
  app.post('/events', async (req, reply) => {
    const parsed = parseAgentEvent(req.body);
    if (!parsed.ok) {
      return reply.code(400).send({
        error: 'invalid_event',
        message: parsed.error,
      });
    }
    const event: AgentEvent = parsed.event;

    if (event.protocolVersion !== PROTOCOL_VERSION) {
      return reply.code(400).send({
        error: 'unsupported_protocol_version',
        message: `expected ${PROTOCOL_VERSION}, got ${event.protocolVersion}`,
      });
    }

    const result = await eventStore.ingest(event);

    if (result.rejected === 'sequence_regression') {
      return reply.code(409).send({
        error: 'sequence_regression',
        message: `event sequence ${event.sequence} is below the session high-water mark`,
        eventId: event.eventId,
        sessionId: event.sessionId,
      });
    }

    if (result.duplicate) {
      return reply.code(200).send({
        status: 'duplicate',
        eventId: event.eventId,
        message: 'event already ingested (idempotent)',
      });
    }

    return reply.code(201).send({
      status: 'created',
      eventId: event.eventId,
      sessionId: event.sessionId,
      sequence: event.sequence,
    });
  });

  // ─── Future work stubs below ───────────────────────────────────

  app.post('/register', async (_req, reply) => {
    return reply.code(501).send({
      error: 'not_implemented',
      message: 'Bridge registration lands in Phase 3. See docs/ARCHITECTURE.md.',
    });
  });

  app.post('/revoke/:id', async (_req, reply) => {
    return reply.code(501).send({
      error: 'not_implemented',
      message: 'Bridge revocation lands in Phase 3.',
    });
  });

  app.get('/me', async (_req, reply) => {
    return reply.code(501).send({
      error: 'not_implemented',
      message: 'Bridge listing lands in Phase 3.',
    });
  });
};
