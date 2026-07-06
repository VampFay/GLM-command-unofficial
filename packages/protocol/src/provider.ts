/**
 * Provider adapter interface.
 *
 * The API talks to providers (Z.ai, simulated) exclusively through this
 * interface. The mobile UI must consult `capabilities` before rendering any
 * provider-specific affordance.
 *
 * Capabilities marked `false` MUST NOT be implemented via reverse-engineered
 * endpoints. See docs/ZAI_CAPABILITY_MATRIX.md.
 */

import type { AgentSession, DecisionRequest, DecisionResponse, Provider } from './domain.js';

export interface ProviderAdapterCapabilities {
  chat: boolean;
  conversationHistory: 'full' | 'partial' | 'none';
  agentChat: boolean;
  agentAsyncResults: boolean;
  webChatSync: boolean;
  webSandboxAttachment: boolean;
  streaming: boolean;
  toolCalling: boolean;
  vision: boolean;
  fileInput: boolean;
  structuredOutput: boolean;
  sessionContinuation: 'full' | 'context_only' | 'none';
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  }>;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  stream: boolean;
  maxTokens?: number;
  temperature?: number;
  tools?: Array<{
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>;
  structuredOutput?: Record<string, unknown>;
  thinking?: 'disabled' | 'enabled';
}

export interface ChatChunk {
  delta: string;
  done: boolean;
  finishReason: 'stop' | 'length' | 'tool_call' | null;
}

export interface ChatResponse {
  content: string;
  finishReason: 'stop' | 'length' | 'tool_call';
  toolCalls?: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  }>;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ProviderAdapter {
  readonly kind: Provider;
  readonly displayName: string;
  readonly capabilities: ProviderAdapterCapabilities;

  listModels(): Promise<string[]>;

  chat(req: ChatRequest): Promise<ChatResponse>;
  chatStream(req: ChatRequest): AsyncIterable<ChatChunk>;

  createAgentSession(input: {
    model: string;
    projectId: string;
    title: string;
    initialInstruction: string;
  }): Promise<{ providerSessionId: string | null }>;

  getAgentSession(providerSessionId: string): Promise<{
    status: AgentSession['status'];
    currentAction: string | null;
    progress: { current: number; total: number } | null;
  }>;

  sendAgentInstruction(
    providerSessionId: string,
    instruction: string,
  ): Promise<{ accepted: boolean }>;

  pauseAgent(providerSessionId: string): Promise<void>;
  resumeAgent(providerSessionId: string): Promise<void>;
  cancelAgent(providerSessionId: string): Promise<void>;

  respondToDecision(
    providerSessionId: string,
    decisionId: string,
    response: DecisionResponse,
  ): Promise<void>;

  listPendingDecisions(providerSessionId: string): Promise<DecisionRequest[]>;

  getAgentFile(
    providerSessionId: string,
    filePath: string,
  ): Promise<{ content: string; encoding: 'utf8' | 'base64' }>;

  getAgentDiff(
    providerSessionId: string,
    diffId: string,
  ): Promise<{ patch: string; filePath: string }>;
}

export class UnsupportedCapabilityError extends Error {
  constructor(
    public readonly capability: keyof ProviderAdapterCapabilities,
    public readonly provider: string,
  ) {
    super(`Capability "${capability}" is not supported by provider "${provider}".`);
    this.name = 'UnsupportedCapabilityError';
  }
}

export class ProviderUnavailableError extends Error {
  constructor(
    public readonly provider: string,
    public readonly cause?: unknown,
  ) {
    super(`Provider "${provider}" is unavailable.`);
    this.name = 'ProviderUnavailableError';
  }
}
