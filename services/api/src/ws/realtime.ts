/**
 * Realtime WebSocket handlers.
 *
 *   WS /v1/sessions/:sessionId/stream
 *     — subscribes the mobile client to events + decision responses for the
 *       given session. On connect, sends stream_open + history, then streams
 *       new events as they're ingested and decision_response frames as they
 *       are recorded.
 *
 *   WS /ws/health
 *     — minimal ping/pong endpoint for connectivity checks.
 *
 * Frame types:
 *   - { type: 'stream_open', sessionId, timestamp }
 *   - { type: 'history', sessionId, count, events: AgentEvent[] }
 *   - { type: 'event', sessionId, event: AgentEvent }
 *   - { type: 'decision_response', sessionId, decisionId, response: DecisionResponse }
 */

import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from '@fastify/websocket';
import type { AgentEvent } from '@glm-command/protocol';
import { decisionResponseStore, eventStore } from '../store/index.js';
import type { DecisionResponse } from '../store/decision-response.js';

interface SessionStreamParams {
  sessionId: string;
}

export const registerRealtimeHandlers: FastifyPluginAsync = async (app) => {
  app.get<{ Params: SessionStreamParams }>(
    '/v1/sessions/:sessionId/stream',
    { websocket: true },
    async (socket, req) => {
      const { sessionId } = req.params;

      // 1. Send an initial "hello" frame so the client knows the stream is live.
      send(socket, {
        type: 'stream_open',
        sessionId,
        timestamp: new Date().toISOString(),
      });

      // 2. Replay current event history (so reconnects don't lose state).
      const history = await eventStore.listBySession(sessionId);
      if (history.length > 0) {
        send(socket, {
          type: 'history',
          sessionId,
          count: history.length,
          events: history,
        });
      }

      // 3. Subscribe to future events for this session.
      const onEvent = (event: AgentEvent) => {
        if (event.sessionId === sessionId) {
          send(socket, { type: 'event', sessionId, event });
        }
      };
      eventStore.on('event', onEvent);

      // 4. Subscribe to decision responses for this session.
      const onResponse = (response: DecisionResponse) => {
        if (response.sessionId === sessionId) {
          send(socket, {
            type: 'decision_response',
            sessionId,
            decisionId: response.decisionId,
            response,
          });
        }
      };
      decisionResponseStore.on('response', onResponse);

      // 5. Cleanup on disconnect.
      const cleanup = () => {
        eventStore.off('event', onEvent);
        decisionResponseStore.off('response', onResponse);
      };
      socket.on('close', cleanup);
      socket.on('error', cleanup);
    },
  );

  // Connectivity-check endpoint. Responds to text messages with "pong".
  app.get('/ws/health', { websocket: true }, async (socket) => {
    socket.on('message', (data: Buffer) => {
      const text = data.toString();
      if (text === 'ping') {
        socket.send('pong');
      }
    });
  });
};

function send(socket: WebSocket, payload: unknown): void {
  try {
    socket.send(JSON.stringify(payload));
  } catch {
    // socket may have closed; the close handler will clean up the listener.
  }
}
