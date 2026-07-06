/**
 * ZaiHttpClient — low-level HTTP client for Z.ai's OpenAI-compatible API.
 *
 * Uses native `fetch` (Node 22+). Handles:
 *   - Authorization header (never logged)
 *   - Request timeout (AbortController)
 *   - Non-streaming responses (JSON)
 *   - Streaming responses (SSE parsing)
 *   - Error normalization (never exposes the API key in errors)
 *
 * The API key is passed in the constructor and only used to set the
 * Authorization header. It is never stored in a way that could be logged.
 */

import type { ChatMessage } from '@glm-command/protocol';

export interface ZaiHttpClientOptions {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
}

export interface ZaiChatRequest {
  model: string;
  messages: ChatMessage[];
  stream: boolean;
  temperature?: number;
  maxTokens?: number;
}

export interface ZaiChatChunk {
  delta: string;
  done: boolean;
  finishReason: 'stop' | 'length' | 'tool_call' | null;
}

export interface ZaiChatResult {
  content: string;
  finishReason: 'stop' | 'length' | 'tool_call';
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  providerRequestId?: string;
}

/**
 * Error thrown when Z.ai returns a non-2xx response.
 * The error message is sanitized — it never includes the API key or
 * the Authorization header.
 */
export class ZaiApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
    public readonly providerRequestId?: string,
  ) {
    const bodyPreview = body.length > 200 ? `${body.slice(0, 200)}…` : body;
    super(`Z.ai API error: HTTP ${status} — ${bodyPreview}`);
    this.name = 'ZaiApiError';
  }
}

export class ZaiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZaiConfigError';
  }
}

export class ZaiTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Z.ai request timed out after ${timeoutMs}ms`);
    this.name = 'ZaiTimeoutError';
  }
}

export class ZaiHttpClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(opts: ZaiHttpClientOptions) {
    if (!opts.apiKey || opts.apiKey.trim() === '') {
      throw new ZaiConfigError('ZAI_API_KEY is not set. Configure it in .env or the environment.');
    }
    this.apiKey = opts.apiKey;
    this.baseUrl = opts.baseUrl.replace(/\/$/, ''); // strip trailing slash
    this.timeoutMs = opts.timeoutMs;
  }

  /**
   * Non-streaming chat completion. Returns the full response.
   */
  async chat(req: ZaiChatRequest): Promise<ZaiChatResult> {
    const url = `${this.baseUrl}/chat/completions`;
    const body = this.buildRequestBody(req, false);
    const res = await this.fetchWithTimeout(url, body);
    const json = await this.parseJson(res);
    return this.normalizeNonStreamingResponse(json);
  }

  /**
   * Streaming chat completion. Yields chunks as they arrive.
   * The caller is responsible for concatenating deltas.
   */
  async *chatStream(req: ZaiChatRequest): AsyncIterable<ZaiChatChunk> {
    const url = `${this.baseUrl}/chat/completions`;
    const body = this.buildRequestBody(req, true);
    const res = await this.fetchWithTimeout(url, body);

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '<no body>');
      throw new ZaiApiError(res.status, errorBody);
    }
    if (!res.body) {
      throw new ZaiApiError(500, 'no response body for streaming request');
    }

    // Parse SSE stream.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE lines.
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? ''; // keep incomplete last line

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed === '' || trimmed.startsWith(':')) continue; // skip empty + comments
          if (trimmed === 'data: [DONE]') {
            yield { delta: '', done: true, finishReason: 'stop' };
            return;
          }
          if (trimmed.startsWith('data: ')) {
            const jsonStr = trimmed.slice(6);
            try {
              const chunk = JSON.parse(jsonStr) as ZaiStreamChunk;
              const delta = chunk.choices?.[0]?.delta?.content ?? '';
              const finishReason = chunk.choices?.[0]?.finish_reason ?? null;
              if (delta || finishReason) {
                yield {
                  delta,
                  done: finishReason === 'stop' || finishReason === 'length',
                  finishReason: finishReason as ZaiChatChunk['finishReason'],
                };
              }
            } catch {
              // Malformed JSON chunk — skip (Z.ai may send keepalive lines).
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Health check — sends a minimal request and verifies the API responds.
   * Does NOT return model output; just checks connectivity + auth.
   */
  async healthCheck(model: string): Promise<{ ok: boolean; status?: number; error?: string }> {
    try {
      const url = `${this.baseUrl}/chat/completions`;
      const body = JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        stream: false,
        max_tokens: 1,
      });
      const res = await this.fetchWithTimeout(url, body);
      if (res.ok) return { ok: true };
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  // ─── Private helpers ────────────────────────────────────────

  private buildRequestBody(req: ZaiChatRequest, stream: boolean): string {
    const body: Record<string, unknown> = {
      model: req.model,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      stream,
    };
    if (req.temperature !== undefined) body['temperature'] = req.temperature;
    if (req.maxTokens !== undefined) body['max_tokens'] = req.maxTokens;
    return JSON.stringify(body);
  }

  private async fetchWithTimeout(url: string, body: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        const errorBody = await res.text().catch(() => '<no body>');
        // Extract provider request ID if present (for debugging — does not expose key).
        const providerRequestId = res.headers.get('x-request-id') ?? undefined;
        throw new ZaiApiError(res.status, errorBody, providerRequestId);
      }
      return res;
    } catch (e) {
      if (e instanceof ZaiApiError) throw e;
      if (e instanceof DOMException && e.name === 'AbortError') {
        throw new ZaiTimeoutError(this.timeoutMs);
      }
      // Network error — sanitize (never include the URL with potential query params).
      throw new ZaiApiError(0, `network error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  private async parseJson(res: Response): Promise<unknown> {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new ZaiApiError(500, `invalid JSON response: ${text.slice(0, 200)}`);
    }
  }

  private normalizeNonStreamingResponse(json: unknown): ZaiChatResult {
    const obj = json as Record<string, unknown>;
    const choices = obj['choices'] as Array<Record<string, unknown>> | undefined;
    if (!choices || choices.length === 0) {
      throw new ZaiApiError(500, 'no choices in response');
    }
    const choice = choices[0]!;
    const message = choice['message'] as Record<string, unknown> | undefined;
    const content = (message?.['content'] as string) ?? '';
    const finishReason = (choice['finish_reason'] as string) ?? 'stop';
    const usage = obj['usage'] as
      { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined;
    const providerRequestId = (obj['id'] as string) ?? undefined;

    return {
      content,
      finishReason: finishReason as ZaiChatResult['finishReason'],
      usage: usage
        ? {
            promptTokens: usage.prompt_tokens ?? 0,
            completionTokens: usage.completion_tokens ?? 0,
            totalTokens: usage.total_tokens ?? 0,
          }
        : undefined,
      providerRequestId,
    };
  }
}

// ─── Z.ai response types (minimal, for parsing) ──────────────

interface ZaiStreamChunk {
  choices?: Array<{
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
}
