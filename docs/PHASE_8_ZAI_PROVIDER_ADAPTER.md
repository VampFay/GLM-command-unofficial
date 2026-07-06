# Phase 8 — Real Z.ai / GLM-5.2 Provider Adapter

Phase 8 adds a real Z.ai provider adapter that calls GLM-5.2 through Z.ai's documented OpenAI-compatible Chat Completions API. GLM output becomes a real GLM Command session — visible in the mobile app like any other agent session.

## What's new

| Component                                        | Change                                                                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ZAI_CAPABILITY_MATRIX.md`                  | **Updated**: filled in from official Z.ai docs. Chat/streaming/GLM-5.2/base URLs marked SUPPORTED. Web Chat sync/sandbox/cookies marked FORBIDDEN. |
| `services/api/src/providers/zai/http-client.ts`  | **New**: low-level HTTP client using native `fetch`. Handles auth, timeout, SSE parsing, error sanitization.                                       |
| `services/api/src/providers/zai/adapter.ts`      | **Rewritten**: real `chat()` + `chatStream()` using the HTTP client. No more stubs.                                                                |
| `services/api/src/routes/zai-provider.ts`        | **New**: `POST /v1/providers/zai/chat` endpoint. Creates a GLM Command session, calls Z.ai, emits lifecycle events.                                |
| `services/api/src/config.ts`                     | Added `ZAI_BASE_URL`, `ZAI_MODEL`, `ZAI_TIMEOUT_MS`, `ZAI_STREAMING_ENABLED` env vars.                                                             |
| `services/api/src/server.ts`                     | Registers the Z.ai provider route.                                                                                                                 |
| `services/api/tests/zai-provider.test.ts`        | **New**: 17 mocked tests (no real Z.ai calls).                                                                                                     |
| `services/api/tests/zai-integration.test.ts`     | **New**: gated real Z.ai integration test (`RUN_ZAI_TESTS=1`).                                                                                     |
| `.env.example`                                   | Updated with all ZAI_* env vars.                                                                                                                   |
| `apps/mobile/lib/features/chat/chat_screen.dart` | **New**: "New GLM Session" entry point with prompt input.                                                                                          |
| `apps/mobile/lib/app.dart`                       | Added bottom navigation (Command + GLM Chat tabs).                                                                                                 |
| `apps/mobile/lib/core/network/api_client.dart`   | Exposed `dio` for direct use by ChatScreen.                                                                                                        |

## Supported Z.ai capabilities

- ✅ Chat Completions (non-streaming)
- ✅ Streaming (SSE)
- ✅ OpenAI-compatible API style
- ✅ GLM-5.2 model
- ✅ General API base URL (`https://api.z.ai/api/paas/v4`)
- ✅ Coding Plan API base URL (`https://api.z.ai/api/coding/paas/v4`)
- ✅ API key authentication (`Authorization: Bearer <key>`)

## Unsupported / forbidden capabilities

- ❌ Web Chat history sync (FORBIDDEN — no scraping)
- ❌ Web agent sandbox attachment (FORBIDDEN)
- ❌ Browser-cookie integration (FORBIDDEN)
- ❌ Private endpoint integration (FORBIDDEN)
- ❌ Server-side conversation history (Z.ai is stateless)
- ❌ Agent session creation/control (no public agent API)
- ❌ File upload (not documented for Chat Completions)

See [`docs/ZAI_CAPABILITY_MATRIX.md`](ZAI_CAPABILITY_MATRIX.md) for the full audit.

## Environment variables

| Variable                | Default                        | Description                                                                 |
| ----------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| `ZAI_API_KEY`           | _(none)_                       | Required for Z.ai chat. If unset, `/v1/providers/zai/chat` returns 503.     |
| `ZAI_BASE_URL`          | `https://api.z.ai/api/paas/v4` | Z.ai API base URL. Coding plan: `https://api.z.ai/api/coding/paas/v4`       |
| `ZAI_MODEL`             | `glm-5.2`                      | GLM model to use.                                                           |
| `ZAI_TIMEOUT_MS`        | `120000`                       | Request timeout in milliseconds.                                            |
| `ZAI_STREAMING_ENABLED` | `true`                         | Use SSE streaming (buffered server-side). Set to `false` for non-streaming. |

## API endpoints

### `POST /v1/providers/zai/chat`

Send messages to GLM-5.2 via Z.ai. Creates a GLM Command session with the full event lifecycle.

**Request body:**

```json
{
  "sessionId": "optional-existing-session-id",
  "messages": [
    { "role": "system", "content": "You are helpful." },
    { "role": "user", "content": "Hello, GLM!" }
  ],
  "stream": false,
  "model": "glm-5.2"
}
```

**Validation:**

- `messages` required, must be a non-empty array
- At least one message with `role: "user"`
- `role` must be `system | user | assistant | tool`
- `content` must be a non-empty string (≤ 32,000 chars)
- Max 100 messages

**Responses:**

- `200 OK` — session created/completed
  ```json
  {
    "sessionId": "zai_...",
    "status": "completed",
    "finalMessage": "Hello from GLM-5.2!",
    "eventCount": 5,
    "provider": { "name": "zai", "model": "glm-5.2", "streaming": false }
  }
  ```
- `400 Bad Request` — validation error
- `502 Bad Gateway` — Z.ai API error (provider_error)
- `503 Service Unavailable` — ZAI_API_KEY not configured (provider_not_configured)

## Event mapping

When a Z.ai chat request is processed:

1. `session_started` — `provider: "zai"`, `model: "glm-5.2"`
2. `session_status_changed` — `to: "running"`, `reason: "Calling Z.ai GLM-5.2"`
3. `current_action_changed` — `action: "Calling Z.ai GLM-5.2"`
4. `agent_message` — `role: "agent"`, `content: "<GLM response>"`
5. `session_completed` — on success
6. `session_failed` — on provider error (`code: "E_PROVIDER"`)

If `sessionId` is provided (existing session), steps 1-2 are skipped and events are appended.

**Streaming behavior (Phase 8):** The API buffers SSE chunks server-side and emits one final `agent_message` with the full response. This avoids mobile-side chunk reassembly. A later phase can add true token-by-token streaming.

## Security

- **API key** is read from `ZAI_API_KEY` env var only.
- **Never sent to mobile** — the key stays in the API backend.
- **Never logged** — error messages are sanitized to remove `Bearer ***`.
- **Never in error responses** — the response body does not contain the key.
- **Event log privacy**: prompts and responses are stored as `agent_message` events. Users are warned not to paste secrets into prompts.

## Mock test instructions

The unit tests use a mock HTTP server that intercepts Z.ai API calls:

```bash
pnpm --filter @glm-command/api test
```

17 tests cover:

- Missing provider (503)
- Validation (missing messages, empty, no user message, invalid role, empty content, non-string content, non-object body)
- Non-streaming success (session events created, GLM response in agent_message)
- Streaming success (chunks buffered, one agent_message emitted)
- Provider failure (session_failed on 500 error)
- Existing session (events appended)
- API key safety (sent as Bearer, not in response, not in error)
- Configurable model

## Real Z.ai integration test

Gated by `RUN_ZAI_TESTS=1`. Skipped by default.

```bash
RUN_ZAI_TESTS=1 \
ZAI_API_KEY=your-real-key \
ZAI_BASE_URL=https://api.z.ai/api/paas/v4 \
ZAI_MODEL=glm-5.2 \
pnpm --filter @glm-command/api test:zai
```

The test sends a tiny prompt ("Say hello in 3 words") and verifies:

- Response is non-empty
- Session events were created (session_started, agent_message, session_completed)
- API key is NOT leaked into the event log

## Mobile flow

1. Open the app → bottom navigation shows "Command" and "GLM Chat" tabs.
2. Tap "GLM Chat".
3. Enter a prompt in the text field.
4. Tap "Start GLM Session".
5. The API calls Z.ai, creates a session, and the app navigates to the Agent Live View.
6. The GLM response appears as an `agent_message` in the timeline.

## Known limitations

1. **Server-side streaming buffering.** The API buffers SSE chunks and emits one final `agent_message`. Token-by-token streaming to mobile is a future phase.
2. **Stateless provider.** Z.ai has no server-side conversation state. Each call re-sends the full message history. Long conversations will increase token usage.
3. **No tool calling in the API route.** The provider supports `tools` but the Phase 8 route does not expose it.
4. **No vision.** GLM-5.2 vision support is not confirmed. `vision: false` in capabilities.
5. **No file upload.** Not documented for Chat Completions.
6. **No Flutter tests in CI.** Flutter SDK is not in the dev container.
7. **Privacy**: prompts and responses are stored in the event log. Users are warned not to paste secrets.
