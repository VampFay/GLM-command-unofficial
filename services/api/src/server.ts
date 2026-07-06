/**
 * GLM Command API — entrypoint.
 *
 * Wires Fastify plugins, routes, and the WebSocket server. Exits cleanly on
 * SIGINT/SIGTERM.
 *
 * Phase 0.5: in-memory event store, HTTP ingestion, WS streaming. No DB yet.
 */

import 'dotenv/config';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import jwt from '@fastify/jwt';
import pino from 'pino';

import { healthRoutes } from './routes/health.js';
import { bridgeRoutes } from './routes/bridge.js';
import { sessionRoutes } from './routes/sessions.js';
import { registerRealtimeHandlers } from './ws/realtime.js';
import { config } from './config.js';
import { providerRegistry } from './providers/registry.js';

async function buildServer(): Promise<FastifyInstance> {
  const loggerOpts: pino.LoggerOptions = {
    level: config.logLevel,
    base: { service: 'glm-command-api' },
  };
  if (config.nodeEnv === 'development' && process.env.PINO_PRETTY !== '0') {
    loggerOpts.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss' },
    };
  }
  const logger = pino(loggerOpts);

  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
    trustProxy: true,
    bodyLimit: 1_048_576,
  });

  await app.register(cors, {
    origin: config.nodeEnv === 'production' ? false : true,
    credentials: true,
  });

  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { expiresIn: config.jwtAccessTtl },
  });

  await app.register(websocket, {
    options: {
      maxPayload: 1_048_576,
    },
  });

  app.decorate('providerRegistry', providerRegistry);

  await app.register(healthRoutes);
  await app.register(bridgeRoutes, { prefix: '/v1/bridge' });
  await app.register(sessionRoutes, { prefix: '/v1/sessions' });

  await app.register(registerRealtimeHandlers);

  return app;
}

async function main() {
  const app = await buildServer();

  try {
    await app.listen({ port: config.port, host: config.host });
    app.log.info(
      {
        port: config.port,
        env: config.nodeEnv,
        providers: providerRegistry.list().map((p) => p.kind),
      },
      'GLM Command API listening',
    );
  } catch (err) {
    app.log.error(err, 'Failed to start');
    process.exit(1);
  }

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down');
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main();
