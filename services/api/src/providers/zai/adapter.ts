/**
 * Z.ai provider adapter — Phase 8.
 *
 * STUB. Real implementation MUST NOT be written until docs/ZAI_CAPABILITY_MATRIX.md
 * is filled in and each capability is verified against official documentation.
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

const ZAI_CAPABILITIES: ProviderAdapterCapabilities = {
  chat: true,
  conversationHistory: 'none',
  agentChat: false,
  agentAsyncResults: false,
  webChatSync: false,
  webSandboxAttachment: false,
  streaming: true,
  toolCalling: false,
  vision: false,
  fileInput: false,
  structuredOutput: false,
  sessionContinuation: 'none',
};

export interface ZaiProviderOptions {
  apiKey: string;
  baseUrl?: string;
  defaultModel?: string;
}

export class ZaiProvider implements ProviderAdapter {
  readonly kind = 'zai' as const;
  readonly displayName = 'Z.ai (GLM)';
  readonly capabilities = ZAI_CAPABILITIES;

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultModel: string;

  constructor(opts: ZaiProviderOptions) {
    if (!opts.apiKey || opts.apiKey.trim() === '') {
      throw new Error('ZaiProvider requires a non-empty apiKey.');
    }
    this.apiKey = opts.apiKey;
    this.baseUrl = opts.baseUrl ?? 'https://api.z.ai/api/paas/v4';
    this.defaultModel = opts.defaultModel ?? 'glm-4.6';
  }

  async listModels(): Promise<string[]> {
    return [this.defaultModel];
  }

  async chat(_req: ChatRequest): Promise<ChatResponse> {
    throw new ProviderUnavailableError(
      this.kind,
      new Error('ZaiProvider.chat not yet implemented — see Phase 8'),
    );
  }

  async *chatStream(_req: ChatRequest): AsyncIterable<ChatChunk> {
    yield { delta: '', done: false, finishReason: null };
    throw new ProviderUnavailableError(
      this.kind,
      new Error('ZaiProvider.chatStream not yet implemented — see Phase 8'),
    );
  }

  async createAgentSession(): Promise<{ providerSessionId: string | null }> {
    if (!this.capabilities.agentChat) {
      throw new UnsupportedCapabilityError('agentChat', this.kind);
    }
    return { providerSessionId: null };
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
}
