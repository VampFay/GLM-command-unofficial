# Phase 2 — Protocol Lockdown

Locks the AgentEvent protocol across all four implementations:

1. **TypeScript protocol package** (`packages/protocol`) — canonical source of truth.
2. **API validation** (`services/api`) — zod schemas consumed from the protocol package.
3. **Rust bridge protocol mirror** (`crates/bridge/src/protocol/`).
4. **Flutter mobile parser** (`apps/mobile/lib/protocol/agent_event.dart`).

Plus a shared set of **JSON fixtures** (`packages/protocol/fixtures/events/`) used by both the TS and Rust test suites to verify cross-language round-trip compatibility.

## Canonical event list (12 types)

| eventType                | Payload summary                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `session_started`        | `provider`, `model`, `projectId`, `title`, `initialPlan: string[]`                                                |
| `session_status_changed` | `from`, `to`, `reason: string \| null`                                                                            |
| `current_action_changed` | `action`, `detail: string \| null`                                                                                |
| `plan_updated`           | `steps: Array<{ label, status: 'pending' \| 'active' \| 'completed' \| 'skipped' \| 'failed' }>`                  |
| `command_started`        | `commandId`, `command`, `cwd: string \| null`                                                                     |
| `command_completed`      | `commandId`, `exitCode: number \| null`, `signal: string \| null`, `durationMs`, `stdoutPreview`, `stderrPreview` |
| `file_changed`           | `filePath`, `changeKind: 'read' \| 'modified' \| 'created' \| 'deleted'`, `linesAdded`, `linesRemoved`, `diffId`  |
| `decision_required`      | `decisionId`, `kind`, `priority`, `title`, `summary`, `options[]`, `attachments[]`, `deadline`                    |
| `agent_message`          | `role: 'agent' \| 'user'`, `content`, `decisionId: string \| null`                                                |
| `session_completed`      | `summary`, `filesModified`, `filesCreated`, `filesDeleted`, `testsPassed`, `testsFailed`, `durationMs`            |
| `session_failed`         | `error: { code, message, detail }`, `partial: { filesModified, commandsExecuted }`                                |
| `test_progress`          | `runner`, `passed`, `failed`, `skipped`, `total`, `current: string \| null`                                       |

Every event shares the envelope:

```jsonc
{
  "eventId": "evt_...", // UUIDv7
  "sequence": 1, // 1-indexed, monotonic per session
  "sessionId": "ses_...",
  "bridgeId": "brg_...",
  "timestamp": "2026-01-01T00:00:00.000Z", // ISO 8601 UTC
  "protocolVersion": "0.1.0",
  "eventType": "session_started",
  "payload": {/* ... */},
}
```

## Fixtures

Location: `packages/protocol/fixtures/events/`

| File                          | eventType                | sequence |
| ----------------------------- | ------------------------ | -------- |
| `session_started.json`        | `session_started`        | 1        |
| `session_status_changed.json` | `session_status_changed` | 2        |
| `current_action_changed.json` | `current_action_changed` | 3        |
| `plan_updated.json`           | `plan_updated`           | 4        |
| `command_started.json`        | `command_started`        | 5        |
| `command_completed.json`      | `command_completed`      | 6        |
| `file_changed.json`           | `file_changed`           | 7        |
| `decision_required.json`      | `decision_required`      | 8        |
| `agent_message.json`          | `agent_message`          | 9        |
| `session_completed.json`      | `session_completed`      | 10       |
| `session_failed.json`         | `session_failed`         | 11       |
| `test_progress.json`          | `test_progress`          | 12       |

Each fixture filename matches its `eventType`. All eventIds are unique (`evt_fix_0001` … `evt_fix_0012`). All use the current `PROTOCOL_VERSION` (`0.1.0`).

## How to run tests

### TypeScript

```bash
# All TS tests (includes protocol + API + instruments)
pnpm test

# Just protocol (fixtures + validation + events)
pnpm --filter @glm-command/protocol test

# Just API (fixture ingestion, idempotency, ordering, realtime)
pnpm --filter @glm-command/api test
```

### Rust

```bash
cargo test --all
```

The Rust test suite at `crates/bridge/tests/protocol.rs` reads the same JSON fixtures from `packages/protocol/fixtures/events/` and verifies:

- All 12 fixtures load and deserialize into `AgentEvent`.
- Each fixture's filename matches its `event_type()`.
- All eventIds are unique.
- All fixtures use the current `PROTOCOL_VERSION`.
- Every fixture round-trips through `serialize → deserialize → serialize` without loss.
- The `event_type()` helper returns the canonical snake_case tag for every variant.
- CamelCase field names are preserved in JSON (e.g. `projectId`, not `project_id`).
- Unknown `eventType` values fail to deserialize.

## How to emit each event type from the bridge

```bash
# Build once:
cargo build --release --all

# All 12 types — accept snake_case (canonical) or kebab-case:
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type session_started --sequence 1
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type session_status_changed --sequence 2
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type current_action_changed --sequence 3
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type plan_updated --sequence 4
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type command_started --sequence 5
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type command_completed --sequence 6
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type file_changed --sequence 7
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type decision_required --sequence 8
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type agent_message --sequence 9
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type session_completed --sequence 10
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type session_failed --sequence 11
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type test_progress --sequence 12
```

The transmitted `eventType` field in the JSON payload always matches the canonical snake_case value, regardless of how the CLI accepted it.

## End-to-end smoke (all 12 types)

```bash
# Terminal 1: API
pnpm api:dev

# Terminal 2: emit all 12 events
for et in session_started session_status_changed current_action_changed plan_updated \
          command_started command_completed file_changed decision_required \
          agent_message session_completed session_failed test_progress; do
  ./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 \
    --session-id demo-session --event-type "$et" --sequence $((RANDOM % 100 + 100))
done

# Verify all 12 stored
curl http://localhost:3000/v1/sessions/demo-session/events | jq '.count'
# → 12

# Terminal 3: Flutter
cd apps/mobile && flutter run
# → Command screen shows 12 cards with type-coloured dots and friendly labels.
```

## Ingestion semantics (confirmed by Phase 2 tests)

1. **Idempotency is checked BEFORE sequence regression.** Re-posting an exact duplicate `(bridgeId, eventId)` returns `200 duplicate` even if the session's high-water mark has advanced past the event's sequence. This means a bridge can safely retry delivery of an older event without it being rejected as regression.
2. **A different event with an old sequence is rejected.** A new eventId whose sequence is below the session's high-water mark returns `409 sequence_regression`.
3. **Equal-or-higher sequences are accepted.** The high-water mark is updated to the new sequence on success.

## Flutter parser

`apps/mobile/lib/protocol/agent_event.dart` defines a sealed class hierarchy with one variant per event type, plus an `UnknownEvent` fallback. `AgentEvent.fromJson(json)` switches on `eventType` and constructs the appropriate variant; unknown types produce `UnknownEvent` rather than throwing, so the timeline never crashes on a future protocol addition.

Each variant provides a `displayLabel` for the timeline:

| eventType                | Example label                                                                 |
| ------------------------ | ----------------------------------------------------------------------------- |
| `session_started`        | `Session started: Auth Audit (glm-4.6)`                                       |
| `session_status_changed` | `Status: pending → running`                                                   |
| `current_action_changed` | `Reading src/auth/guard.rs — Inspecting token validation.`                    |
| `plan_updated`           | `Plan: 4 steps — active: Apply fix`                                           |
| `command_started`        | `Run: cargo test --workspace`                                                 |
| `command_completed`      | `Command done (exit 0, 15.2s)`                                                |
| `file_changed`           | `modified: src/auth/guard.rs (+47/-21)`                                       |
| `decision_required`      | `⚠ Decision: Breaking API change required`                                    |
| `agent_message`          | `agent: Refactoring AuthGuard. Will run tests next.`                          |
| `session_completed`      | `✓ Completed: Authentication architecture refactored. · 428 tests passed`     |
| `session_failed`         | `✗ Failed: Agent encountered a kernel compatibility issue. (E_KERNEL_COMPAT)` |
| `test_progress`          | `cargo: 320/326 passed, 2 failed · running: verify_merkle_commitment`         |

## Known limitations

1. **Hand-mirrored Flutter types.** `apps/mobile/lib/protocol/agent_event.dart` is hand-written. Phase 2.5 will generate it from the TS package via `quicktype` or a custom codegen step. Drift between TS and Dart is currently caught only by code review.
2. **No cross-language fixture generation.** Fixtures are hand-authored JSON. A future improvement: generate them from the TS types via `zod-to-json-example`, then Rust + Flutter tests consume the generated files.
3. **In-memory store** unchanged from Phase 0.5 — events still lost on API restart. Phase 4 adds Postgres.
4. **No auth** on `POST /v1/bridge/events`. Phase 3.
5. **No WebSocket reconnect** for the mobile client. Phase 4.
6. **Flutter SDK not in dev container** — `apps/mobile` is verified by code review. Run `flutter pub get && flutter analyze` locally.
