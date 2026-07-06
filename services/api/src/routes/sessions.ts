/**
 * Session routes.
 *
 *   GET /v1/sessions/:sessionId/events   — list events for a session, ordered by sequence
 *
 * Phase 5 will add: GET /v1/sessions (list), GET /v1/sessions/:id (detail),
 * POST /v1/sessions/:id/message, etc. Phase 0.5 only needs the events list
 * for the mobile Command screen.
 */

import type { FastifyPluginAsync } from 'fastify';
import { eventStore } from '../store/event-store.js';

export const sessionRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { sessionId: string } }>('/:sessionId/events', async (req, reply) => {
    const { sessionId } = req.params;
    if (!sessionId || sessionId.trim() === '') {
      return reply.code(400).send({
        error: 'invalid_session_id',
        message: 'sessionId must be a non-empty string',
      });
    }
    const events = eventStore.listBySession(sessionId);
    return reply.code(200).send({
      sessionId,
      count: events.length,
      events,
    });
  });

  // ─── Phase 5 stubs below ───────────────────────────────────

  app.get('/', async (_req, reply) => {
    return reply.code(501).send({
      error: 'not_implemented',
      message: 'Session listing lands in Phase 5.',
    });
  });

  app.get('/:id', async (_req, reply) => {
    return reply.code(501).send({
      error: 'not_implemented',
      message: 'Session detail lands in Phase 5.',
    });
  });
};
