/**
 * Session routes — Phase 5/6. Stub.
 */

import type { FastifyPluginAsync } from 'fastify';

export const sessionRoutes: FastifyPluginAsync = async (app) => {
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
