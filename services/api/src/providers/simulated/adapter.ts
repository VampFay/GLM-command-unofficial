/**
 * Simulated provider — for local dev only. See ADR-0007.
 *
 * NEVER register this in production. The registry enforces this.
 */

import type {
  ChatChunk,
  ChatMessage,
  ChatRequest,
  ChatResponse,
  ProviderAdapter,
  ProviderAdapterCapabilities,
} from '@glm-command/protocol';
import { UnsupportedCapabilityError } from '@glm-command/protocol';

const SIMULATED_CAPABILITIES: ProviderAdapterCapabilities = {
  chat: true,
  conversationHistory: 'partial',
  agentChat: true,
  agentAsyncResults: true,
  webChatSync: false,
  webSandboxAttachment: false,
  streaming: true,
  toolCalling: true,
  vision: false,
  fileInput: false,
  structuredOutput: true,
  sessionContinuation: 'context_only',
};

export class SimulatedProvider implements ProviderAdapter {
  readonly kind = 'simulated' as const;
  readonly displayName = 'Simulated (dev only)';
  readonly capabilities = SIMULATED_CAPABILITIES;

  async listModels(): Promise<string[]> {
    return ['simulated-glm', 'simulated-glm-mini'];
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const lastUser = findLastUser(req.messages);
    const content = `[simulated] Echo: ${lastUser?.content ?? ''}`;
    return {
      content,
      finishReason: 'stop',
      usage: {
        promptTokens: Math.floor((lastUser?.content.length ?? 0) / 4),
        completionTokens: Math.floor(content.length / 4),
        totalTokens: Math.floor(((lastUser?.content.length ?? 0) + content.length) / 4),
      },
    };
  }

  async *chatStream(req: ChatRequest): AsyncIterable<ChatChunk> {
    const lastUser = findLastUser(req.messages);
    const content = `[simulated] Echo: ${lastUser?.content ?? ''}`;
    const words = content.split(' ');
    for (const word of words) {
      yield { delta: `${word} `, done: false, finishReason: null };
    }
    yield { delta: '', done: true, finishReason: 'stop' };
  }

  async createAgentSession(): Promise<{ providerSessionId: string | null }> {
    return { providerSessionId: `sim_${crypto.randomUUID()}` };
  }

  async getAgentSession() {
    return {
      status: 'running' as const,
      currentAction: 'Simulated work',
      progress: null,
    };
  }

  async sendAgentInstruction(): Promise<{ accepted: boolean }> {
    return { accepted: true };
  }

  async pauseAgent(): Promise<void> {}
  async resumeAgent(): Promise<void> {}
  async cancelAgent(): Promise<void> {}

  async respondToDecision(): Promise<void> {}
  async listPendingDecisions() {
    return [];
  }

  async getAgentFile(): Promise<{ content: string; encoding: 'utf8' | 'base64' }> {
    throw new UnsupportedCapabilityError('fileInput', this.kind);
  }

  async getAgentDiff(): Promise<{ patch: string; filePath: string }> {
    return { patch: '', filePath: '' };
  }
}

function findLastUser(messages: ChatMessage[]): ChatMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') return messages[i];
  }
  return undefined;
}
