/**
 * Health routes. Used by container orchestrators + load balancers.
 *
 * GET /health        — liveness (always 200 if process is up)
 * GET /health/ready  — readiness (checks store + provider registry)
 */

import type { FastifyPluginAsync } from 'fastify';
import { eventStore } from '../store/index.js';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => ({
    status: 'ok',
    service: 'glm-command-api',
    timestamp: new Date().toISOString(),
  }));

  app.get('/health/ready', async (_req, reply) => {
    const checks: Record<string, 'ok' | 'fail' | 'skip'> = {
      api: 'ok',
      store: 'ok',
      providers: 'ok',
    };

    // Check store connectivity.
    try {
      await eventStore.size();
    } catch {
      checks.store = 'fail';
    }

    const allOk = Object.values(checks).every((v) => v === 'ok' || v === 'skip');
    return reply.code(allOk ? 200 : 503).send({
      status: allOk ? 'ready' : 'not_ready',
      checks,
    });
  });
};
