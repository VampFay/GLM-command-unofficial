/**
 * Realtime WebSocket handlers. Phase 4 stubs.
 *
 *   /ws/bridge  — Bridge → API ingestion (authenticated with bridge token)
 *   /ws/mobile  — API → Mobile event stream (authenticated with user JWT)
 */

import type { FastifyPluginAsync } from 'fastify';

export const registerRealtimeHandlers: FastifyPluginAsync = async (app) => {
  app.get('/ws/bridge', { websocket: true }, async (socket) => {
    try {
      socket.send(
        JSON.stringify({
          type: 'error',
          code: 'not_implemented',
          message: 'Bridge ingestion WebSocket lands in Phase 4.',
        }),
      );
    } catch {
      // socket may have closed
    }
    socket.close(1011, 'not implemented');
  });

  app.get('/ws/mobile', { websocket: true }, async (socket) => {
    try {
      socket.send(
        JSON.stringify({
          type: 'error',
          code: 'not_implemented',
          message: 'Mobile event stream WebSocket lands in Phase 4.',
        }),
      );
    } catch {
      // socket may have closed
    }
    socket.close(1011, 'not implemented');
  });
};
