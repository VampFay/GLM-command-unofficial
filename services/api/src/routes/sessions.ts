/**
 * Session routes.
 *
 *   GET /v1/sessions                        — list derived session summaries
 *   GET /v1/sessions/:sessionId             — derived summary for one session
 *   GET /v1/sessions/:sessionId/events      — events for a session, ordered by sequence
 */

import type { FastifyPluginAsync } from 'fastify';
import { eventStore } from '../store/index.js';
import { deriveAllSessionSummaries, deriveSessionSummary } from '../store/session-summary.js';

export const sessionRoutes: FastifyPluginAsync = async (app) => {
  // List all sessions, sorted by updatedAt descending.
  app.get('/', async (_req, reply) => {
    const summaries = deriveAllSessionSummaries(await eventStore.listAllSessions());
    return reply.code(200).send({
      count: summaries.length,
      sessions: summaries,
    });
  });

  // Detail (summary) for one session.
  app.get<{ Params: { sessionId: string } }>('/:sessionId', async (req, reply) => {
    const { sessionId } = req.params;
    if (!sessionId || sessionId.trim() === '') {
      return reply.code(400).send({
        error: 'invalid_session_id',
        message: 'sessionId must be a non-empty string',
      });
    }
    const events = await eventStore.listBySession(sessionId);
    const summary = deriveSessionSummary(events);
    if (!summary) {
      return reply.code(404).send({
        error: 'session_not_found',
        message: `no events found for session '${sessionId}'`,
      });
    }
    return reply.code(200).send(summary);
  });

  // Events for a session, ordered by sequence.
  app.get<{ Params: { sessionId: string } }>('/:sessionId/events', async (req, reply) => {
    const { sessionId } = req.params;
    if (!sessionId || sessionId.trim() === '') {
      return reply.code(400).send({
        error: 'invalid_session_id',
        message: 'sessionId must be a non-empty string',
      });
    }
    const events = await eventStore.listBySession(sessionId);
    return reply.code(200).send({
      sessionId,
      count: events.length,
      events,
    });
  });
};
