/**
 * Session routes.
 *
 *   GET /v1/sessions                        — list derived session summaries (paginated)
 *   GET /v1/sessions/:sessionId             — derived summary for one session
 *   GET /v1/sessions/:sessionId/events      — events for a session (paginated, afterSequence)
 */

import type { FastifyPluginAsync } from 'fastify';
import { eventStore } from '../store/index.js';
import { deriveSessionSummary } from '../store/session-summary.js';

const DEFAULT_SESSION_LIMIT = 50;
const MAX_SESSION_LIMIT = 200;
const DEFAULT_EVENT_LIMIT = 200;
const MAX_EVENT_LIMIT = 1000;

export const sessionRoutes: FastifyPluginAsync = async (app) => {
  // List all sessions, sorted by updatedAt descending (paginated).
  app.get<{
    Querystring: { limit?: string; offset?: string };
  }>('/', async (req, reply) => {
    const limit = parseLimit(req.query.limit, DEFAULT_SESSION_LIMIT, MAX_SESSION_LIMIT);
    const offset = parseOffset(req.query.offset);
    if (limit === null || offset === null) {
      return reply.code(400).send({
        error: 'invalid_pagination',
        message: 'limit must be 1–200 and offset must be ≥ 0',
      });
    }
    const { summaries, totalCount } = await eventStore.listSessionSummariesPaginated({
      limit,
      offset,
    });
    return reply.code(200).send({
      count: summaries.length,
      totalCount,
      limit,
      offset,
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

  // Events for a session, ordered by sequence (paginated).
  app.get<{
    Params: { sessionId: string };
    Querystring: { limit?: string; offset?: string; afterSequence?: string };
  }>('/:sessionId/events', async (req, reply) => {
    const { sessionId } = req.params;
    if (!sessionId || sessionId.trim() === '') {
      return reply.code(400).send({
        error: 'invalid_session_id',
        message: 'sessionId must be a non-empty string',
      });
    }
    const limit = parseLimit(req.query.limit, DEFAULT_EVENT_LIMIT, MAX_EVENT_LIMIT);
    const offset = parseOffset(req.query.offset);
    if (limit === null || offset === null) {
      return reply.code(400).send({
        error: 'invalid_pagination',
        message: 'limit must be 1–1000 and offset must be ≥ 0',
      });
    }
    const afterSequence = parseAfterSequence(req.query.afterSequence);

    const { events, totalCount } = await eventStore.listBySessionPaginated(sessionId, {
      afterSequence: afterSequence ?? undefined,
      limit,
      offset,
    });
    return reply.code(200).send({
      sessionId,
      count: events.length,
      totalCount,
      limit,
      offset,
      ...(afterSequence !== null ? { afterSequence } : {}),
      events,
    });
  });
};

// ─── Helpers ─────────────────────────────────────────────────

function parseLimit(raw: string | undefined, defaultVal: number, maxVal: number): number | null {
  if (raw === undefined || raw === '') return defaultVal;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n < 1 || n > maxVal) return null;
  return n;
}

function parseOffset(raw: string | undefined): number | null {
  if (raw === undefined || raw === '') return 0;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n < 0) return null;
  return n;
}

function parseAfterSequence(raw: string | undefined): number | null {
  if (raw === undefined || raw === '') return null;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n < 0) return null;
  return n;
}
