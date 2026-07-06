/**
 * ZaiProvider — real Z.ai / GLM-5.2 provider adapter.
 *
 * Phase 8: implements `chat()` and `chatStream()` using the OpenAI-compatible
 * Chat Completions API at `ZAI_BASE_URL/chat/completions`.
 *
 * Safety:
 *   - API key is read from config only, never logged, never sent to mobile.
 *   - No Web Chat sync, no cookie auth, no private endpoints.
 *   - See docs/ZAI_CAPABILITY_MATRIX.md for the full capability audit.
 */

import type {
  AgentSession,
  ChatChunk,
  ChatRequest,
  ChatResponse,
  DecisionRequest,
  DecisionResponse,
  ProviderAdapter,
  ProviderAdapterCapabilities,
} from '@glm-command/protocol';
import { ProviderUnavailableError, UnsupportedCapabilityError } from '@glm-command/protocol';
import { config } from '../../config.js';
import { ZaiApiError, ZaiConfigError, ZaiHttpClient } from './http-client.js';

const ZAI_CAPABILITIES: ProviderAdapterCapabilities = {
  chat: true,
  conversationHistory: 'none',
  agentChat: false,
  agentAsyncResults: false,
  webChatSync: false,
  webSandboxAttachment: false,
  streaming: true,
  toolCalling: true, // supported by API, not exposed in Phase 8 route
  vision: false,
  fileInput: false,
  structuredOutput: true, // supported by API, not exposed in Phase 8 route
  sessionContinuation: 'none',
};

export interface ZaiProviderOptions {
  apiKey: string;
  baseUrl?: string;
  defaultModel?: string;
  timeoutMs?: number;
}

export class ZaiProvider implements ProviderAdapter {
  readonly kind = 'zai' as const;
  readonly displayName = 'Z.ai (GLM-5.2)';
  readonly capabilities = ZAI_CAPABILITIES;

  private readonly client: ZaiHttpClient;
  private readonly defaultModel: string;

  constructor(opts: ZaiProviderOptions) {
    if (!opts.apiKey || opts.apiKey.trim() === '') {
      throw new ZaiConfigError('ZAI_API_KEY is not set. Configure it in .env or the environment.');
    }
    this.client = new ZaiHttpClient({
      apiKey: opts.apiKey,
      baseUrl: opts.baseUrl ?? config.zaiApiBaseUrl,
      timeoutMs: opts.timeoutMs ?? config.zaiTimeoutMs,
    });
    this.defaultModel = opts.defaultModel ?? config.zaiDefaultModel;
  }

  async listModels(): Promise<string[]> {
    // Z.ai does not expose a /models endpoint in the public docs.
    // Return the configured default + known GLM models.
    return [this.defaultModel, 'glm-4.6', 'glm-4.5'];
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const model = req.model || this.defaultModel;
    try {
      const result = await this.client.chat({
        model,
        messages: req.messages,
        stream: false,
        temperature: req.temperature,
        maxTokens: req.maxTokens,
      });
      return {
        content: result.content,
        finishReason: result.finishReason,
        usage: result.usage ?? {
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
        },
      };
    } catch (e) {
      throw this.normalizeError(e);
    }
  }

  async *chatStream(req: ChatRequest): AsyncIterable<ChatChunk> {
    const model = req.model || this.defaultModel;
    try {
      for await (const chunk of this.client.chatStream({
        model,
        messages: req.messages,
        stream: true,
        temperature: req.temperature,
        maxTokens: req.maxTokens,
      })) {
        yield {
          delta: chunk.delta,
          done: chunk.done,
          finishReason: chunk.finishReason,
        };
      }
    } catch (e) {
      throw this.normalizeError(e);
    }
  }

  /**
   * Health check — verifies connectivity + auth without spending meaningful
   * tokens (max_tokens: 1).
   */
  async healthCheck(): Promise<{ ok: boolean; status?: number; error?: string }> {
    return this.client.healthCheck(this.defaultModel);
  }

  // ─── Unsupported capabilities (agent APIs) ──────────────────
  // These throw UnsupportedCapabilityError. Z.ai has no public agent API.
  // See docs/ZAI_CAPABILITY_MATRIX.md.

  async createAgentSession(): Promise<{ providerSessionId: string | null }> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }

  async getAgentSession(_providerSessionId: string): Promise<{
    status: AgentSession['status'];
    currentAction: string | null;
    progress: { current: number; total: number } | null;
  }> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }

  async sendAgentInstruction(
    _providerSessionId: string,
    _instruction: string,
  ): Promise<{ accepted: boolean }> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }

  async pauseAgent(_providerSessionId: string): Promise<void> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }
  async resumeAgent(_providerSessionId: string): Promise<void> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }
  async cancelAgent(_providerSessionId: string): Promise<void> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }

  async respondToDecision(
    _providerSessionId: string,
    _decisionId: string,
    _response: DecisionResponse,
  ): Promise<void> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }
  async listPendingDecisions(_providerSessionId: string): Promise<DecisionRequest[]> {
    throw new UnsupportedCapabilityError('agentChat', this.kind);
  }

  async getAgentFile(
    _providerSessionId: string,
    _filePath: string,
  ): Promise<{ content: string; encoding: 'utf8' | 'base64' }> {
    throw new UnsupportedCapabilityError('fileInput', this.kind);
  }
  async getAgentDiff(
    _providerSessionId: string,
    _diffId: string,
  ): Promise<{ patch: string; filePath: string }> {
    throw new UnsupportedCapabilityError('fileInput', this.kind);
  }

  // ─── Private helpers ────────────────────────────────────────

  /**
   * Normalize provider errors. Never includes the API key or Authorization
   * header in the error message.
   */
  private normalizeError(e: unknown): Error {
    if (e instanceof ZaiApiError) {
      return new ProviderUnavailableError(this.kind, e);
    }
    if (e instanceof ZaiConfigError) {
      return e;
    }
    return new ProviderUnavailableError(this.kind, e);
  }
}
