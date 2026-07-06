# Phase 3 — Real Bridge Daemon

Phase 3 makes the Bridge real. `glm-bridge run` can supervise a local command, capture its lifecycle, emit structured events to the API, buffer them when the API is offline, and replay them later.

This is the first phase where the Bridge feels like a product: you type a command, it runs, and a live timeline appears on mobile.

## What's new

| Component                                | Change                                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/bridge/src/bridge/session.rs`    | **SessionEventBuilder** — owns sequence numbers + eventIds. One struct, one `build(kind)` method. Sequence increments exactly once per event.                                                           |
| `crates/bridge/src/bridge/sender.rs`     | **HttpEventSender** — POSTs events to `/v1/bridge/events` with bounded retry (3 attempts, 250ms → 500ms → 1s backoff). Returns `Accepted`, `Buffered`, or `Dropped`.                                    |
| `crates/bridge/src/bridge/buffer.rs`     | **JsonlBuffer** — append-only JSONL file at `.glm-command/bridge-buffer.jsonl`. Survives process restart. Malformed lines are skipped, not fatal. `flush_to_sender()` replays buffered events in order. |
| `crates/bridge/src/bridge/supervisor.rs` | **run_command** — spawns a child process, captures stdout/stderr line-by-line, emits lifecycle events, waits for exit, emits command_completed + session_completed/failed.                              |
| `crates/bridge/src/bridge/daemon.rs`     | **run_daemon** — simple long-running placeholder. Prints bridge identity, waits for Ctrl+C. Full device registration is later.                                                                          |
| `crates/bridge/src/main.rs`              | New CLI commands: `daemon`, `run`, `flush-buffer`.                                                                                                                                                      |

## Command reference

### `glm-bridge run`

Supervise a local command. Everything after `--` is the command to run.

```bash
glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id my-session \
  -- npm test
```

**Flags:**

- `--api-url` (default: `http://localhost:3000`, env: `GLM_BRIDGE_API_BASE_URL`)
- `--bridge-id` (default: `local-dev`, env: `GLM_BRIDGE_ID`)
- `--session-id` (required)

**Behaviour:**

1. Best-effort flush of existing buffer.
2. Emits `session_started`.
3. Emits `session_status_changed` (pending → running).
4. Emits `current_action_changed` ("Starting command: …").
5. Emits `command_started`.
6. Spawns the child process.
7. Reads stdout/stderr line-by-line → emits `agent_message` for each line (stderr lines prefixed with `[stderr]`).
8. Waits for child to exit.
9. Emits `command_completed` (exit code, duration, output preview).
10. Emits `session_completed` (exit 0) or `session_failed` (exit ≠ 0).
11. Reports any buffered events to the user.

If the API is unreachable, events are buffered locally. The command still runs — supervision is not blocked by API downtime.

### `glm-bridge daemon`

Long-running placeholder. Prints bridge identity, waits for Ctrl+C.

```bash
glm-bridge daemon --api-url http://localhost:3000 --bridge-id local-dev
```

Full device registration, heartbeat, and remote control land in a later phase.

### `glm-bridge flush-buffer`

Send all buffered events to the API.

```bash
glm-bridge flush-buffer --api-url http://localhost:3000 --bridge-id local-dev
```

Output:

```
Flushing buffered events for bridge_id=local-dev…
  total: 7, sent: 7, dropped: 0, remaining: 0
All buffered events sent successfully.
```

Stops on the first transient failure (to preserve event ordering). Stale events (409 sequence regression) are dropped with a warning.

### `glm-bridge emit-test-event`

Unchanged from Phase 2. Emits a single test event of any of the 12 types.

## Event mapping

| Lifecycle stage    | Event type               | Payload highlights                                                                 |
| ------------------ | ------------------------ | ---------------------------------------------------------------------------------- |
| Session start      | `session_started`        | `provider: "simulated"`, `model: "local-command"`, `title: "Local command: <cmd>"` |
| Status change      | `session_status_changed` | `from: "pending"`, `to: "running"`                                                 |
| Pre-command        | `current_action_changed` | `action: "Starting command: <cmd>"`                                                |
| Command start      | `command_started`        | `commandId`, `command`, `cwd`                                                      |
| stdout line        | `agent_message`          | `role: "agent"`, `content: "<line>"`                                               |
| stderr line        | `agent_message`          | `role: "agent"`, `content: "[stderr] <line>"`                                      |
| Command exit       | `command_completed`      | `exitCode`, `signal`, `durationMs`, `stdoutPreview`, `stderrPreview`               |
| Success (exit 0)   | `session_completed`      | `summary`, `durationMs`                                                            |
| Failure (exit ≠ 0) | `session_failed`         | `error.code: "E_COMMAND_NONZERO"`, `error.message: "Command exited with code N"`   |

**No new protocol fields were added.** All events use the existing 12-type protocol locked down in Phase 2.

## Buffer behavior

- **Location:** `.glm-command/bridge-buffer.jsonl` in the current working directory.
- **Format:** One JSON event per line (JSONL).
- **Append:** Events are appended on transient send failure.
- **Read:** `read_all()` skips malformed lines with a warning — one bad line does not destroy the rest.
- **Rewrite:** `rewrite(events)` atomically rewrites the file (temp file + rename).
- **Flush:** `flush_to_sender()` sends events in order. On the first transient failure, stops and keeps remaining events in the buffer. Successfully-sent events are removed. Stale events (409) are dropped.
- **Survives restart:** The buffer is a file. If the Bridge crashes, buffered events persist. On next `run` or `flush-buffer`, they are replayed.

## Architecture

```
User types:  glm-bridge run --session-id demo -- npm test
                                    │
                                    ▼
                         ┌─────────────────────┐
                         │  SessionEventBuilder │  owns seq + eventId
                         └─────────┬───────────┘
                                   │
                         ┌─────────▼───────────┐
                         │     Supervisor      │  spawns child, reads stdout/stderr
                         └─────────┬───────────┘
                                   │
                    ┌──────────────┼──────────────┐
                    ▼              ▼              ▼
              ┌──────────┐  ┌──────────┐  ┌──────────────┐
              │ HttpEvent│  │ JsonlBuffer│  │ Child Process│
              │  Sender  │  │ (file)   │  │ (npm test)   │
              └────┬─────┘  └────┬─────┘  └──────────────┘
                   │              │
                   │ 201/200      │ on transient failure
                   ├─────────────►│ append event
                   │              │
                   │ 409/400      │
                   ├─────────────►│ drop (stale/malformed)
                   │              │
                   ▼              │
              ┌──────────┐        │
              │   API    │        │
              │ /v1/bridge│       │
              │ /events  │        │
              └──────────┘        │
                                  │
              On next run/flush:  │
              read_all → send → rewrite(remaining)
```

## Smoke tests

### A. Successful command

```bash
# Terminal 1: API
pnpm api:dev

# Terminal 2: Run a command
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id phase3-success \
  -- bash -lc "echo hello && sleep 1 && echo done"

# Verify
curl http://localhost:3000/v1/sessions/phase3-success/events | jq '.count, [.events[].eventType]'
# → 8
# → ["session_started","session_status_changed","current_action_changed","command_started","agent_message","agent_message","command_completed","session_completed"]
```

### B. Failing command

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id phase3-fail \
  -- bash -lc "echo before-fail && exit 7"

# Verify
curl http://localhost:3000/v1/sessions/phase3-fail/events | jq '.events[] | {eventType, exitCode: .payload.exitCode, code: .payload.error.code}'
# → command_completed has exitCode: 7
# → session_failed has error.code: "E_COMMAND_NONZERO"
```

### C. Buffer test (API offline → online → flush)

```bash
# Stop the API (Ctrl+C in terminal 1)

# Run a command while API is offline
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id phase3-buffer \
  -- bash -lc "echo offline-event"
# → "events were buffered (API unreachable). Run `glm-bridge flush-buffer` to retry."

# Check buffer
wc -l .glm-command/bridge-buffer.jsonl
# → 7

# Start the API again
pnpm api:dev

# Flush the buffer
./target/release/glm-bridge flush-buffer \
  --api-url http://localhost:3000 \
  --bridge-id local-dev
# → "total: 7, sent: 7, dropped: 0, remaining: 0"

# Verify events arrived
curl http://localhost:3000/v1/sessions/phase3-buffer/events | jq '.count'
# → 7
```

## Security boundaries

- **The Bridge only runs commands typed locally by the user.** There is no remote command execution. The mobile app cannot send shell commands. The API cannot send shell commands.
- **Mobile → API → Bridge control ops** are typed protocol operations (`pauseAgent`, `cancelAgent`, etc.), never raw shell. This is enforced by the protocol design (see `docs/ARCHITECTURE.md`).
- **The buffer file** is a local JSONL file. It contains event payloads (which may include command output). It does NOT contain API keys, auth tokens, or secrets. The file is created in the user's CWD under `.glm-command/`.
- **The child process** inherits the Bridge's environment and CWD. It runs with the user's permissions. The Bridge does not sandbox or restrict the child process — it is a transparent supervisor, not a security boundary.

## Known limitations

1. **Single-session per `run` invocation.** Each `run` command supervises one process. Multiple concurrent sessions require multiple `run` invocations. A long-running daemon that manages multiple sessions is a future phase.
2. **No daemon device registration.** `glm-bridge daemon` is a placeholder. Full device registration (bridge token issuance, heartbeat) lands in a later phase.
3. **Buffer is per-CWD.** The buffer file lives in `.glm-command/bridge-buffer.jsonl` relative to CWD. Running `flush-buffer` from a different directory won't find the buffer. A future improvement: use an OS cache directory keyed by bridge_id.
4. **No WebSocket from Bridge to API.** The Bridge sends events via HTTP POST. A persistent WebSocket connection (for lower latency + bidirectional control) is a future phase.
5. **Output preview is tail-only.** `command_completed` includes the last ~1000 chars of stdout/stderr. Full output is not retained by the Bridge. The API stores only what it receives.
6. **No signal forwarding.** If the Bridge receives Ctrl+C, it kills the child process (via `kill_on_drop`). It does not forward the specific signal. A future improvement: forward SIGINT/SIGTERM gracefully.
7. **`session_started` uses `provider: "simulated"`.** This is because the supervised command is a local shell command, not a GLM API call. When Phase 8 adds the real Z.ai provider adapter, this will change to `provider: "zai"` for actual GLM agent sessions.

## Test coverage

### Rust internal tests (25)

- **SessionEventBuilder** (4 tests): sequence starts at 1 and increments, eventIds are unique, envelope fields are correct, no gaps in sequence.
- **HttpEventSender** (5 tests): SendResult variants are correct, sender construction doesn't panic.
- **JsonlBuffer** (7 tests): append + read, empty-when-missing, order preservation, rewrite removes specified events, malformed lines don't destroy valid events, empty rewrite clears file, parent directory creation.
- **Supervisor** (5 tests): BoundedBuffer keeps tail, preview truncates, empty preview, signal name mapping, empty command rejection, successful exit → session_completed, nonzero exit → session_failed.
- **EmitEventType** (2 tests): every variant round-trips through JSON, from_tag round-trip.
- **Phase 2 tests** (2 tests): retained from Phase 2.

### Rust fixture round-trip tests (13)

Retained from Phase 2 — all 12 fixtures load, deserialize, re-serialize, and round-trip correctly.

### TypeScript tests (unchanged)

93 tests across protocol + API + instruments. No TS code changed in Phase 3.
