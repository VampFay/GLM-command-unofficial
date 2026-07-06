# Phase 0.5 — Hello Slice

The first real end-to-end vertical slice: a Bridge emits a test agent event → the API receives, validates, and persists it → the API streams it to connected clients → the mobile app displays it on the Command screen.

This proves the architecture works before we build any of the heavy features (Phase 2 onwards).

## What's implemented

| Component           | Change                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/protocol` | New `validation.ts` with zod schemas + `parseAgentEvent()`. Extracted `PROTOCOL_VERSION` to `version.ts` to break a circular import.                                                                                                                                |
| `services/api`      | New in-memory `EventStore` (`src/store/event-store.ts`). New `POST /v1/bridge/events` ingestion endpoint. New `GET /v1/sessions/:sessionId/events` retrieval endpoint. New `WS /v1/sessions/:sessionId/stream` realtime endpoint. Default port changed 8080 → 3000. |
| `crates/bridge`     | Refactored `protocol/mod.rs` to produce JSON that matches the TS schema (camelCase envelope, typed payloads). Added `emit-test-event` subcommand. New `reqwest` dependency.                                                                                         |
| `apps/mobile`       | New `core/config.dart` (API base URL). New `protocol/agent_event.dart` (hand-mirrored types). New `core/realtime/event_stream.dart` (WebSocket client). Rewrote `features/command/command_screen.dart` to subscribe to the demo session and render a live timeline. |

## Endpoints

### `POST /v1/bridge/events`

Ingest a single `AgentEvent`. Request body = full event envelope.

**Responses**:

- `201 Created` — `{ status: "created", eventId, sessionId, sequence }`
- `200 OK` — `{ status: "duplicate", eventId, message }` (idempotent re-delivery)
- `400 Bad Request` — `{ error: "invalid_event", message }` (failed zod validation)
- `409 Conflict` — `{ error: "sequence_regression", ... }` (sequence below session high-water)

### `GET /v1/sessions/:sessionId/events`

Returns all events for the session, ordered by sequence ascending.

**Response** (200):

```json
{
  "sessionId": "demo-session",
  "count": 2,
  "events": [/* AgentEvent[] */]
}
```

### `WS /v1/sessions/:sessionId/stream`

Subscribes the client to realtime events for the session.

On connect, the server sends:

1. `{ type: "stream_open", sessionId, timestamp }`
2. `{ type: "history", sessionId, count, events }` (if any prior events exist)

Then for each new event ingested: 3. `{ type: "event", sessionId, event }`

### `WS /ws/health`

Connectivity check. Send a text message `"ping"` → receive `"pong"`.

## How to run the slice

### 1. Start the API

```bash
cd GLM-command-unofficial
pnpm install
pnpm --filter @glm-command/protocol build   # one-time, or `pnpm build`
pnpm api:dev                                 # → http://localhost:3000
```

Smoke check:

```bash
curl http://localhost:3000/health
# {"status":"ok","service":"glm-command-api","timestamp":"..."}
```

### 2. Emit a test event from the Bridge

```bash
# Build the bridge binary (from repo root):
cargo build --release --all

# Emit a SessionStarted event:
./target/release/glm-bridge emit-test-event \
  --api-url http://localhost:3000 \
  --session-id demo-session \
  --sequence 1

# Emit a CurrentActionChanged event:
./target/release/glm-bridge emit-test-event \
  --api-url http://localhost:3000 \
  --session-id demo-session \
  --event-type current_action_changed \
  --sequence 2
```

Expected output for each emit:

```
→ POST http://localhost:3000/v1/bridge/events  (eventType=..., sequence=..., eventId=...)
← 201 Created
  body: {"status":"created","eventId":"...","sessionId":"demo-session","sequence":...}
```

### 3. Verify events are persisted

```bash
curl http://localhost:3000/v1/sessions/demo-session/events | jq .
# {
#   "sessionId": "demo-session",
#   "count": 2,
#   "events": [
#     { "eventId": "...", "sequence": 1, "eventType": "session_started", ... },
#     { "eventId": "...", "sequence": 2, "eventType": "current_action_changed", ... }
#   ]
# }
```

### 4. Run the Flutter app

```bash
cd apps/mobile
flutter pub get
flutter run
```

The Command screen should:

- Show session header: `SESSION: demo-session`, `EVENTS: N`, `LIVE STREAM`.
- Display a timeline of cards, one per event, newest first.
- Live-update when a new event is emitted (try emitting a 3rd event from another terminal).

### 5. Android emulator localhost

If running the app on the Android emulator, the emulator can't reach `localhost` on the host machine directly. Use `10.0.2.2` instead — Google's special alias for the host loopback inside the emulator.

Run with the API base URL override:

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

For iOS simulator or desktop, `localhost` works directly:

```bash
flutter run --dart-define=API_BASE_URL=http://localhost:3000
```

(If `API_BASE_URL` is omitted, the default is `http://localhost:3000`.)

## Troubleshooting

| Symptom                                  | Likely cause                                                           | Fix                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Bridge emits, API returns 400            | Event JSON doesn't match protocol schema                               | Inspect the `message` field in the 400 response; it points to the failing field.       |
| Bridge emits, API returns 409            | Sequence below session high-water                                      | Use a sequence ≥ the largest sequence you've already sent for that session.            |
| API responds 200 `duplicate`             | Same `(bridgeId, eventId)` already ingested                            | This is correct idempotent behaviour. Use a fresh eventId to test the ingestion path.  |
| Flutter app shows "Connecting…" forever  | API not running, or wrong API base URL                                 | `curl http://<api-base>/health` from the same host the app is running on.              |
| Android emulator can't connect           | Using `localhost` instead of `10.0.2.2`                                | `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000`                          |
| Events stored but Flutter timeline empty | WebSocket URL wrong, or stream_open received but no `event` frames yet | Emit another event from the Bridge — the new event should appear in the timeline live. |
| `pnpm test` segfaults in CI              | pnpm deps-status check failed (esbuild builds pending)                 | `pnpm approve-builds --all` then retry.                                                |

## Verification (manual smoke test)

```bash
# Terminal 1: API
pnpm api:dev

# Terminal 2: Bridge emit
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --sequence 1
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --event-type current_action_changed --sequence 2
./target/release/glm-bridge emit-test-event --api-url http://localhost:3000 --sequence 3

# Terminal 2: REST check
curl http://localhost:3000/v1/sessions/demo-session/events | jq '.count, [.events[].sequence]'

# Terminal 3: Flutter
cd apps/mobile && flutter run
# → Command screen should show 3 events (seq 3, 2, 1) and live-update on next emit.
```

## Known limitations

1. **In-memory store** — events are lost on API restart. Phase 4 adds Postgres.
2. **No auth** — `POST /v1/bridge/events` accepts any caller. Phase 3 adds bridge tokens.
3. **No reconnect** — if the mobile WebSocket drops, the stream silently ends. Phase 4 adds reconnect + replay.
4. **Single demo session** — the mobile app is hardcoded to `demo-session`. Phase 5 adds a real session list.
5. **Two event types only** — the Rust protocol currently implements `session_started` and `current_action_changed`. The TS protocol has all 12. Phase 2 fills the rest in.
6. **No push notifications** — Phase 7.
7. **No Android emulator pre-baked test** — Flutter SDK is not in the dev container; the app is verified by code review + structure. Run `flutter pub get && flutter analyze` locally.
