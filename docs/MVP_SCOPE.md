# MVP Scope — GLM Command v0.1.0-beta.1

## MVP Includes

| Feature                                                               | Status |
| --------------------------------------------------------------------- | ------ |
| Local Bridge command supervision (`glm-bridge run`)                   | ✅     |
| Live mobile session list with status cards                            | ✅     |
| Agent Live View (terminal output, timeline, plan, decisions)          | ✅     |
| Durable PostgreSQL event log (`EVENT_STORE=postgres`)                 | ✅     |
| In-memory event store for local dev (`EVENT_STORE=memory`)            | ✅     |
| GLM-5.2 chat sessions through backend (`POST /v1/providers/zai/chat`) | ✅     |
| Typed Decision Centre responses (option/reject/free-text)             | ✅     |
| Bridge decision polling (`glm-bridge poll-decisions`)                 | ✅     |
| Optional BETA_API_TOKEN for protected endpoints                       | ✅     |
| Secret redaction utilities                                            | ✅     |
| Secret scan script (`scripts/security/check-secrets.sh`)              | ✅     |
| Android beta packaging (app identity, icon, signing docs)             | ✅     |
| Session list pagination (`?limit=&offset=`)                           | ✅     |
| Event timeline pagination (`?afterSequence=&limit=`)                  | ✅     |
| WebSocket live streaming with REST backfill + reconnect               | ✅     |
| Bridge offline event buffering + `flush-buffer` replay                | ✅     |
| All 12 AgentEvent types across TS/Rust/Flutter                        | ✅     |

## MVP Excludes

| Feature                                     | Reason                                                          |
| ------------------------------------------- | --------------------------------------------------------------- |
| Z.ai Web Chat sync                          | FORBIDDEN — no public API. Not scraping.                        |
| Z.ai sandbox attachment                     | FORBIDDEN — no public API.                                      |
| Remote shell access                         | SAFETY — mobile/API never execute shell commands.               |
| Team accounts                               | Future phase.                                                   |
| Billing                                     | Future phase.                                                   |
| Push notifications (FCM/APNs)               | Future phase.                                                   |
| Production-grade auth (per-user JWT, OAuth) | BETA_API_TOKEN is the beta gate. Full auth is future.           |
| Multi-tenant SaaS                           | Future phase.                                                   |
| iOS release                                 | Android-only for MVP beta. iOS is future.                       |
| Rate limiting                               | Documented as limitation. Future phase.                         |
| End-to-end encryption                       | Not implemented. HTTPS only.                                    |
| Event log redaction                         | Users warned not to paste secrets. Future: automatic redaction. |
| Audit trail (per-device identity)           | `createdByDevice` is null. Future phase.                        |
| Token-by-token streaming to mobile          | Server-side buffering. One final `agent_message`. Future.       |
| Diff viewer                                 | `file_changed` carries `diffId` but no diff content. Future.    |

## Safety Boundaries (MVP)

1. **Mobile observes sessions and submits typed decision responses.** No shell commands.
2. **API never executes shell commands.** Only the Bridge spawns processes, and only from local CLI input.
3. **Bridge only runs commands typed locally by the user** into `glm-bridge run -- <cmd>`.
4. **ZAI_API_KEY is backend-only.** Never in mobile. Never logged. Never in error responses.
5. **BETA_API_TOKEN is optional.** Never hardcoded. Never logged.
6. **No Z.ai Web Chat sync, no cookies, no private endpoints.** FORBIDDEN.
7. **App is clearly labelled unofficial.** Not affiliated with Z.ai.
