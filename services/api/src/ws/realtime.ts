/**
 * Realtime WebSocket handlers.
 *
 *   WS /v1/sessions/:sessionId/stream
 *     — subscribes the mobile client to events for the given session.
 *     On connect, immediately sends the session's current event history
 *     (so a reconnecting client doesn't miss prior events), then streams
 *     new events as they're ingested.
 *
 *   WS /ws/health
 *     — minimal ping/pong endpoint for connectivity checks.
 */

import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from '@fastify/websocket';
import type { AgentEvent } from '@glm-command/protocol';
import { eventStore } from '../store/index.js';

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

      // 2. Replay current history (so reconnects don't lose state).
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

      // 4. Cleanup on disconnect.
      socket.on('close', () => {
        eventStore.off('event', onEvent);
      });
      socket.on('error', () => {
        eventStore.off('event', onEvent);
      });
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
