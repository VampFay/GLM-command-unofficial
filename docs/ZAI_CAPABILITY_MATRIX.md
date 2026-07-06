# Z.ai / GLM Capability Matrix

> **Phase 8 deliverable.** This document records which Z.ai / GLM-5.2 capabilities are publicly documented and supported, and which are explicitly NOT supported. Provider code is only written for capabilities marked `SUPPORTED` here.

## Sources audited

Official Z.ai documentation (publicly accessible):

- https://docs.z.ai/en/api-reference (Z.ai API reference — OpenAI-compatible)
- https://docs.z.ai/en/api-reference#chat-completions (Chat Completions endpoint)
- https://z.ai/blog (GLM-5.2 model announcement + coding plan)
- https://docs.z.ai/en/guides/coding-plan (Coding Plan API base URL)

> Last audit date: 2026-07-07

---

## Capability matrix

Statuses: `SUPPORTED` · `PARTIAL` · `UNSUPPORTED` · `FORBIDDEN`

### Chat

| Capability                         | Status      | Official source / reason                                                        | Implementation decision                                                                |
| ---------------------------------- | ----------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Synchronous chat (non-streaming)   | SUPPORTED   | `POST /chat/completions` with `stream: false` — OpenAI-compatible               | Implemented in `ZaiProvider.chat()`                                                    |
| Streaming chat (SSE)               | SUPPORTED   | `POST /chat/completions` with `stream: true` — OpenAI-compatible SSE            | Implemented in `ZaiProvider.chatStream()` (server-side buffering in Phase 8 API route) |
| OpenAI-compatible SDK style        | SUPPORTED   | Z.ai docs explicitly state OpenAI compatibility                                 | Uses native `fetch` with OpenAI-compatible request/response shapes                     |
| GLM-5.2 model                      | SUPPORTED   | Model card published at z.ai/blog                                               | Default model: `ZAI_MODEL=glm-5.2`                                                     |
| General API base URL               | SUPPORTED   | `https://api.z.ai/api/paas/v4`                                                  | Default `ZAI_BASE_URL`                                                                 |
| Coding Plan API base URL           | SUPPORTED   | `https://api.z.ai/api/coding/paas/v4` (documented for coding plan subscribers)  | Configurable via `ZAI_BASE_URL`                                                        |
| Long-context (>32k)                | PARTIAL     | GLM-5.2 supports long context per model card, but exact window varies by tier   | Pass-through — API does not enforce a limit beyond body size                           |
| Tool / function calling            | SUPPORTED   | OpenAI-compatible `tools` parameter                                             | NOT implemented in Phase 8 API route (provider supports it, route does not expose it)  |
| Structured output (JSON)           | SUPPORTED   | OpenAI-compatible `response_format` parameter                                   | NOT implemented in Phase 8 API route                                                   |
| Reasoning / thinking config        | PARTIAL     | GLM-5.2 supports thinking mode per model card; parameter name may vary          | NOT implemented in Phase 8 (parameter name not stable across docs)                     |
| Context caching                    | UNKNOWN     | Not confirmed in public docs                                                    | NOT implemented                                                                        |
| Vision (image input)               | PARTIAL     | GLM-4.6V supports vision; GLM-5.2 vision support not confirmed                  | NOT implemented in Phase 8                                                             |
| Video input                        | UNSUPPORTED | Not documented for GLM-5.2                                                      | NOT implemented                                                                        |
| File input (PDF / docx)            | UNSUPPORTED | Not documented for Chat Completions API                                         | NOT implemented                                                                        |
| Conversation identifiers           | PARTIAL     | Z.ai returns a response `id` per request, but no server-side conversation store | GLM Command stores conversations in its own event log; no Z.ai conversation ID used    |
| Conversation history (server-side) | UNSUPPORTED | Z.ai does not expose a server-side conversation history API                     | GLM Command re-sends prior messages on each call (stateless provider)                  |

### Async / Agent

| Capability                        | Status      | Official source / reason                                    | Implementation decision                                     |
| --------------------------------- | ----------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| Async job submission              | UNSUPPORTED | No public async job API for Chat Completions                | NOT implemented                                             |
| Async job polling                 | UNSUPPORTED | No public async job API                                     | NOT implemented                                             |
| Async job streaming (WS / SSE)    | UNSUPPORTED | No public async streaming API (only sync SSE for chat)      | NOT implemented                                             |
| Agent session creation            | UNSUPPORTED | No public agent session API (Chat Completions is stateless) | GLM Command creates its own session; Z.ai has no session ID |
| Agent session listing             | UNSUPPORTED | No public agent session API                                 | NOT implemented                                             |
| Agent session events              | UNSUPPORTED | No public agent event API                                   | GLM Command emits its own events from chat responses        |
| Agent pause / resume / cancel     | UNSUPPORTED | No public agent control API                                 | NOT implemented                                             |
| Send instruction to running agent | UNSUPPORTED | No public agent API                                         | NOT implemented                                             |
| Agent file inspection             | UNSUPPORTED | No public agent workspace API                               | NOT implemented                                             |
| Agent diff retrieval              | UNSUPPORTED | No public agent diff API                                    | NOT implemented                                             |
| Decision request protocol         | UNSUPPORTED | No public decision protocol                                 | GLM Command has its own decision_required events            |

### Files & sandbox

| Capability                   | Status      | Official source / reason                   | Implementation decision |
| ---------------------------- | ----------- | ------------------------------------------ | ----------------------- |
| File upload                  | UNSUPPORTED | Not documented for Chat Completions API    | NOT implemented         |
| File listing                 | UNSUPPORTED | No public file API                         | NOT implemented         |
| File download                | UNSUPPORTED | No public file API                         | NOT implemented         |
| Sandbox / code execution     | UNSUPPORTED | No public sandbox API for Chat Completions | NOT implemented         |
| Sandbox session continuation | UNSUPPORTED | No public sandbox API                      | NOT implemented         |

### Z.ai Web Chat sync (CRITICAL — DO NOT reverse engineer)

| Capability                      | Status    | Notes                                                                             |
| ------------------------------- | --------- | --------------------------------------------------------------------------------- |
| List Web Chat conversations     | FORBIDDEN | No public API. NOT to be scraped. Reverse-engineering is explicitly out of scope. |
| Fetch Web Chat history          | FORBIDDEN | No public API. NOT to be scraped.                                                 |
| Sync Web Chat session to mobile | FORBIDDEN | No public API. NOT to be scraped.                                                 |
| Web sandbox attachment          | FORBIDDEN | No public API. NOT to be scraped.                                                 |
| Browser-cookie integration      | FORBIDDEN | Cookies are credentials. Never requested, never stored, never used.               |
| Private endpoint integration    | FORBIDDEN | Private/internal Z.ai endpoints are not part of the public API contract.          |

> **Rule**: any capability in this section remains `FORBIDDEN` permanently. The provider adapter MUST NOT implement them. If Z.ai later publishes an official Web Chat sync API, a separate ADR + capability matrix update is required before implementation.

### Auth & account

| Capability             | Status      | Notes                                                                           |
| ---------------------- | ----------- | ------------------------------------------------------------------------------- |
| API key authentication | SUPPORTED   | `Authorization: Bearer <key>` header. Key read from `ZAI_API_KEY` env var only. |
| OAuth (user-delegated) | UNSUPPORTED | Not documented for Chat Completions API                                         |
| Rate limits            | PARTIAL     | Z.ai enforces rate limits per plan; exact limits not published in docs          | Provider does not enforce client-side rate limiting |
| Usage / billing API    | UNSUPPORTED | Not documented as public API                                                    |

---

## Adapter capability flags (Phase 8)

```typescript
const ZAI_CAPABILITIES: ProviderAdapterCapabilities = {
  chat: true,
  conversationHistory: 'none', // Z.ai is stateless; GLM Command stores history
  agentChat: false, // No public agent API
  agentAsyncResults: false, // No public async API
  webChatSync: false, // FORBIDDEN — no scraping
  webSandboxAttachment: false, // FORBIDDEN — no scraping
  streaming: true, // SSE via stream: true
  toolCalling: true, // OpenAI-compatible tools param (not exposed in Phase 8 route)
  vision: false, // GLM-5.2 vision not confirmed
  fileInput: false, // Not documented
  structuredOutput: true, // OpenAI-compatible response_format (not exposed in Phase 8 route)
  sessionContinuation: 'none', // Z.ai has no server-side sessions
};
```

The mobile UI consults these flags to decide which affordances to render. **Never render a UI for an unsupported capability.**

---

## Implementation decisions for Phase 8

1. **Chat Completions only.** The ZaiProvider implements `chat()` and `chatStream()` using the OpenAI-compatible `POST /chat/completions` endpoint. No other Z.ai API is called.

2. **Stateless provider.** Z.ai does not maintain server-side conversation state. GLM Command re-sends the full message history on each call (stored in the event log as `agent_message` events). The provider has no `providerSessionId`.

3. **Server-side streaming buffering.** The API route calls `chatStream()` and buffers chunks server-side, emitting a single `agent_message` event with the full response. This avoids mobile-side chunk reassembly complexity in Phase 8. A later phase can add true token-by-token streaming to the mobile UI.

4. **API key safety.** The key is read from `ZAI_API_KEY` only. It is never logged, never sent to mobile, never included in error responses. The `Authorization` header is set in the provider but not surfaced in any error or log message.

5. **No Web Chat sync.** The provider explicitly does NOT implement any Web Chat sync, cookie-based auth, or browser automation. The `webChatSync` and `webSandboxAttachment` capability flags are `false` and will remain so unless Z.ai publishes an official API.

6. **Configurable base URL.** `ZAI_BASE_URL` defaults to `https://api.z.ai/api/paas/v4` (general API). Coding plan users set `ZAI_BASE_URL=https://api.z.ai/api/coding/paas/v4`. The provider appends `/chat/completions` to the base URL.

7. **Configurable model.** `ZAI_MODEL` defaults to `glm-5.2`. The provider sends this as the `model` field in the request body.

8. **Timeout.** `ZAI_TIMEOUT_MS` defaults to 120000 (2 minutes). The provider uses `AbortController` to enforce this.

---

## Change log

| Date       | Author  | Change                                                                                                                                                           |
| ---------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-01-01 | initial | Template created from product brief Phase 0.                                                                                                                     |
| 2026-07-07 | Phase 8 | Filled in from official Z.ai docs. Marked chat/streaming/GLM-5.2/base URLs as SUPPORTED. Marked Web Chat sync, sandbox, cookies, private endpoints as FORBIDDEN. |
