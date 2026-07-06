# Phase 5 — Real Mobile Command Centre

Phase 5 replaces the hardcoded demo-session screen with a real mobile command centre that lists sessions from the API, shows live agent status cards, opens a session detail screen, and streams live updates for the selected session.

This is the first phase where the product is visibly usable: type a command, see it on mobile.

## What's new

| Component                                                      | Change                                                                                                                                                                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/api/src/store/session-summary.ts`                    | **SessionSummary derivation** — derives status, currentAction, command, exitCode, failureReason, eventCount, and timestamps from the event log. No duplicate state.                                                        |
| `services/api/src/store/event-store.ts`                        | Added `listSessionIds()` and `listAllSessions()` to expose sessions for derivation.                                                                                                                                        |
| `services/api/src/routes/sessions.ts`                          | `GET /v1/sessions` (list) and `GET /v1/sessions/:sessionId` (detail) implemented. Stubs removed.                                                                                                                           |
| `apps/mobile/lib/core/network/api_client.dart`                 | **ApiClient** — typed REST client with `listSessions()`, `getSession()`, `getSessionEvents()`.                                                                                                                             |
| `apps/mobile/lib/core/network/api_client.dart`                 | **SessionSummary** model — mirrors the API's derived summary shape.                                                                                                                                                        |
| `apps/mobile/lib/core/realtime/event_stream.dart`              | **SessionEventStream** — REST backfill on connect, WebSocket for live updates, automatic reconnect every 3s, dedup by eventId, emits sorted event list. Exposes `state` stream (connecting/connected/reconnecting).        |
| `apps/mobile/lib/features/command/command_screen.dart`         | **Real session list** — loading/empty/error/loaded states, status-colored cards, auto-refresh every 3s, tap to open detail.                                                                                                |
| `apps/mobile/lib/features/sessions/session_detail_screen.dart` | **Session detail** — summary header (status, command, exitCode, failureReason, bridge, model), live event timeline (newest first), connection-state badge, stderr events in red monospace, completed/failed events tinted. |

## API endpoints

### `GET /v1/sessions`

Returns derived session summaries, sorted by `updatedAt` descending.

**Response** (200):

```json
{
  "count": 2,
  "sessions": [
    {
      "sessionId": "mobile-fail",
      "bridgeId": "local-dev",
      "status": "failed",
      "provider": "simulated",
      "model": "local-command",
      "startedAt": "2026-07-06T16:05:23.700Z",
      "updatedAt": "2026-07-06T16:05:23.850Z",
      "completedAt": "2026-07-06T16:05:23.850Z",
      "latestEventType": "session_failed",
      "latestEventTimestamp": "2026-07-06T16:05:23.850Z",
      "eventCount": 6,
      "currentAction": "Starting command: bash -lc exit 7",
      "command": "bash -lc exit 7",
      "exitCode": 7,
      "failureReason": "Command exited with code 7"
    },
    ...
  ]
}
```

### `GET /v1/sessions/:sessionId`

Returns the derived summary for one session.

**Responses**:

- 200 — `SessionSummary` JSON (same shape as the list items above)
- 404 — `{ error: "session_not_found", message: "no events found for session '<id>'" }`

### Session summary fields

| Field                  | Derivation                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `sessionId`            | From the first event.                                                                                                                 |
| `bridgeId`             | From the first event.                                                                                                                 |
| `status`               | `completed` if `session_completed` seen; `failed` if `session_failed` seen; `running` if `session_started` seen; `pending` otherwise. |
| `provider`             | From `session_started.payload.provider`.                                                                                              |
| `model`                | From `session_started.payload.model`.                                                                                                 |
| `startedAt`            | Timestamp of `session_started`.                                                                                                       |
| `updatedAt`            | Timestamp of the latest event.                                                                                                        |
| `completedAt`          | Timestamp of `session_completed` or `session_failed`.                                                                                 |
| `latestEventType`      | `eventType` of the latest event.                                                                                                      |
| `latestEventTimestamp` | `timestamp` of the latest event.                                                                                                      |
| `eventCount`           | Number of events for this session.                                                                                                    |
| `currentAction`        | From the latest `current_action_changed.payload.action`.                                                                              |
| `command`              | From the latest `command_started.payload.command`.                                                                                    |
| `exitCode`             | From the latest `command_completed.payload.exitCode`.                                                                                 |
| `failureReason`        | From `session_failed.payload.error.message`.                                                                                          |

## Mobile screens

### CommandScreen (`features/command/command_screen.dart`)

The home screen. Lists all sessions from the API.

**States:**

- **Loading** — `CircularProgressIndicator` (initial load only)
- **Empty** — "No sessions yet" with a hint to run `glm-bridge run`
- **Error** — "Connection error" with the message and a Retry button
- **Loaded** — ListView of session cards

**Session card** shows:

- Status dot (blue=running, green=completed, red=failed, grey=unknown)
- Session ID (bold)
- Bridge ID, latest event type, current action or failure reason
- Status chip, event count chip, command chip (if known)
- Auto-refreshes every 3 seconds (Phase 4 will replace with WS)

### SessionDetailScreen (`features/sessions/session_detail_screen.dart`)

Opens when a session card is tapped.

**Header** shows:

- Status dot + status text (color-coded)
- Event count
- Command, current action, exit code, failure reason, bridge, model, updated time

**Timeline** shows events newest-first:

- Event type (color-coded, e.g. `session_completed` = green, `session_failed` = red)
- Sequence number + timestamp
- `displayLabel` (per-type summary from the parser)
- `agent_message` events rendered in monospace; stderr lines (prefixed `[stderr]`) in red
- `session_failed` events tint the card red; `session_completed` tints it green

**Connection badge** in the AppBar shows:

- `LIVE` (green) — WebSocket connected
- `CONNECTING` (amber) — initial connect in progress
- `RECONNECTING` (orange) — socket dropped, will retry in 3s

**Reconnect logic:**

1. On socket close, set state to `reconnecting`.
2. After 3 seconds, re-fetch REST events (fills any gaps).
3. Re-open the WebSocket.
4. Dedup by `eventId` so no events appear twice.

## Configuration

The API base URL is configurable via `--dart-define`:

```bash
# Android emulator (10.0.2.2 maps to host localhost)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000

# iOS simulator / desktop
flutter run --dart-define=API_BASE_URL=http://localhost:3000
```

Default: `http://localhost:3000` (set in `lib/core/config.dart`).

## Run instructions

### 1. Start the API

```bash
pnpm install
pnpm --filter @glm-command/protocol build
pnpm api:dev   # → http://localhost:3000
```

### 2. Run a Bridge command

```bash
cargo build --release --all

./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id mobile-demo-1 \
  -- bash -lc "echo hello && sleep 1 && echo done"
```

### 3. Open the Flutter app

```bash
cd apps/mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

The `mobile-demo-1` session should appear as a card. Tap it to see the timeline.

### 4. Live update demo

With the detail screen open for session `mobile-live`, run:

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id mobile-live \
  -- bash -lc "echo one && sleep 1 && echo two && sleep 1 && echo three"
```

The three `echo` lines should appear live in the timeline as the command runs.

## Smoke tests

### A. Session list

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id mobile-success \
  -- bash -lc "echo hello && sleep 1 && echo done"

curl http://localhost:3000/v1/sessions | jq
```

**Expected:**

- `mobile-success` appears
- `status` is `completed`
- `eventCount` > 0
- `command` is shown
- `exitCode` is 0

### B. Failed session

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id mobile-fail \
  -- bash -lc "echo before-fail && exit 7"

curl http://localhost:3000/v1/sessions/mobile-fail | jq
```

**Expected:**

- `status` is `failed`
- `exitCode` is 7
- `failureReason` is `"Command exited with code 7"`

### C. Mobile app

```bash
cd apps/mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

**Expected:**

- Session cards appear
- Tapping a card opens the timeline
- Live events appear if a new command is run with the selected session ID

### D. Live update

Open the detail screen for `mobile-live`, then run the bridge command. Events should appear live as the command progresses.

## Known limitations

1. **Polling for session list** — the CommandScreen refreshes every 3 seconds. Phase 4 will add a WebSocket subscription to a global "all sessions" stream.
2. **No local persistence** — the mobile app doesn't cache sessions or events. Every app launch re-fetches from the API. Phase 6+ will add drift/Isar for offline cache.
3. **Reconnect is basic** — 3-second fixed delay. No exponential backoff, no max retries. Acceptable for MVP.
4. **No Flutter tests in CI** — Flutter SDK is not in the dev container. The mobile code is verified by code review + local `flutter analyze` + manual smoke testing.
5. **Session list shows all sessions** — no filtering by bridge, status, or project yet. Phase 6+ will add filters.
6. **In-memory store** unchanged — sessions are still derived from the in-memory event log. Phase 4 adds Postgres.
7. **No auth** — the API accepts any caller. Phase 3 (future) adds bridge tokens + JWT.

## Test coverage

### API tests (57 total)

- **`tests/session-summary.test.ts`** (13 tests): session_started creates a summary, current_action_changed updates currentAction, command_started sets command, command_completed sets exitCode, session_completed marks completed, session_failed marks failed + failureReason, session_status_changed handling, latest event type/timestamp, eventCount correctness, partial sessions don't crash, sorting by updatedAt descending, malformed timestamps, integration via eventStore.
- **`tests/sessions-endpoint.test.ts`** (7 tests): empty list, sorted summaries, completed/failed statuses, command+exitCode in summary, 404 for unknown session, known session detail.
- **`tests/fixtures.test.ts`** (21 tests) — retained from Phase 2.
- **`tests/events.test.ts`** (13 tests) — retained from Phase 0.5.
- **`tests/health.test.ts`** (2 tests) — retained.

### Protocol tests (51)

Retained from Phase 2.

### Instruments tests (6)

Retained from Phase 0.5.
