# Changelog

All notable changes to GLM Command are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added — Phase 0.5 hello slice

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
