# Z.ai / GLM Capability Matrix

> **Phase 0 deliverable.** No production Z.ai integration code may be written until this document is filled in and the listed capabilities are verified against official documentation.

This document records which Z.ai / GLM-4.6 (and successors) capabilities are **publicly documented and supported**. Capabilities marked `UNSUPPORTED` must NOT be implemented via reverse-engineered or private endpoints — they remain stubbed in the adapter with a clear `unsupported` declaration.

## Sources audited

> List the official documentation URLs audited here. Update as docs change.

- [ ] https://docs.z.ai/ (Z.ai docs root)
- [ ] https://open.bigmodel.cn/dev/api (Z.ai / BigModel API reference — CN)
- [ ] https://z.ai/blog (release notes / model cards)
- [ ] Model card for `glm-4.6` / `glm-4.6v`
- [ ] OpenAPI spec (if published)

> Last audit date: _not yet audited_

---

## Capability matrix

Statuses: `SUPPORTED` · `PARTIAL` · `UNSUPPORTED` · `UNKNOWN` (not yet verified)

### Chat

| Capability                         | Status  | Endpoint / Reference | Notes                                   |
| ---------------------------------- | ------- | -------------------- | --------------------------------------- |
| Synchronous chat                   | UNKNOWN |                      |                                         |
| Streaming chat (SSE)               | UNKNOWN |                      |                                         |
| Long-context (>32k)                | UNKNOWN |                      |                                         |
| Tool / function calling            | UNKNOWN |                      |                                         |
| Structured output (JSON)           | UNKNOWN |                      |                                         |
| Reasoning / thinking config        | UNKNOWN |                      |                                         |
| Context caching                    | UNKNOWN |                      |                                         |
| Vision (image input)               | UNKNOWN |                      | GLM-4.6V likely supports                |
| Video input                        | UNKNOWN |                      |                                         |
| File input (PDF / docx)            | UNKNOWN |                      |                                         |
| Conversation identifiers           | UNKNOWN |                      | Does the API return a conversation ID?  |
| Conversation history (server-side) | UNKNOWN |                      | Can we list / fetch past conversations? |

### Async / Agent

| Capability                        | Status  | Endpoint / Reference | Notes |
| --------------------------------- | ------- | -------------------- | ----- |
| Async job submission              | UNKNOWN |                      |       |
| Async job polling                 | UNKNOWN |                      |       |
| Async job streaming (WS / SSE)    | UNKNOWN |                      |       |
| Agent session creation            | UNKNOWN |                      |       |
| Agent session listing             | UNKNOWN |                      |       |
| Agent session events              | UNKNOWN |                      |       |
| Agent pause / resume / cancel     | UNKNOWN |                      |       |
| Send instruction to running agent | UNKNOWN |                      |       |
| Agent file inspection             | UNKNOWN |                      |       |
| Agent diff retrieval              | UNKNOWN |                      |       |
| Decision request protocol         | UNKNOWN |                      |       |

### Files & sandbox

| Capability                   | Status  | Endpoint / Reference | Notes |
| ---------------------------- | ------- | -------------------- | ----- |
| File upload                  | UNKNOWN |                      |       |
| File listing                 | UNKNOWN |                      |       |
| File download                | UNKNOWN |                      |       |
| Sandbox / code execution     | UNKNOWN |                      |       |
| Sandbox session continuation | UNKNOWN |                      |       |

### Z.ai Web Chat sync (CRITICAL — DO NOT reverse engineer)

| Capability                      | Status      | Notes                             |
| ------------------------------- | ----------- | --------------------------------- |
| List Web Chat conversations     | UNSUPPORTED | No public API. NOT to be scraped. |
| Fetch Web Chat history          | UNSUPPORTED | No public API. NOT to be scraped. |
| Sync Web Chat session to mobile | UNSUPPORTED | No public API. NOT to be scraped. |
| Web sandbox attachment          | UNSUPPORTED | No public API. NOT to be scraped. |

> **Rule**: any capability in this section remains `UNSUPPORTED` until Z.ai publishes an official API. The adapter must declare `webChatSync = false` and `webSandboxAttachment = false`.

### Auth & account

| Capability             | Status  | Notes                        |
| ---------------------- | ------- | ---------------------------- |
| API key authentication | UNKNOWN | Bearer token? Header format? |
| OAuth (user-delegated) | UNKNOWN |                              |
| Rate limits            | UNKNOWN | Documented? Per-key? Per-IP? |
| Usage / billing API    | UNKNOWN |                              |

---

## Adapter capability flags (target)

```typescript
type ZaiAdapterCapabilities = {
  chat: boolean;
  conversationHistory: 'full' | 'partial' | 'none';
  agentChat: boolean;
  agentAsyncResults: boolean;
  webChatSync: boolean; // false until official API
  webSandboxAttachment: boolean; // false until official API
  streaming: boolean;
  toolCalling: boolean;
  vision: boolean;
  fileInput: boolean;
  structuredOutput: boolean;
};
```

The mobile UI must consult these flags to decide which affordances to render. **Never render a UI for an unsupported capability.**

---

## Action items

- [ ] Audit each `UNKNOWN` row above against official docs. Set to `SUPPORTED`, `PARTIAL`, or `UNSUPPORTED`.
- [ ] For each `SUPPORTED` capability, paste the canonical endpoint URL and a minimal request/response example into `docs/zai-api-examples.md`.
- [ ] For each `UNSUPPORTED` capability, file an issue tracking the missing API; check Z.ai's roadmap.
- [ ] Once matrix is complete, write the `ZaiAdapter` skeleton in `services/api/src/providers/zai/` declaring capabilities but returning `UnsupportedCapability` errors.
- [ ] Only then begin Phase 8 (real GLM-4.6 integration).

---

## Change log

| Date       | Author  | Change                                       |
| ---------- | ------- | -------------------------------------------- |
| 2026-01-01 | initial | Template created from product brief Phase 0. |
