/**
 * Bridge routes — Phase 3/4. Stub.
 */

import type { FastifyPluginAsync } from 'fastify';

export const bridgeRoutes: FastifyPluginAsync = async (app) => {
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
