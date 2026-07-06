/**
 * Real Z.ai integration test — gated by RUN_ZAI_TESTS=1.
 *
 * This test calls the REAL Z.ai API. It is skipped by default to avoid
 * spending tokens or requiring a key in CI.
 *
 * To run:
 *   RUN_ZAI_TESTS=1 ZAI_API_KEY=... \
 *     pnpm --filter @glm-command/api test:zai
 *
 * The test sends a tiny prompt ("Say hello in 3 words") and verifies
 * that GLM Command session events are created. It does NOT test streaming
 * (to keep token usage minimal).
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { zaiProviderRoutes } from '../src/routes/zai-provider.js';
import { registerRealtimeHandlers } from '../src/ws/realtime.js';
import { eventStore } from '../src/store/index.js';
import { providerRegistry } from '../src/providers/registry.js';
import { ZaiProvider } from '../src/providers/zai/adapter.js';
import { config } from '../src/config.js';

const RUN = process.env.RUN_ZAI_TESTS === '1';
const maybeDescribe = RUN ? describe : describe.skip;

maybeDescribe('Z.ai real integration test', () => {
  beforeAll(() => {
    if (RUN) {
      // Register a ZaiProvider with the real API key + base URL.
      providerRegistry.register(
        new ZaiProvider({
          apiKey: process.env.ZAI_API_KEY ?? config.zaiApiKey ?? '',
          baseUrl: process.env.ZAI_BASE_URL ?? config.zaiApiBaseUrl,
          defaultModel: process.env.ZAI_MODEL ?? config.zaiDefaultModel,
          timeoutMs: 30_000,
        }),
      );
    }
  });

  it('sends a tiny prompt and creates session events', async () => {
    if (!RUN) return;

    const app = Fastify();
    await app.register(cors, {});
    await app.register(websocket, {});
    await app.register(zaiProviderRoutes, { prefix: '/v1/providers/zai' });
    await app.register(registerRealtimeHandlers);

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/v1/providers/zai/chat',
        payload: {
          messages: [{ role: 'user', content: 'Say hello in 3 words.' }],
          stream: false,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json() as {
        sessionId: string;
        status: string;
        finalMessage: string;
        eventCount: number;
      };
      expect(body.status).toBe('completed');
      expect(body.finalMessage).toBeTruthy();
      expect(body.finalMessage.length).toBeGreaterThan(0);
      expect(body.eventCount).toBeGreaterThanOrEqual(5);

      // Verify events.
      const events = await eventStore.listBySession(body.sessionId);
      const types = events.map((e) => e.eventType);
      expect(types).toContain('session_started');
      expect(types).toContain('agent_message');
      expect(types).toContain('session_completed');

      // Verify the API key was NOT leaked into the event log.
      for (const e of events) {
        const json = JSON.stringify(e);
        expect(json).not.toContain(process.env.ZAI_API_KEY ?? 'NO_KEY');
      }
    } finally {
      await app.close();
    }
  }, 60_000); // 60s timeout for real API call
});

// Always-run sanity check: documents the gating behavior.
describe('Z.ai integration test gating', () => {
  it('skips real tests when RUN_ZAI_TESTS!=1', () => {
    expect(RUN).toBe(process.env.RUN_ZAI_TESTS === '1');
  });
});
