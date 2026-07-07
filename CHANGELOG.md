# Changelog

All notable changes to GLM Command are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Phase 13B — Persona-Based Beta Testing

- **18 simulated personas** evaluated GLM Command across 4 categories
  (technical, normal users, sports archetypes, additional).
- **13 smoke test scenarios executed** against the real running API +
  Bridge: health, readiness, success command, fail command, many lines
  (150 events), decision centre (submit + duplicate), bridge poll,
  Z.ai without key (503), token mode (no/wrong/correct + health bypass),
  token not leaked, buffer + flush, session pagination, event pagination.
- **6 detailed persona reports** created under
  `docs/beta-persona-tests/persona-reports/`.
- **7 summary documents**: test plan, persona matrix, results summary,
  bug reports, UX friction log, release blockers, tester onboarding
  feedback.
- **11 issues found**: 0 blocker, 1 high, 4 medium, 3 low, 3 polish.
- **Fixes applied**: removed unused `demoSessionId` from config.dart
  (M-1), fixed README GLM-4.6 → GLM-5.2 (M-4).
- **Smoke test script** (`scripts/beta/run-persona-smoke.sh`): runs a
  standard beta smoke suite with optional API token support.
- **Final recommendation**: TAG NOW. No blockers. Repo ready for
  v0.1.0-beta.1.

### Phase 13A — Full Codebase Re-Audit (prior)

- **Audit document** (`docs/PHASE_13A_CODEBASE_REAUDIT.md`): full
  repository audit with findings table, severity ratings, actions taken,
  deferred items, and final risk assessment.
- **Removed 5 unused Dart files**: `agent_live_view.dart`,
  `sessions_screen.dart`, `decision_centre_screen.dart`,
  `auth_controller.dart`, `local_database.dart` — all were empty
  Phase 1 scaffolding placeholders with no imports.
- **Removed `ioredis` dependency** from `services/api/package.json` —
  unused (no import anywhere in the codebase).
- **Removed 11 unused Flutter dependencies** from `pubspec.yaml`:
  `freezed`, `freezed_annotation`, `drift`, `drift_dev`,
  `sqlite3_flutter_libs`, `flutter_secure_storage`, `go_router`, `uuid`,
  `json_annotation`, `json_serializable`, `build_runner` — none imported
  in `lib/`. Reduced from 108 to 69 pub packages.
- **Fixed settings_screen.dart**: replaced hardcoded `http://localhost:3000`
  duplicate with `AppConfig.apiBaseUrl` (single source of truth).
- **Verified**: no TODO/FIXME/HACK in source code. No dead code remaining.
  No misleading fake/simulated behavior. No unused dependencies.
  All known limitations documented. Secret scan passes.

### Phase 12 MVP Beta Release (prior)

- **MVP scope document** (`docs/MVP_SCOPE.md`): what's included and
  excluded in the MVP beta, with safety boundaries.
- **Beta tester guide** (`docs/BETA_TESTER_GUIDE.md`): what GLM Command
  is, what testers need, setup flows (hosted + local), 8 test cases,
  feedback template.
- **Backend deployment guide** (`docs/BETA_BACKEND_DEPLOYMENT.md`): VPS,
  Render/Fly/Railway, Docker Compose options. Env vars, migration
  commands, health checks, security checklist, backup notes, TLS
  requirement, firewall notes, token rotation.
- **Demo script** (`docs/DEMO_SCRIPT.md`): 5-minute demo with exact
  commands for each step.
- **Screenshot checklist** (`docs/SCREENSHOT_CHECKLIST.md`): 10
  screenshot targets + Play Store notes (no secrets, no private code).
- **Release notes** (`docs/RELEASE_NOTES_v0.1.0.md`): v0.1.0-beta.1
  highlights, installation, requirements, known limitations, security
  notes, feedback instructions.
- **Release process** (`docs/RELEASE_PROCESS.md`): pre-release checks,
  versioning, tagging, Android release, rollback plan.
- **GitHub release checklist** (`docs/GITHUB_RELEASE_CHECKLIST.md`):
  step-by-step for creating the GitHub release.
- **Issue templates** (`.github/ISSUE_TEMPLATE/`): bug_report.md,
  beta_feedback.md, security_report.md (private disclosure).
- **Pull request template** (`.github/pull_request_template.md`):
  summary, testing, security impact, checklist (no secrets, no remote
  shell, no fake Z.ai sync, tests pass, docs updated).
- **Preflight script** (`scripts/release/preflight.sh`): runs secret
  scan + TS pipeline + Rust pipeline + Flutter analyze/test. Exits
  non-zero on any failure. STRICT_FLUTTER=1 to fail on missing Flutter.
- **Phase 12 docs** (`docs/PHASE_12_MVP_BETA_RELEASE.md`).

### Version alignment

All components at `0.1.0`:

- Root package.json: 0.1.0
- Mobile pubspec.yaml: 0.1.0+1
- Bridge Cargo.toml: 0.1.0 (workspace)
- API package.json: 0.1.0

Beta tag: `v0.1.0-beta.1`

### Added — Phase 11 Performance & Reliability (prior)

- **Session list pagination**: `GET /v1/sessions?limit=50&offset=0`.
  Default limit 50, max 200. Returns `totalCount`, `count`, `limit`,
  `offset`. Both InMemoryEventStore and PostgresEventStore support
  `listSessionSummariesPaginated()`.
- **Event timeline pagination**: `GET /v1/sessions/:sessionId/events?limit=200&offset=0&afterSequence=123`.
  Default limit 200, max 1000. `afterSequence` filters `sequence > N`
  for incremental fetch after WS reconnect. Returns `totalCount`,
  `count`, `limit`, `offset`, `afterSequence`. Both stores support
  `listBySessionPaginated()`.
- **Health/readiness**: `GET /health/ready` now checks store
  connectivity via `eventStore.size()`. Returns 503 if store is
  unreachable.
- **12 pagination tests** (`tests/pagination.test.ts`): session list
  pagination (default, limit+offset, reject >200, reject <1, reject
  negative offset), event timeline pagination (no params, limit,
  afterSequence, afterSequence+limit, reject >1000, beyond last event),
  health/ready store check.
- **Phase 11 docs** (`docs/PHASE_11_PERFORMANCE_RELIABILITY.md`):
  current bottlenecks, expected MVP load, what was fixed, what remains
  future work, verification results.
- **Mobile rendering verified**: `ListView.builder` used for session
  list + event timeline. Terminal output capped at 100 lines. Duplicate
  events handled by eventId dedup. Events sorted by sequence.
  `flutter analyze`: No issues found.

### Performance improvements

- Session list response size limited by pagination (default 50 sessions)
- Event timeline response size limited by pagination (default 200 events)
- `afterSequence` enables efficient incremental fetch without re-downloading
  the entire timeline after a WS reconnect

### Known remaining bottlenecks (documented in Phase 11 docs)

1. `listAllSessions()` in Postgres loads all events into memory
2. `listSessionSummariesPaginated()` derives all summaries then slices
3. Per-connection EventEmitter listener (O(N) per event for N subscribers)
4. JSONL buffer flush loads all events into memory
5. Mobile holds all events in `_eventsById` Map

### Added — Phase 10 Security Audit (prior)

- **Threat model** (`docs/THREAT_MODEL.md`): system overview, trust
  boundaries, assets, threats (critical/high/medium/low), mitigations,
  remaining risks, and recommended future controls.
- **Security hardening guide** (`docs/SECURITY_HARDENING.md`): local dev
  - hosted beta guidance, env vars, Z.ai key handling, Postgres
    hardening, Android release hardening, Bridge buffer, logging policy,
    prompt privacy, incident response.
- **Secret redaction utilities** (`services/api/src/security/redact.ts`):
  redactBearerToken, redactUrlCredentials, sanitizeError, redactSecrets.
  10 tests.
- **BETA_API_TOKEN** (`services/api/src/security/beta-token-auth.ts`):
  optional shared-secret beta gate. When set, protected endpoints
  require `Authorization: Bearer <token>`. Health endpoints always
  open. Token read from env at request time (not cached in config
  singleton). 7 tests.
- **Bridge --api-token flag** (global, env `GLM_COMMAND_API_TOKEN`):
  all API-calling commands (run, emit-test-event, flush-buffer,
  poll-decisions) send `Authorization: Bearer <token>` when configured.
  HttpEventSender::with_token() added.
- **Mobile API_TOKEN** (`--dart-define=API_TOKEN=...`): ApiClient
  attaches Authorization header when token is non-empty.
- **Secret scan script** (`scripts/security/check-secrets.sh`): scans
  for GitHub PATs, API keys, Bearer tokens, PEM keys, passwords,
  DATABASE_URL credentials, JWT secrets. Excludes .env.example + lock
  files. Passes clean.
- **Phase 10 docs** (`docs/PHASE_10_SECURITY_AUDIT.md`).
- **.env.example**: added BETA_API_TOKEN.

### Security audit results

- Android: only INTERNET + ACCESS_NETWORK_STATE, HTTPS-only release,
  keystores gitignored, no ZAI_API_KEY in mobile.
- Bridge: only local commands executed, no remote command path,
  decision poll read-only, token not logged.
- API: 1 MiB body limit, ZAI_API_KEY backend-only, provider errors
  sanitized, decision freeText bounded, schema validation, idempotency,
  optional BETA_API_TOKEN.
- Remaining risks: no auth, no rate limiting, no per-device identity,
  event log stores sensitive data, no encryption at rest.

### Added — Phase 9 Android Beta Packaging (prior)

- **Android project structure** (`apps/mobile/android/`): settings.gradle.kts,
  build.gradle.kts, app/build.gradle.kts, AndroidManifest.xml,
  MainActivity.kt, strings.xml, styles.xml, network_security_config.xml,
  launch_background.xml, key.properties.example.
- **App identity**: display name "GLM Command", applicationId
  `com.vampfay.glmcommand`, debug suffix `.debug`.
- **Original app icon** (`apps/mobile/assets/brand/icon.svg`): command-deck
  concept — abstract terminal window with pulse/status dot and agent node.
  NOT a Z.ai, OpenAI, or Google logo.
- **Network security config**: debug allows cleartext to 10.0.2.2/LAN;
  release requires HTTPS. Enforced via network_security_config.xml.
- **Permissions audit**: only INTERNET + ACCESS_NETWORK_STATE requested.
  No camera, microphone, location, contacts, SMS, storage, or notifications.
- **Settings screen** rewritten with: app identity, disclaimer, config
  info, privacy note, open source link. Added as third bottom-nav tab.
- **Build scripts** (`scripts/mobile/`): build-android-debug.sh,
  build-android-release-apk.sh, build-android-release-aab.sh. Scripts
  check for Flutter SDK, require HTTPS for release, warn about missing
  signing key.
- **Signing documentation** (`docs/ANDROID_SIGNING.md`): upload key
  creation, key.properties setup, Play App Signing enrollment, CI/CD
  guidance, troubleshooting.
- **Privacy policy draft** (`docs/PRIVACY_POLICY_DRAFT.md`): explains
  data flow (mobile → backend → Z.ai), no ZAI_API_KEY in mobile, no
  E2E encryption, user responsibilities, backend operator responsibilities.
- **Play Store draft copy** (`docs/PLAY_STORE_DRAFT.md`): app name, short
  - full description, disclaimer, beta warning, screenshots list, feature
    graphic concept, category, content rating, Data Safety notes.
- **Data Safety notes** (`docs/GOOGLE_PLAY_DATA_SAFETY_NOTES.md`):
  preparation worksheet for Play Console Data Safety form. Lists current
  data categories + future phases that may add categories.
- **Beta checklist** (`docs/ANDROID_BETA_CHECKLIST.md`): step-by-step
  guide for Play Console setup, internal/closed testing, tester
  instructions, rollback plan, known limitations.
- **Phase 9 docs** (`docs/PHASE_9_ANDROID_BETA_PACKAGING.md`): what's
  new, app identity, icon, permissions audit, network security, build
  commands, backend beta setup, disclaimer, release safety checklist.
- **.gitignore**: added `*.jks`, `*.keystore`, `key.properties`,
  `upload-keystore.jks`.

### App is clearly labelled as unofficial

- AndroidManifest.xml app_name = "GLM Command"
- strings.xml disclaimer = "GLM Command is an unofficial client..."
- Settings screen About card with disclaimer
- Privacy policy draft
- Play Store draft copy
- README

### Added — Phase 8 Real Z.ai / GLM-5.2 Provider Adapter (prior)

- **ZaiHttpClient** (`services/api/src/providers/zai/http-client.ts`):
  low-level HTTP client using native `fetch` (Node 22+). Handles
  Authorization header (never logged), AbortController timeout, SSE
  stream parsing, error normalization (ZaiApiError, ZaiConfigError,
  ZaiTimeoutError). Errors are sanitized — never include the API key.
- **ZaiProvider rewritten** (`services/api/src/providers/zai/adapter.ts`):
  real `chat()` and `chatStream()` implementations using the HTTP client.
  Calls `POST /chat/completions` on Z.ai's OpenAI-compatible API.
  Supports both non-streaming (JSON) and streaming (SSE) modes.
  Health check method for connectivity verification.
- **POST /v1/providers/zai/chat** (`services/api/src/routes/zai-provider.ts`):
  creates a GLM Command session, calls Z.ai, emits lifecycle events
  (session_started → session_status_changed → current_action_changed →
  agent_message → session_completed/session_failed). Returns sessionId,
  status, finalMessage, eventCount, provider metadata.
- **ZAI env vars**: ZAI_API_KEY (required), ZAI_BASE_URL (default
  https://api.z.ai/api/paas/v4; coding plan: /api/coding/paas/v4),
  ZAI_MODEL (default glm-5.2), ZAI_TIMEOUT_MS (default 120000),
  ZAI_STREAMING_ENABLED (default true). Backward-compatible with old
  ZAI_API_BASE_URL and ZAI_DEFAULT_MODEL.
- **ZAI_CAPABILITY_MATRIX.md updated**: filled in from official Z.ai docs.
  Chat/streaming/GLM-5.2/base URLs marked SUPPORTED. Web Chat sync,
  sandbox, cookies, private endpoints marked FORBIDDEN.
- **17 mocked API tests** (`tests/zai-provider.test.ts`): uses a mock
  HTTP server to intercept Z.ai calls. Tests validation, non-streaming
  success, streaming success, provider failure, existing session, API key
  safety (sent as Bearer, not in response, not in errors), configurable
  model.
- **Gated real Z.ai integration test** (`tests/zai-integration.test.ts`):
  skipped by default. Run with RUN_ZAI_TESTS=1 + ZAI_API_KEY. Sends a
  tiny prompt, verifies response + events, verifies key is not leaked.
- **Mobile GLM Chat screen** (`features/chat/chat_screen.dart`): simple
  prompt input → "Start GLM Session" → navigates to Agent Live View.
  Bottom navigation with Command + GLM Chat tabs.
- **Phase 8 docs** (`docs/PHASE_8_ZAI_PROVIDER_ADAPTER.md`): supported/
  unsupported capabilities, env vars, API endpoints, event mapping,
  mock test instructions, real Z.ai test instructions, security, known
  limitations.

### Security

- API key read from ZAI_API_KEY env var only. Never sent to mobile.
- Never logged. Error messages sanitized (Bearer ***).
- Never in error response bodies.
- No Web Chat sync, no cookies, no private endpoints (FORBIDDEN).
- Event log stores prompts/responses — users warned not to paste secrets.

### Added — Phase 7 Decision Centre (prior)

- **DecisionResponse model + validation** (`services/api/src/store/decision-response.ts`):
  typed user responses to `decision_required` events. responseType is
  `option_selected | rejected | free_text`. freeText bounded to 4000 chars.
  selectedOptionId must match an option from the original decision.
  Never carries raw shell commands.
- **DecisionResponseStore interface** — extends EventEmitter for in-process
  realtime fan-out. Two implementations:
  - `InMemoryDecisionResponseStore` (default, for tests/dev)
  - `PostgresDecisionResponseStore` (durable, with UNIQUE(session_id,
    decision_id) for one-response-per-decision enforcement)
- **Drizzle schema** (`services/api/src/db/schema/decision-responses.ts`):
  decision_responses table with response_id, session_id, decision_id,
  bridge_id, response_type, selected_option_id, free_text, created_by_device,
  status, created_at. Unique indexes on response_id and (session_id,
  decision_id).
- **SQL migration** (`services/api/db/migrations/0002_decision_responses.sql`):
  raw SQL with CREATE IF NOT EXISTS + indexes. Idempotent.
- **API routes** (`services/api/src/routes/decisions.ts`):
  - `POST /v1/sessions/:sessionId/decisions/:decisionId/responses` — record
    a response. Validates decision exists, option is valid, freeText length.
    Returns 201/400/404/409.
  - `GET /v1/sessions/:sessionId/decisions/:decisionId/responses` — list
    responses for a decision.
  - `GET /v1/bridge/sessions/:sessionId/decision-responses` — Bridge poll
    endpoint (read-only).
- **WebSocket broadcast** — when a decision response is recorded, a
  `decision_response` frame is pushed to all WS subscribers of that session.
  Separate from `event` frames (decision responses are user actions, not
  AgentEvents).
- **Bridge `poll-decisions` command** (`crates/bridge/src/bridge/decisions.rs`):
  read-only fetch of decision responses. Prints structured output. Does
  NOT execute anything. 3 Rust tests for response deserialization.
- **Mobile DecisionCard refactor** — now a StatefulWidget with:
  - Option selection (tap to select, radio-style)
  - Free-text field (≤ 4000 chars)
  - Three action buttons: Submit Option, Send Text, Reject
  - Recorded-response display with green check
  - Loading + error states per decision
  - Pre-loads existing responses via `getDecisionResponses`
  - Updates optimistically after successful POST
- **Mobile ApiClient extensions** — `getDecisionResponses()`,
  `submitDecisionResponse()`, `DecisionResponse` model.
- **API tests** (`services/api/tests/decision-responses.test.ts`): 15 tests
  covering option selection, rejection, free-text, missing decision (404),
  invalid responseType, missing selectedOptionId, missing freeText,
  oversized freeText, invalid optionId, one-response-per-decision (409),
  listing by decision, bridge poll endpoint, non-object body.
- **Phase 7 docs** (`docs/PHASE_7_DECISION_CENTRE.md`): safety boundary,
  API endpoints, schema, mobile behavior, bridge poll command, smoke tests,
  known limitations.

### Safety boundary (documented)

- Mobile decisions are typed protocol operations only.
- Mobile/API/Bridge never execute arbitrary shell commands.
- selectedOptionId must match an option from the original decision.
- freeText is bounded (≤ 4000 chars).
- Decision must exist in the session event log before accepting a response.
- Bridge `poll-decisions` is read-only — no execution, no state mutation.

### Added — Phase 6 Agent Live View Polish (prior)

- **10 new widget files** under `apps/mobile/lib/features/sessions/widgets/`:
  - `session_status_header.dart`: color-coded status pulse, sessionId,
    status chip, provider/model/bridge/timestamps.
  - `current_action_card.dart`: latest `current_action_changed` payload
    with empty state.
  - `command_summary_card.dart`: command (monospace), exit code badge,
    duration, failure reason banner. Tinted red/green on fail/success.
  - `terminal_output_card.dart`: monospace output stream from
    `agent_message` events. stderr lines (prefixed `[stderr]`) in red.
    Last 100 lines with "⋯ N earlier lines hidden ⋯" indicator.
  - `event_timeline.dart`: all 12 event types, type-colored dots,
    sequence + timestamp, friendly labels. Failed/completed/decision
    events tinted.
  - `session_metadata_card.dart`: latest event type, last update, total
    events, failure reason.
  - `plan_card.dart`: plan steps with completed/active/pending/failed/
    skipped icons.
  - `test_progress_card.dart`: passed/failed/skipped/total stats +
    progress bar + current test.
  - `files_changed_card.dart`: file path, change kind icon, +/− counts.
  - `decision_card.dart`: decision title, priority, options (display
    only — Phase 7 adds actions).
- **Refactored `session_detail_screen.dart`** to compose all widgets into
  a rich Agent Live View. Extracts typed events (CurrentActionChanged,
  CommandStarted, CommandCompleted, AgentMessage, PlanUpdated,
  TestProgress, FileChanged, DecisionRequired) from the event list.
- **Polished `command_screen.dart`** session cards: status dot (pulsing
  if running), status chip, bridge ID, last update time, info line
  (failure reason → current action → command → "No action yet"), mini
  chips (event count, latest event type, exit code, model). Failed
  sessions tinted red, completed tinted green.
- **Extended `status_colors.dart`** with shared helpers: `statusColor`,
  `eventTypeColor`, `statusLabel`, `formatTime`, `formatDateTime`,
  `formatDuration`.
- **Phase 6 docs** (`docs/PHASE_6_AGENT_LIVE_VIEW.md`): screen structure
  diagram, event-to-UI mapping table, command demos, known limitations.

### Event-to-UI mapping

| Event type             | Widget                                                     |
| ---------------------- | ---------------------------------------------------------- |
| session_started        | SessionStatusHeader (provider, model, startedAt)           |
| session_status_changed | SessionStatusHeader (status)                               |
| current_action_changed | CurrentActionCard                                          |
| plan_updated           | PlanCard                                                   |
| command_started        | CommandSummaryCard (command, cwd)                          |
| command_completed      | CommandSummaryCard (exit code, duration)                   |
| file_changed           | FilesChangedCard                                           |
| decision_required      | DecisionCard (display only)                                |
| agent_message          | TerminalOutputCard (stderr in red)                         |
| session_completed      | SessionStatusHeader + SessionMetadataCard                  |
| session_failed         | SessionStatusHeader + SessionMetadataCard (failure reason) |
| test_progress          | TestProgressCard                                           |
| UnknownEvent           | EventTimeline (generic row, no crash)                      |

### Added — Phase 4 durable backend (prior)

- **PostgresEventStore** (`services/api/src/store/postgres-event-store.ts`):
  durable event log backed by PostgreSQL via Drizzle ORM. SERIALIZABLE
  transactions for atomic high-water check + insert. Idempotency via
  `UNIQUE (bridge_id, event_id)`. Survives API restarts.
- **EventStore interface is now async** — `ingest()`, `listBySession()`,
  etc. return Promises. Both `InMemoryEventStore` and `PostgresEventStore`
  conform. Routes and WS handlers updated to `await` all store calls.
- **Store factory** (`services/api/src/store/index.ts`): selects
  InMemoryEventStore (default) or PostgresEventStore based on
  `EVENT_STORE` env var. Fails fast if `postgres` is requested without
  a valid `DATABASE_URL` — no silent fallback to memory.
- **Drizzle schema** (`services/api/src/db/schema/agent-events.ts`):
  `agent_events` table with BIGSERIAL id, event envelope columns, JSONB
  payload, denormalised provider/model, created_at. Unique index on
  (bridge_id, event_id) for idempotency. Indexes on session_id, bridge_id,
  event_type, timestamp, created_at, (session_id, timestamp).
- **SQL migration** (`services/api/src/db/migrations/0001_agent_events.sql`):
  raw SQL with `CREATE TABLE IF NOT EXISTS` + `CREATE INDEX IF NOT EXISTS`.
  Idempotent.
- **Standalone migration runner** (`services/api/src/db/run-migrations.ts`):
  tracks applied migrations in a `__migrations` table. Run via
  `pnpm --filter @glm-command/api db:migrate:sql`. Migrations also run
  automatically on API startup in postgres mode.
- **Docker Compose** (`docker-compose.yml`): Postgres 17 + optional Redis
  for local dev. `docker compose up -d postgres` to start.
- **Postgres integration tests** (`services/api/tests/postgres-integration.test.ts`):
  8 tests gated by `RUN_POSTGRES_TESTS=1`. Cover ingest, idempotency,
  sequence regression, ordering, summary derivation, persistence across
  store restart, listAllSessions. Skip gracefully when Postgres is not
  available.
- **EVENT_STORE env var**: `memory` (default) or `postgres`. DOCUMENT_URL
  validated to be a Postgres URL (starts with `postgres://`).
- **Phase 4 docs** (`docs/PHASE_4_DURABLE_BACKEND.md`): architecture,
  schema, env vars, setup, migration commands, smoke tests, rollback
  notes, known limitations.

### API behavior changes

- All EventStore methods are now async. Existing tests updated to `await`.
- API startup runs migrations automatically when `EVENT_STORE=postgres`.
- API shutdown closes the DB pool gracefully.
- No silent fallback: if `EVENT_STORE=postgres` but `DATABASE_URL` is
  missing/invalid/unreachable, the API fails fast with a clear error.

### Added — Phase 5 real mobile command centre (prior)

- **`GET /v1/sessions`** — list derived session summaries, sorted by
  `updatedAt` descending. Returns `{ count, sessions: SessionSummary[] }`.
- **`GET /v1/sessions/:sessionId`** — derived summary for one session.
  Returns 404 for unknown sessions.
- **SessionSummary derivation** (`services/api/src/store/session-summary.ts`):
  derives status, provider, model, startedAt, updatedAt, completedAt,
  latestEventType, latestEventTimestamp, eventCount, currentAction,
  command, exitCode, failureReason from the event log. No duplicate
  state — the event log remains the source of truth.
- **EventStore extensions**: `listSessionIds()` and `listAllSessions()`
  expose sessions for derivation.
- **Mobile ApiClient** (`apps/mobile/lib/core/network/api_client.dart`):
  typed REST client with `listSessions()`, `getSession()`,
  `getSessionEvents()`. Includes `SessionSummary` model mirroring the
  API shape.
- **Mobile SessionEventStream** (`apps/mobile/lib/core/realtime/event_stream.dart`):
  REST backfill on connect, WebSocket for live updates, automatic
  reconnect every 3 seconds, dedup by `eventId`, emits sorted event
  list. Exposes `state` stream (connecting/connected/reconnecting).
- **Mobile CommandScreen** (`features/command/command_screen.dart`):
  real session list with loading/empty/error/loaded states, status-
  colored cards, auto-refresh every 3s, tap to open detail.
- **Mobile SessionDetailScreen** (`features/sessions/session_detail_screen.dart`):
  summary header (status, command, exitCode, failureReason, bridge,
  model), live event timeline (newest first), connection-state badge,
  stderr events in red monospace, completed/failed events tinted.
- **API tests** for session summary derivation (13 tests) + endpoint
  integration (7 tests). 57 API tests total.
- **Phase 5 docs** (`docs/PHASE_5_MOBILE_COMMAND_CENTRE.md`): endpoint
  reference, session summary field derivation table, mobile screen
  descriptions, run instructions, Android emulator note, smoke tests,
  known limitations.

### Session summary fields

| Field                                     | Derivation                                           |
| ----------------------------------------- | ---------------------------------------------------- |
| `status`                                  | `completed` / `failed` / `running` / `pending`       |
| `provider`, `model`                       | from `session_started`                               |
| `startedAt`                               | timestamp of `session_started`                       |
| `updatedAt`                               | timestamp of latest event                            |
| `completedAt`                             | timestamp of `session_completed` or `session_failed` |
| `latestEventType`, `latestEventTimestamp` | from the last event                                  |
| `eventCount`                              | number of events                                     |
| `currentAction`                           | from latest `current_action_changed`                 |
| `command`                                 | from latest `command_started`                        |
| `exitCode`                                | from latest `command_completed`                      |
| `failureReason`                           | from `session_failed.payload.error.message`          |

### Added — Phase 3 real Bridge daemon (prior)

- **`glm-bridge run`** — supervises a local command: spawns the child
  process, captures stdout/stderr line-by-line, emits lifecycle events
  (session_started → session_status_changed → current_action_changed →
  command_started → agent_message per output line → command_completed →
  session_completed or session_failed). Events are sent to the API via
  HTTP POST with bounded retry.
- **`glm-bridge daemon`** — simple long-running placeholder. Prints
  bridge identity + API target, waits for Ctrl+C. Full device registration
  lands in a later phase.
- **`glm-bridge flush-buffer`** — sends all buffered events to the API.
  Reports total/sent/dropped/remaining counts. Stops on first transient
  failure to preserve event ordering.
- **SessionEventBuilder** (`crates/bridge/src/bridge/session.rs`) — owns
  sequence numbers + eventIds for one session. `build(kind)` increments
  the sequence exactly once per event. 4 unit tests.
- **HttpEventSender** (`crates/bridge/src/bridge/sender.rs`) — POSTs
  events to `/v1/bridge/events` with bounded retry (3 attempts, 250ms →
  500ms → 1s exponential backoff). Returns `Accepted`, `Buffered`
  (transient failure — caller should buffer), or `Dropped` (409/400 —
  stale/malformed, no retry). 5 unit tests.
- **JsonlBuffer** (`crates/bridge/src/bridge/buffer.rs`) — append-only
  JSONL file at `.glm-command/bridge-buffer.jsonl`. Survives process
  restart. Malformed lines are skipped with a warning, not fatal.
  `flush_to_sender()` replays events in order, stops on first transient
  failure, drops stale events (409). 7 unit tests.
- **Supervisor** (`crates/bridge/src/bridge/supervisor.rs`) — spawns
  child process, reads stdout/stderr concurrently, emits events live,
  waits for exit, emits final lifecycle events. BoundedBuffer keeps the
  tail of output for the preview field. 5 unit tests.
- **Daemon** (`crates/bridge/src/bridge/daemon.rs`) — placeholder daemon
  that prints bridge identity and waits for Ctrl+C.
- **Phase 3 docs** (`docs/PHASE_3_BRIDGE_DAEMON.md`) — command reference,
  event mapping table, buffer behavior, architecture diagram, smoke test
  steps (success/fail/buffer), security boundaries, known limitations.

### Event mapping (no protocol changes)

Phase 3 uses the existing 12 event types from Phase 2. No new fields:

- stdout lines → `agent_message` with `role: "agent"`, `content: "<line>"`
- stderr lines → `agent_message` with `role: "agent"`, `content: "[stderr] <line>"`
- exit 0 → `session_completed` with `summary: "Command completed successfully"`
- exit ≠ 0 → `session_failed` with `error.code: "E_COMMAND_NONZERO"`

### Security boundaries (documented)

- The Bridge only runs commands typed locally by the user.
- Mobile cannot execute arbitrary shell commands.
- API cannot execute arbitrary shell commands.
- Remote command execution is intentionally out of scope.
- Future approval actions map to typed protocol operations, not raw shell.

### Added — Phase 2 protocol lockdown (prior)

- **12 JSON fixtures** at `packages/protocol/fixtures/events/` — one per
  AgentEvent type. Each fixture has a unique `eventId` (`evt_fix_0001` …
  `evt_fix_0012`), uses the current `PROTOCOL_VERSION`, and has a filename
  matching its `eventType`.
- **Protocol fixture tests** (`packages/protocol/tests/fixtures.test.ts`):
  35 tests covering fixture count, filename/eventType match, eventId
  uniqueness, per-type payload invariants, and all rejection paths (wrong
  protocolVersion, missing payload, unknown eventType, malformed timestamp,
  missing eventId, payload/eventType mismatch).
- **Rust protocol mirror extended to all 12 event types**
  (`crates/bridge/src/protocol/mod.rs`): typed payload structs for every
  variant, `camelCase` JSON serialization matching the TS schema, snake_case
  enum tags. Removed the old `build_session_started_event` helper.
- **Rust fixture round-trip tests** (`crates/bridge/tests/protocol.rs`):
  13 tests that load every JSON fixture from `packages/protocol/fixtures/`,
  deserialize into `AgentEvent`, re-serialize, deserialize again, and assert
  envelope invariants. Also verifies camelCase payload field names and that
  unknown eventTypes fail to deserialize.
- **Bridge `emit-test-event` supports all 12 event types**: the
  `--event-type` flag now accepts any of the 12 canonical snake_case tags
  (or kebab-case equivalents). Each variant has a minimal-but-realistic
  payload in `build_test_event()`.
- **API fixture tests** (`services/api/tests/fixtures.test.ts`): 21 tests
  that ingest every fixture, verify retrieval of all 12 event types in one
  session, verify mutations are rejected (wrong protocolVersion, missing
  payload, mutated field type), verify idempotency (including the
  spec-clarified rule that idempotency is checked BEFORE sequence
  regression), verify ordering, and verify every event type is broadcast to
  realtime subscribers.
- **Flutter parser extended to all 12 event types**
  (`apps/mobile/lib/protocol/agent_event.dart`): sealed class hierarchy with
  one variant per event type + `UnknownEvent` fallback. Each variant
  provides a `displayLabel` for the timeline. The Command screen's
  `_EventBadge` now color-codes all 12 types.
- **Phase 2 docs** (`docs/PHASE_2_PROTOCOL_LOCKDOWN.md`): canonical event
  list, payload summary per type, fixture location, how to run TS + Rust
  tests, how to emit each event type from the bridge, ingestion semantics
  (idempotency-before-regression), Flutter displayLabel examples, known
  limitations.
- **README phase status** updated: Phase 2 = 🟢 done.

### Confirmed ingestion semantics

- Idempotency is checked BEFORE sequence regression. Re-posting an exact
  duplicate `(bridgeId, eventId)` returns `200 duplicate` even if the
  session's high-water mark has advanced past the event's sequence.
- A DIFFERENT event with an old sequence is rejected as `409
sequence_regression`.
- Equal-or-higher sequences are accepted; the high-water mark advances.

### Added — Phase 0.5 hello slice (prior)

- **Protocol validation** (`packages/protocol/src/validation.ts`): zod schemas
  for all 12 AgentEvent variants + `parseAgentEvent()` helper. Extracted
  `PROTOCOL_VERSION` to its own `version.ts` leaf module to break a circular
  import.
- **API in-memory event store** (`services/api/src/store/event-store.ts`):
  idempotent ingestion keyed by `(bridgeId, eventId)`, per-session high-water
  mark for sequence-regression detection, EventEmitter for realtime fan-out.
  Interface shaped so Postgres can replace it in Phase 4.
- **API ingestion endpoint** `POST /v1/bridge/events`: zod-validated,
  idempotent (201 created / 200 duplicate), rejects sequence regression (409).
- **API retrieval endpoint** `GET /v1/sessions/:sessionId/events`: ordered by
  sequence ascending.
- **API realtime stream** `WS /v1/sessions/:sessionId/stream`: on connect
  sends `stream_open` + `history`, then pushes `event` frames for new
  ingested events. Also added `WS /ws/health` ping/pong endpoint.
- **Bridge `emit-test-event` subcommand** (`crates/bridge/src/bridge/mod.rs`):
  constructs a valid `AgentEvent` with UUIDv7 id + ISO 8601 timestamp, POSTs
  to `/v1/bridge/events`. Supports `--session-id`, `--bridge-id`,
  `--event-type {session_started,current_action_changed}`, `--sequence`.
- **Rust protocol refactor** (`crates/bridge/src/protocol/mod.rs`): typed
  payloads on `SessionStarted` and `CurrentActionChanged`, camelCase JSON
  output matching the TS schema. Verified by round-trip serialization tests.
- **Flutter mobile Command screen**: connects to
  `WS /v1/sessions/demo-session/stream`, renders session header (session id,
  event count, live-stream indicator) and a timeline of event cards. API base
  URL configurable via `--dart-define=API_BASE_URL=...` (defaults to
  `http://localhost:3000`; use `http://10.0.2.2:3000` for Android emulator).
- **API tests** (`services/api/tests/events.test.ts`): 13 tests covering
  validation, ingestion, idempotency, sequence regression, ordering,
  per-session isolation, and unknown-session retrieval.
- **Protocol validation tests** (`packages/protocol/tests/validation.test.ts`):
  11 tests covering all rejection paths (missing fields, wrong protocolVersion,
  unknown eventType, payload mismatch, non-object input).
- **Phase 0.5 docs** (`docs/PHASE_0_5_HELLO_SLICE.md`): how to run the slice,
  endpoint reference, troubleshooting table, known limitations.

### Changed

- Default API port: `8080` → `3000` (matches the spec and avoids conflicts
  with common dev proxies on 8080).
- `eslint.config.js`: added Node globals (`Buffer`, `URLSearchParams`).
- Root `package.json`: added `"type": "module"` to silence an eslint
  reparsing warning.

### Added — Phase 0 + Phase 1 scaffolding (prior)

- Monorepo structure: `apps/mobile`, `services/api`, `crates/bridge`, `packages/protocol`, `packages/instruments`, `docs/`
- Root tooling: pnpm workspace, turbo, tsconfig base, Cargo workspace, rust-toolchain, prettier, editorconfig, eslint flat config
- Root docs: `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE` (MIT)
- `docs/ZAI_CAPABILITY_MATRIX.md` — Phase 0 template (to be filled in before any production Z.ai integration code)
- `docs/ARCHITECTURE.md` — component diagram, data flow, security summary
- `docs/DECISIONS.md` — ADR log initialized (8 ADRs)
- `packages/protocol` — TypeScript event schemas (`AgentEvent` union, 12 event types from Phase 2 spec) + domain models + `ProviderAdapter` interface + capability flags
- `packages/instruments` — telemetry stubs (`HumanWaitIdleTimePrevented` metric definition + helper + tests)
- `services/api` — Fastify skeleton, `/health` + `/health/ready` endpoints, WebSocket server stubs (`/ws/bridge`, `/ws/mobile`), Drizzle config (no schema yet), simulated provider, Z.ai provider stub
- `crates/bridge` — Rust binary (`glm-bridge`), `clap` CLI (`start`, `status`, `sessions`, `version`), tracing init, protocol mirror module with round-trip serialization tests
- `apps/mobile` — Flutter project skeleton (pubspec + lib structure; `flutter pub get` will work when cloned locally). Dark-first calm theme. Command screen placeholder.
- `.github/workflows/ci.yml` — lint + typecheck + test for TS; `cargo check` + `cargo clippy` + `cargo test` for Rust; `flutter analyze` for mobile

### Not yet implemented

- Phase 0.5: "Hello slice" end-to-end test
- Phase 2: full Agent Protocol with serialization tests
- Phase 3: real Bridge process lifecycle (currently a stub)
- Phase 4: real backend ingestion + Postgres schema + Redis Pub/Sub
- Phase 5+: Flutter UI
- Phase 8: real Z.ai provider adapter (blocked on Phase 0 capability matrix completion)
- Phase 10: security audit
- Phase 12: MVP release

## [0.1.0] — when MVP ships

TBD.
