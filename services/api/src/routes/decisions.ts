/**
 * Decision response routes.
 *
 *   POST /v1/sessions/:sessionId/decisions/:decisionId/responses
 *     — record a user's response to a decision
 *   GET  /v1/sessions/:sessionId/decisions/:decisionId/responses
 *     — list responses for a decision
 *   GET  /v1/bridge/sessions/:sessionId/decision-responses
 *     — Bridge polls all decision responses for a session (read-only)
 *
 * Safety:
 *   - Responses are typed (option_selected | rejected | free_text).
 *   - selectedOptionId must match an option from the original decision.
 *   - freeText is bounded (≤ 4000 chars).
 *   - No raw shell commands are ever accepted or stored.
 *   - The decision must exist in the session's event log.
 */

import type { FastifyPluginAsync } from 'fastify';
import {
  findDecisionInEvents,
  validateDecisionResponseInput,
  validateSelectedOptionId,
} from '../store/decision-response.js';
import { decisionResponseStore, eventStore } from '../store/index.js';

interface DecisionParams {
  sessionId: string;
  decisionId: string;
}

export const decisionRoutes: FastifyPluginAsync = async (app) => {
  // POST — record a decision response
  app.post<{ Params: DecisionParams }>(
    '/:sessionId/decisions/:decisionId/responses',
    async (req, reply) => {
      const { sessionId, decisionId } = req.params;
      if (!sessionId || !decisionId) {
        return reply.code(400).send({
          error: 'invalid_params',
          message: 'sessionId and decisionId are required',
        });
      }

      // 1. Validate the request body.
      const parsed = validateDecisionResponseInput(req.body);
      if (!parsed.ok) {
        return reply.code(400).send({
          error: parsed.code,
          message: parsed.message,
        });
      }
      const input = parsed.value;

      // 2. Confirm the decision exists in the session's event log.
      const events = await eventStore.listBySession(sessionId);
      const decision = findDecisionInEvents(events, decisionId);
      if (!decision) {
        return reply.code(404).send({
          error: 'decision_not_found',
          message: `no decision_required event with decisionId '${decisionId}' found in session '${sessionId}'`,
        });
      }

      // 3. If option_selected, validate the selectedOptionId against the
      //    options defined in the original decision.
      if (input.responseType === 'option_selected' && input.selectedOptionId) {
        const optionCheck = validateSelectedOptionId(decision.optionIds, input.selectedOptionId);
        if (!optionCheck.ok) {
          return reply.code(400).send({
            error: optionCheck.code,
            message: optionCheck.message,
          });
        }
      }

      // 4. Record the response (one-response-per-decision enforced by store).
      const result = await decisionResponseStore.record({
        sessionId,
        decisionId,
        bridgeId: decision.bridgeId,
        responseType: input.responseType,
        selectedOptionId: input.selectedOptionId ?? null,
        freeText: input.freeText ?? null,
        createdByDevice: input.createdByDevice ?? null,
      });

      if (!result.created) {
        return reply.code(409).send({
          error: 'response_already_recorded',
          message: 'a response has already been recorded for this decision',
          response: result.response,
        });
      }

      return reply.code(201).send(result.response);
    },
  );

  // GET — list responses for a decision
  app.get<{ Params: DecisionParams }>(
    '/:sessionId/decisions/:decisionId/responses',
    async (req, reply) => {
      const { sessionId, decisionId } = req.params;
      if (!sessionId || !decisionId) {
        return reply.code(400).send({
          error: 'invalid_params',
          message: 'sessionId and decisionId are required',
        });
      }
      const responses = await decisionResponseStore.listByDecision(sessionId, decisionId);
      return reply.code(200).send({
        sessionId,
        decisionId,
        count: responses.length,
        responses,
      });
    },
  );
};

/**
 * Bridge poll endpoint — read-only. Returns all decision responses for a
 * session so the Bridge can learn what the user decided.
 *
 * Registered under /v1/bridge in server.ts.
 */
export const bridgeDecisionRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId/decision-responses',
    async (req, reply) => {
      const { sessionId } = req.params;
      if (!sessionId) {
        return reply.code(400).send({
          error: 'invalid_session_id',
          message: 'sessionId is required',
        });
      }
      const responses = await decisionResponseStore.listBySession(sessionId);
      return reply.code(200).send({
        sessionId,
        count: responses.length,
        responses,
      });
    },
  );
};
