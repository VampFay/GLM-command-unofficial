/**
 * Z.ai provider routes.
 *
 *   POST /v1/providers/zai/chat
 *     — send messages to GLM-5.2 via Z.ai, creating a GLM Command session
 *       with the full event lifecycle (session_started → agent_message →
 *       session_completed/session_failed).
 *
 * The Z.ai response is emitted as an `agent_message` event in the existing
 * event pipeline. Mobile sees it like any other agent session.
 *
 * Safety:
 *   - Requires ZAI_API_KEY. Returns 503 if not configured.
 *   - API key never sent to mobile or logged.
 *   - No Web Chat sync, no cookies, no private endpoints.
 *   - See docs/ZAI_CAPABILITY_MATRIX.md.
 */

import type { FastifyPluginAsync } from 'fastify';
import type { ChatMessage } from '@glm-command/protocol';
import { config } from '../config.js';
import { providerRegistry } from '../providers/registry.js';
import { eventStore } from '../store/index.js';
import type { ZaiProvider } from '../providers/zai/adapter.js';
import { ZaiConfigError } from '../providers/zai/http-client.js';

const MAX_MESSAGES = 100;
const MAX_CONTENT_LENGTH = 32_000; // per message

interface ChatRequestBody {
  sessionId?: string;
  messages?: unknown;
  stream?: boolean;
  model?: string;
}

export const zaiProviderRoutes: FastifyPluginAsync = async (app) => {
  app.post('/chat', async (req, reply) => {
    // 1. Check that the Z.ai provider is configured.
    const provider = providerRegistry.get('zai') as ZaiProvider | undefined;
    if (!provider) {
      return reply.code(503).send({
        error: 'provider_not_configured',
        message:
          'Z.ai provider is not configured. Set ZAI_API_KEY in the API environment to enable GLM chat.',
      });
    }

    // 2. Validate the request body.
    const body = req.body as ChatRequestBody;
    const validation = validateChatBody(body);
    if (!validation.ok) {
      return reply.code(400).send({
        error: validation.code,
        message: validation.message,
      });
    }

    const { messages, sessionId, stream, model } = validation.value!;

    // 3. Create or reuse a session.
    const sid = sessionId ?? `zai_${crypto.randomUUID()}`;
    const bridgeId = 'zai-provider';
    const isNewSession = sessionId === undefined;

    try {
      // 4. Emit session lifecycle events.
      if (isNewSession) {
        await eventStore.ingest({
          eventId: `evt_${crypto.randomUUID()}`,
          sequence: 1,
          sessionId: sid,
          bridgeId,
          timestamp: new Date().toISOString(),
          protocolVersion: '0.1.0',
          eventType: 'session_started',
          payload: {
            provider: 'zai',
            model: model ?? config.zaiDefaultModel,
            projectId: 'zai-chat',
            title: `GLM chat: ${messages[messages.length - 1]!.content.slice(0, 60)}`,
            initialPlan: [],
          },
        });
      }

      // Determine the next sequence number for the session.
      const existingEvents = await eventStore.listBySession(sid);
      let nextSeq =
        existingEvents.length > 0 ? Math.max(...existingEvents.map((e) => e.sequence)) + 1 : 1;

      // Emit session_status_changed (running) for new sessions.
      if (isNewSession) {
        await eventStore.ingest({
          eventId: `evt_${crypto.randomUUID()}`,
          sequence: nextSeq++,
          sessionId: sid,
          bridgeId,
          timestamp: new Date().toISOString(),
          protocolVersion: '0.1.0',
          eventType: 'session_status_changed',
          payload: {
            from: 'pending',
            to: 'running',
            reason: 'Calling Z.ai GLM-5.2',
          },
        });
      }

      // Emit current_action_changed.
      await eventStore.ingest({
        eventId: `evt_${crypto.randomUUID()}`,
        sequence: nextSeq++,
        sessionId: sid,
        bridgeId,
        timestamp: new Date().toISOString(),
        protocolVersion: '0.1.0',
        eventType: 'current_action_changed',
        payload: {
          action: 'Calling Z.ai GLM-5.2',
          detail: null,
        },
      });

      // 5. Call Z.ai.
      const useStream = stream ?? config.zaiStreamingEnabled;
      let responseContent: string;
      let providerRequestId: string | undefined;
      let usage:
        { promptTokens: number; completionTokens: number; totalTokens: number } | undefined;

      if (useStream) {
        // Stream + buffer server-side. Emit one final agent_message.
        let accumulated = '';
        for await (const chunk of provider.chatStream({
          model: model ?? config.zaiDefaultModel,
          messages,
          stream: true,
        })) {
          accumulated += chunk.delta;
        }
        responseContent = accumulated;
      } else {
        const result = await provider.chat({
          model: model ?? config.zaiDefaultModel,
          messages,
          stream: false,
        });
        responseContent = result.content;
        usage = result.usage;
      }

      // 6. Emit agent_message with the response.
      await eventStore.ingest({
        eventId: `evt_${crypto.randomUUID()}`,
        sequence: nextSeq++,
        sessionId: sid,
        bridgeId,
        timestamp: new Date().toISOString(),
        protocolVersion: '0.1.0',
        eventType: 'agent_message',
        payload: {
          role: 'agent',
          content: responseContent,
          decisionId: null,
        },
      });

      // 7. Emit session_completed.
      await eventStore.ingest({
        eventId: `evt_${crypto.randomUUID()}`,
        sequence: nextSeq++,
        sessionId: sid,
        bridgeId,
        timestamp: new Date().toISOString(),
        protocolVersion: '0.1.0',
        eventType: 'session_completed',
        payload: {
          summary: 'GLM response received.',
          filesModified: 0,
          filesCreated: 0,
          filesDeleted: 0,
          testsPassed: null,
          testsFailed: null,
          durationMs: 0,
        },
      });

      // 8. Return the session info.
      const finalEvents = await eventStore.listBySession(sid);
      return reply.code(200).send({
        sessionId: sid,
        status: 'completed',
        finalMessage: responseContent,
        eventCount: finalEvents.length,
        provider: {
          name: 'zai',
          model: model ?? config.zaiDefaultModel,
          streaming: useStream,
          requestId: providerRequestId,
          usage,
        },
      });
    } catch (e) {
      // Emit session_failed if this was a new session.
      const errorMessage = e instanceof Error ? e.message : String(e);
      // Sanitize — never include API key or auth header.
      const safeMessage = errorMessage.replace(/Bearer\s+[^\s]+/gi, 'Bearer ***');

      if (isNewSession) {
        const existingEvents = await eventStore.listBySession(sid);
        const nextSeq =
          existingEvents.length > 0 ? Math.max(...existingEvents.map((e) => e.sequence)) + 1 : 1;
        await eventStore.ingest({
          eventId: `evt_${crypto.randomUUID()}`,
          sequence: nextSeq,
          sessionId: sid,
          bridgeId,
          timestamp: new Date().toISOString(),
          protocolVersion: '0.1.0',
          eventType: 'session_failed',
          payload: {
            error: {
              code: e instanceof ZaiConfigError ? 'E_CONFIG' : 'E_PROVIDER',
              message: safeMessage,
              detail: null,
            },
            partial: {
              filesModified: 0,
              commandsExecuted: 0,
            },
          },
        });
      }

      const status = e instanceof ZaiConfigError ? 503 : 502;
      return reply.code(status).send({
        error: e instanceof ZaiConfigError ? 'provider_not_configured' : 'provider_error',
        message: safeMessage,
        sessionId: sid,
      });
    }
  });
};

// ─── Validation ──────────────────────────────────────────────

interface ValidationResult {
  ok: boolean;
  code?: string;
  message?: string;
  value?: { messages: ChatMessage[]; sessionId?: string; stream: boolean; model?: string };
}

function validateChatBody(body: unknown): ValidationResult {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, code: 'invalid_body', message: 'request body must be an object' };
  }
  const obj = body as ChatRequestBody;

  // messages
  if (!Array.isArray(obj.messages)) {
    return { ok: false, code: 'invalid_messages', message: 'messages must be an array' };
  }
  if (obj.messages.length === 0) {
    return { ok: false, code: 'empty_messages', message: 'messages must not be empty' };
  }
  if (obj.messages.length > MAX_MESSAGES) {
    return {
      ok: false,
      code: 'too_many_messages',
      message: `messages must have ≤ ${MAX_MESSAGES} entries (got ${obj.messages.length})`,
    };
  }

  const messages: ChatMessage[] = [];
  let hasUserMessage = false;
  for (let i = 0; i < obj.messages.length; i++) {
    const m = obj.messages[i] as unknown;
    if (typeof m !== 'object' || m === null) {
      return { ok: false, code: 'invalid_message', message: `messages[${i}] must be an object` };
    }
    const msg = m as { role?: unknown; content?: unknown };
    if (
      msg.role !== 'system' &&
      msg.role !== 'user' &&
      msg.role !== 'assistant' &&
      msg.role !== 'tool'
    ) {
      return {
        ok: false,
        code: 'invalid_role',
        message: `messages[${i}].role must be one of: system, user, assistant, tool`,
      };
    }
    if (typeof msg.content !== 'string') {
      return {
        ok: false,
        code: 'invalid_content',
        message: `messages[${i}].content must be a string`,
      };
    }
    if (msg.content.trim() === '') {
      return {
        ok: false,
        code: 'empty_content',
        message: `messages[${i}].content must not be empty`,
      };
    }
    if (msg.content.length > MAX_CONTENT_LENGTH) {
      return {
        ok: false,
        code: 'content_too_long',
        message: `messages[${i}].content must be ≤ ${MAX_CONTENT_LENGTH} chars`,
      };
    }
    if (msg.role === 'user') hasUserMessage = true;
    messages.push({ role: msg.role, content: msg.content });
  }

  if (!hasUserMessage) {
    return {
      ok: false,
      code: 'no_user_message',
      message: 'at least one message with role "user" is required',
    };
  }

  // sessionId (optional)
  let sessionId: string | undefined;
  if (obj.sessionId !== undefined) {
    if (typeof obj.sessionId !== 'string' || obj.sessionId.trim() === '') {
      return {
        ok: false,
        code: 'invalid_session_id',
        message: 'sessionId must be a non-empty string',
      };
    }
    sessionId = obj.sessionId;
  }

  // stream (optional, defaults from config)
  const stream = obj.stream ?? config.zaiStreamingEnabled;

  // model (optional)
  let model: string | undefined;
  if (obj.model !== undefined) {
    if (typeof obj.model !== 'string' || obj.model.trim() === '') {
      return { ok: false, code: 'invalid_model', message: 'model must be a non-empty string' };
    }
    model = obj.model;
  }

  return { ok: true, value: { messages, sessionId, stream, model } };
}
