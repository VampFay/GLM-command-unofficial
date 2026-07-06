# Phase 6 — Agent Live View Polish

Phase 6 turns the session detail screen into a polished Agent Live View. The mobile app now shows a rich, real-time view of a running agent session: status header, current action, command summary, terminal output, plan, test progress, files changed, decisions, and a structured event timeline.

This phase is UI/product-focused. No backend changes. No new event types. All 12 existing AgentEvent types are rendered with type-specific widgets.

## What's new

| File                                                                   | Change                                                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/mobile/lib/features/sessions/widgets/session_status_header.dart` | **New**: status header with color-coded pulse, sessionId, status chip, provider/model/bridge/timestamps |
| `apps/mobile/lib/features/sessions/widgets/current_action_card.dart`   | **New**: latest `current_action_changed` payload, empty state                                           |
| `apps/mobile/lib/features/sessions/widgets/command_summary_card.dart`  | **New**: command, exit code, duration, failure reason                                                   |
| `apps/mobile/lib/features/sessions/widgets/terminal_output_card.dart`  | **New**: monospace output stream, stderr in red, last 100 lines                                         |
| `apps/mobile/lib/features/sessions/widgets/event_timeline.dart`        | **New**: all 12 event types, type-colored dots, sequence + timestamp                                    |
| `apps/mobile/lib/features/sessions/widgets/session_metadata_card.dart` | **New**: latest event type, last update, total events, failure reason                                   |
| `apps/mobile/lib/features/sessions/widgets/plan_card.dart`             | **New**: plan steps with completed/active/pending/failed/skipped icons                                  |
| `apps/mobile/lib/features/sessions/widgets/test_progress_card.dart`    | **New**: passed/failed/skipped/total + progress bar + current test                                      |
| `apps/mobile/lib/features/sessions/widgets/files_changed_card.dart`    | **New**: file path, change kind, additions/deletions                                                    |
| `apps/mobile/lib/features/sessions/widgets/decision_card.dart`         | **New**: decision title, priority, options (display only — Phase 7 adds actions)                        |
| `apps/mobile/lib/features/sessions/session_detail_screen.dart`         | **Refactored**: composes all widgets into the Agent Live View                                           |
| `apps/mobile/lib/features/command/command_screen.dart`                 | **Polished**: richer session cards with status dots, info lines, mini chips                             |
| `apps/mobile/lib/core/theme/status_colors.dart`                        | **Extended**: shared color helpers + formatTime/formatDateTime/formatDuration                           |

## Screen structure

```
┌─────────────────────────────────────┐
│  AppBar: sessionId        [LIVE]    │
├─────────────────────────────────────┤
│  SessionStatusHeader                 │
│    ● pulsing dot  session-id  STATUS │
│    Provider  Model  Bridge  Events   │
│    Started  Updated  Completed       │
├─────────────────────────────────────┤
│  CurrentActionCard                   │
│    ▶ CURRENT ACTION                  │
│    Reading src/auth/guard.rs         │
├─────────────────────────────────────┤
│  CommandSummaryCard                  │
│    $ COMMAND              [exit 0]   │
│    `cargo test --workspace`          │
│    CWD: projects/lazarus  Duration: 15.2s │
├─────────────────────────────────────┤
│  TerminalOutputCard                  │
│    ▣ OUTPUT              9 lines     │
│    ┌─────────────────────────────┐   │
│    │ setup                       │   │
│    │ running tests               │   │
│    │ done                        │   │
│    │ [stderr] error-line         │   │
│    └─────────────────────────────┘   │
├─────────────────────────────────────┤
│  PlanCard (if plan_updated exists)   │
│    ▦ PLAN                2/4 done   │
│    ✓ Inspect repository              │
│    ▶ Apply fix                       │
│    ○ Run tests                       │
├─────────────────────────────────────┤
│  TestProgressCard (if exists)        │
│    ⚗ TEST PROGRESS        cargo     │
│    320  2  4  326                    │
│    ████████████░░░░░░  98%           │
│    Running: verify_merkle_commitment │
├─────────────────────────────────────┤
│  FilesChangedCard (if exists)        │
│    □ FILES CHANGED       3 files     │
│    ✎ src/auth/guard.rs  +47 −21      │
│    + src/auth/middleware.rs           │
├─────────────────────────────────────┤
│  DecisionCard (if exists)            │
│    ? DECISION REQUIRED     HIGH       │
│    Breaking API change required      │
│    ⊙ A: Approve API change (rec.)    │
│    ○ B: Preserve current API         │
├─────────────────────────────────────┤
│  SessionMetadataCard                 │
│    ℹ SESSION INFO                    │
│    Latest event: session_completed   │
│    Last update: 2026-07-06 17:05:23  │
│    Total events: 9                   │
│    ⚠ FAILURE REASON (if failed)      │
├─────────────────────────────────────┤
│  EVENT TIMELINE                      │
│    ● session_completed  #9  17:05:23 │
│    │ ✓ Completed: Command done       │
│    ● command_completed  #8  17:05:23 │
│    │ Command done (exit 0, 2.0s)     │
│    ● agent_message      #7  17:05:23 │
│    │ agent: done                     │
│    ┊                                 │
└─────────────────────────────────────┘
```

## Event-to-UI mapping

| Event type               | Widget                                    | What it shows                                |
| ------------------------ | ----------------------------------------- | -------------------------------------------- |
| `session_started`        | SessionStatusHeader (via summary)         | provider, model, startedAt                   |
| `session_status_changed` | SessionStatusHeader (via summary)         | status (running/completed/failed)            |
| `current_action_changed` | CurrentActionCard                         | action + detail                              |
| `plan_updated`           | PlanCard                                  | steps with status icons                      |
| `command_started`        | CommandSummaryCard                        | command, cwd, started timestamp              |
| `command_completed`      | CommandSummaryCard                        | exit code, duration, signal                  |
| `file_changed`           | FilesChangedCard                          | file path, change kind, +/−                  |
| `decision_required`      | DecisionCard                              | title, priority, options (display only)      |
| `agent_message`          | TerminalOutputCard                        | content (stderr in red if `[stderr]` prefix) |
| `session_completed`      | SessionStatusHeader + SessionMetadataCard | status = completed, summary                  |
| `session_failed`         | SessionStatusHeader + SessionMetadataCard | status = failed, failure reason              |
| `test_progress`          | TestProgressCard                          | passed/failed/skipped/total + progress bar   |
| `UnknownEvent`           | EventTimeline (generic row)               | eventType tag + displayLabel, no crash       |

## Command demo

### A. Successful live view

```bash
# Terminal 1: API
pnpm api:dev

# Terminal 2: Bridge
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id live-success \
  -- bash -lc "echo setup && sleep 1 && echo running tests && sleep 1 && echo done"

# Terminal 3: Flutter
cd apps/mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

**Expected on mobile:**

- Session card appears in the list with a blue "RUNNING" dot, then green "COMPLETED"
- Tap the card → Agent Live View opens
- Status header shows session ID, status, bridge, timestamps
- Current action card shows "Starting command: bash -lc ..."
- Command summary card shows the command in a monospace box
- Terminal output card shows `setup`, `running tests`, `done` (green text)
- Final state: green "COMPLETED" chip, exit code 0

### B. Failed live view

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id live-fail \
  -- bash -lc "echo before-fail && echo error-line >&2 && exit 7"
```

**Expected on mobile:**

- Session card has a red "FAILED" chip and shows the failure reason
- Agent Live View:
  - Terminal output shows `before-fail` (green) and `error-line` (red, from stderr)
  - Command summary card is tinted red, exit badge shows `exit 7`
  - Failure reason banner: "Command exited with code 7"
  - Status header shows red "FAILED" chip

### C. Many output lines

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id live-many-lines \
  -- bash -lc "for i in $(seq 1 150); do echo line-$i; done"
```

**Expected:**

- UI does not freeze
- Terminal output card shows the last 100 lines
- A "⋯ 50 earlier lines hidden ⋯" indicator appears at the top of the output
- The card header shows "150 lines"

## Session card polish (CommandScreen)

Each session card now shows:

- **Status dot** (pulsing if running, solid otherwise)
- **Session ID** (bold)
- **Status chip** (RUNNING / COMPLETED / FAILED / etc.)
- **Bridge ID** (monospace, with router icon)
- **Last update time** (HH:MM:SS)
- **Info line**: failure reason (red) → current action (amber) → command (orange monospace) → "No action yet" (grey italic)
- **Mini chips**: event count, latest event type (color-coded), exit code (green/red), model

Failed sessions have a subtle red tint. Completed sessions have a subtle green tint.

## Empty/error/loading states

- **Loading**: `CircularProgressIndicator` (initial load only)
- **Empty**: "No sessions yet" + Bridge command hint + Refresh button
- **Error**: "Connection error" + message + Retry button
- **Reconnecting**: Connection badge in AppBar shows "RECONNECTING" (orange)
- **Stale data**: If the WS drops, the badge changes but the timeline remains visible (last-known state)

## Known limitations

1. **Terminal output is capped at 100 lines.** Older lines are hidden with a "⋯ N earlier lines hidden ⋯" indicator. Phase 7+ may add a "show all" expansion or a separate full-output screen.
2. **Decision card is display-only.** Approve/reject/free-text actions land in Phase 7. No fake disabled buttons — the card simply shows the options.
3. **No diff viewer.** `file_changed` events carry a `diffId` reference but not the diff content. Diff display requires API support for fetching diff patches (future phase).
4. **No Flutter tests in CI.** Flutter SDK is not in the dev container. The mobile code is verified by code review + manual smoke testing. Run locally: `flutter analyze && flutter test`.
5. **Polling for session list (3s).** Phase 4+ will add a WebSocket subscription to a global "all sessions" stream.
6. **No local persistence.** Every app launch re-fetches from the API. Phase 9+ may add drift/Isar for offline cache.

## What is intentionally NOT implemented yet

- **Decision actions** (approve/reject/free-text) — Phase 7
- **Push notifications** — Phase 7
- **Real Z.ai / GLM integration** — Phase 8
- **Diff viewer** — requires API support for diff content
- **Session search/filter** — Phase 9+
- **Offline cache** — Phase 9+
- **Multi-session concurrent live view** — Phase 11+

## Flutter verification

Flutter SDK is not installed in the dev container. To verify locally:

```bash
cd apps/mobile
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

The code is structured to be idiomatic Riverpod + Material 3, with no external dependencies beyond those already in `pubspec.yaml`. All 12 event types are handled by the sealed class hierarchy in `protocol/agent_event.dart`; `UnknownEvent` provides a safe fallback for future protocol versions.
