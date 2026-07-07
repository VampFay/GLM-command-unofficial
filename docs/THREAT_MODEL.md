# Threat Model — GLM Command

> Phase 10 security audit. This document is honest about what is and isn't protected.

## A. System Overview

```
┌──────────────┐   HTTPS/WS    ┌──────────────┐    SQL     ┌──────────┐
│  Flutter     │ ◄───────────► │  API (Fastify)│ ◄───────► │ Postgres │
│  mobile app  │               │               │            └──────────┘
└──────────────┘               │               │
                               │               │    HTTPS   ┌──────────┐
                               │               │ ─────────► │  Z.ai API│
                               │               │            └──────────┘
┌──────────────┐   HTTP POST   │               │
│  Rust Bridge │ ────────────► │               │
│  (local)     │ ◄───────────► │               │
└──────────────┘  poll-dec     └──────────────┘
      │
      │ spawn
      ▼
┌──────────────┐
│  Local       │
│  command     │
│  (user-typed)│
└──────────────┘
```

## B. Trust Boundaries

| Boundary               | Protocol        | Auth                               | Risk                                                      |
| ---------------------- | --------------- | ---------------------------------- | --------------------------------------------------------- |
| Mobile ↔ API           | HTTPS + WS      | Optional BETA_API_TOKEN (Phase 10) | Without token, any network client can read/write sessions |
| API ↔ Postgres         | TCP             | DATABASE_URL credentials           | If Postgres is network-exposed, credentials can be stolen |
| API ↔ Z.ai             | HTTPS           | Bearer ZAI_API_KEY                 | Key is backend-only; never sent to mobile                 |
| API ↔ Bridge           | HTTP POST + GET | Optional BETA_API_TOKEN (Phase 10) | Without token, forged events can be injected              |
| Bridge ↔ local process | spawn()         | OS user permissions                | Only local user can start the Bridge                      |
| User ↔ Bridge CLI      | local terminal  | OS user session                    | User types commands locally; no remote execution          |
| Android app ↔ backend  | HTTPS           | Optional API_TOKEN via dart-define | Release builds enforce HTTPS                              |

## C. Assets

| Asset               | Where stored                       | Protection level                                                    |
| ------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| ZAI_API_KEY         | API env var only                   | ✅ Never in mobile, never logged, never in error responses          |
| DATABASE_URL        | API env var only                   | ✅ Never in mobile, never logged                                    |
| Event log           | Postgres or in-memory              | ⚠️ May contain prompts, responses, command output with secrets      |
| Decision responses  | Postgres or in-memory              | ⚠️ Typed responses (not shell); freeText may contain sensitive text |
| Bridge buffer JSONL | `.glm-command/bridge-buffer.jsonl` | ⚠️ Contains event payloads; not encrypted                           |
| Android signing key | Local keystore (gitignored)        | ✅ Never committed; .gitignore covers *.jks, key.properties         |
| JWT secret          | API env var                        | ✅ Has dev default; must be changed in production                   |
| BETA_API_TOKEN      | API env var (optional)             | ✅ Never logged; optional for local dev                             |

## D. Threats

### Critical (must not exist)

| Threat                              | Status             | Mitigation                                                                                                                     |
| ----------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Remote command execution via mobile | ✅ Not possible    | Mobile sends typed decision responses only. No shell command path exists in the API or Bridge.                                 |
| API executes arbitrary commands     | ✅ Not possible    | API has no shell execution code. Only the Bridge spawns processes, and only from local CLI input.                              |
| ZAI_API_KEY leaked to mobile        | ✅ Prevented       | Key is read from env var in the API only. Never sent in API responses. Never compiled into the mobile app.                     |
| ZAI_API_KEY logged                  | ✅ Prevented       | ZaiHttpClient sets the Authorization header but never includes it in error messages. Error sanitization replaces `Bearer ***`. |
| Fake Z.ai Web Chat sync             | ✅ Not implemented | FORBIDDEN in capability matrix. No cookie auth, no scraping, no private endpoints.                                             |

### High (should mitigate before public beta)

| Threat                            | Status                                              | Mitigation                                                                                                                 |
| --------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Unauthenticated API access        | ⚠️ Phase 10 adds optional BETA_API_TOKEN            | Without token, any network client can read sessions, inject events, submit decisions. Token is optional for local dev.     |
| Forged Bridge events              | ⚠️ Phase 10 adds optional token                     | Without token, a malicious client can POST events with any bridgeId. Token adds a shared secret.                           |
| Event log contains secrets        | ⚠️ Documented, not automatically redacted           | Users warned not to paste secrets. Future: redaction filters + retention policy.                                           |
| WebSocket streams unauthenticated | ⚠️ Phase 10 adds optional token check on WS upgrade | Without token, any client can subscribe to session event streams.                                                          |
| No rate limiting                  | ⚠️ Documented as limitation                         | A malicious client can flood the API with events or Z.ai chat requests, spending tokens. Future: rate limiting middleware. |

### Medium (acceptable for closed beta with awareness)

| Threat                                | Status                     | Mitigation                                                                                                   |
| ------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Bridge buffer not encrypted           | ⚠️ File-based JSONL        | Buffer is in `.glm-command/` (CWD). OS file permissions protect it. Not encrypted at rest.                   |
| Decision responses not signed         | ⚠️ Typed responses only    | Responses are attributed to a session but not cryptographically signed by a device. Future: per-device keys. |
| Sequence regression abuse             | ✅ Mitigated               | API rejects events with sequence below the session high-water mark (409).                                    |
| CORS permissive in dev                | ⚠️ Dev only                | Production sets `origin: false` (disables CORS). Dev allows all origins.                                     |
| Postgres network exposure             | ⚠️ Operator responsibility | Docker Compose exposes port 5432. Hosted deployments should use a private network.                           |
| Insecure Android cleartext in release | ✅ Prevented               | `network_security_config.xml` blocks cleartext in release. Debug allows 10.0.2.2 only.                       |
| Accidental keystore commit            | ✅ Prevented               | `.gitignore` covers `*.jks`, `*.keystore`, `key.properties`.                                                 |
| Replayed decision responses           | ✅ Mitigated               | One-response-per-decision enforced (409 on duplicate).                                                       |

### Low (informational)

| Threat                                | Status       | Mitigation                                                                            |
| ------------------------------------- | ------------ | ------------------------------------------------------------------------------------- |
| API error messages leak internals     | ✅ Mitigated | Error responses include status codes + brief messages. No stack traces in production. |
| Provider errors expose Z.ai internals | ✅ Mitigated | ZaiApiError sanitizes the body (truncated to 200 chars, no Authorization header).     |
| Mobile app stores no secrets          | ✅ Verified  | No API keys, tokens, or credentials in Flutter source or Android resources.           |

## E. Mitigations Already Implemented

1. **ZAI_API_KEY backend-only** — read from env var in API only. Never sent to mobile. Never logged. Error messages sanitized.
2. **Bridge only runs local CLI commands** — `glm-bridge run -- <cmd>` spawns processes from local user input. No remote command path exists.
3. **Decision responses are typed** — `option_selected | rejected | free_text`. No shell command field. `selectedOptionId` must match an option from the original decision.
4. **Event ingestion schema validation** — `parseAgentEvent()` validates every event against zod schemas. Invalid events are rejected (400).
5. **Idempotency + sequence regression** — `UNIQUE(bridge_id, event_id)` prevents duplicates. High-water mark check rejects regression (409).
6. **Android release HTTPS-only** — `network_security_config.xml` blocks cleartext in release. Debug allows `10.0.2.2` only.
7. **Keystores gitignored** — `.gitignore` covers `*.jks`, `*.keystore`, `key.properties`.
8. **No unnecessary Android permissions** — only `INTERNET` + `ACCESS_NETWORK_STATE`.
9. **API body size limit** — 1 MiB (`bodyLimit: 1_048_576` in Fastify config).
10. **Decision freeText bounded** — ≤ 4000 characters enforced in validation.
11. **Z.ai provider endpoint checks for API key** — returns 503 if `ZAI_API_KEY` is not configured.
12. **Secret scan script** — `scripts/security/check-secrets.sh` scans for committed secrets.

## F. Remaining Risks (honest assessment)

1. **No authentication** — Phase 10 adds optional `BETA_API_TOKEN`. Without it, the API is open. This is acceptable for local dev but NOT for public-facing deployments.
2. **No per-device identity** — `createdByDevice` in decision responses is null. No way to attribute actions to a specific device.
3. **WebSocket streams unauthenticated** (without token) — any client can subscribe to session events.
4. **Event log stores sensitive data** — prompts, responses, and command output are stored as-is. No redaction. Users must avoid pasting secrets.
5. **No rate limiting** — a malicious client can flood events or Z.ai requests.
6. **No audit trail** — `AuditEvent` type exists in the protocol but is not populated.
7. **Bridge buffer not encrypted** — JSONL file in CWD. OS permissions protect it, but it's not encrypted at rest.
8. **No encryption at rest** — Postgres stores data unencrypted (beyond DB-level encryption). No application-level encryption.
9. **CORS permissive in dev** — `origin: true` in development. Must be restricted for hosted deployments.
10. **No secret scanning in CI** — `check-secrets.sh` exists but is not wired into GitHub Actions yet.

## G. Recommended Future Controls (prioritized)

| Priority | Control                                              | Phase     |
| -------- | ---------------------------------------------------- | --------- |
| P0       | Backend auth (JWT or per-device API keys)            | Phase 11+ |
| P0       | Bridge registration token (separate from user auth)  | Phase 11+ |
| P1       | WebSocket auth (token in subprotocol or query param) | Phase 11+ |
| P1       | Rate limiting (per-IP + per-token)                   | Phase 11+ |
| P1       | Audit log (record who did what, when)                | Phase 11+ |
| P2       | Event log redaction (mask secrets in command output) | Phase 12+ |
| P2       | Retention policy (auto-delete events after N days)   | Phase 12+ |
| P2       | Secret scanning in CI (GitHub Actions step)          | Phase 12+ |
| P3       | TLS-only production (enforce HTTPS redirect)         | Phase 12+ |
| P3       | Per-device cryptographic signatures                  | Future    |
