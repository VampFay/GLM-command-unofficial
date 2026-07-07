# Demo Script — GLM Command

> 5-minute demo for recording or live pitching.

## Setup (before demo)

```bash
# Terminal 1: Start API
pnpm api:dev

# Terminal 2: Build Bridge
cargo build --release --all

# Terminal 3: Start Flutter app
cd apps/mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

## Demo Flow (5 minutes)

### 1. Open mobile app (0:00)

- Show the Command tab — empty or with prior sessions.
- Mention: "GLM Command is an unofficial mobile command centre for GLM/Z.ai agent sessions."

### 2. Start a local Bridge command (0:30)

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id demo-success \
  -- bash -lc "echo setup && sleep 1 && echo running tests && sleep 1 && echo done"
```

- Watch the session card appear on mobile with a blue "RUNNING" dot.
- Tap the card → Agent Live View opens.

### 3. Show Agent Live View (1:00)

- Status header: session ID, "RUNNING" status, bridge ID.
- Current action card: "Starting command: bash -lc ..."
- Terminal output card: "setup", "running tests", "done" appear live.
- Event timeline: session_started → session_status_changed → current_action_changed → command_started → agent_message × 3 → command_completed → session_completed.
- Status transitions to green "COMPLETED". Exit code 0.

### 4. Show failing command (2:00)

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id demo-fail \
  -- bash -lc "echo before-fail && echo error-line >&2 && exit 7"
```

- Session card shows red "FAILED" chip.
- Agent Live View: terminal output shows `before-fail` (green) and `error-line` (red, stderr).
- Command summary: red tint, "exit 7" badge.
- Failure reason banner: "Command exited with code 7".

### 5. Show decision_required (3:00)

```bash
./target/release/glm-bridge emit-test-event \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id demo-decision \
  --event-type decision_required \
  --sequence 1
```

- Open `demo-decision` in Agent Live View.
- Decision card appears with title, priority, and options A/B.
- Tap option A → "Submit Option" → card transitions to green "DECISION RESOLVED".

### 6. Start GLM-5.2 session (3:45)

- Requires `ZAI_API_KEY` configured in the backend.
- Tap "GLM Chat" tab.
- Enter: "Explain what GLM Command does in one sentence."
- Tap "Start GLM Session".
- Agent Live View opens → watch the GLM-5.2 response appear as an `agent_message`.

### 7. End with safety boundaries (4:30)

- "The mobile app never executes shell commands."
- "The Z.ai API key is backend-only — never in the mobile app."
- "Decision responses are typed — option selection, reject, or free-text. No raw shell."
- "GLM Command is an unofficial client, not affiliated with Z.ai."

### 8. Show Settings/About (4:50)

- Tap Settings tab.
- Show the disclaimer: "GLM Command is an unofficial client for GLM/Z.ai APIs..."
- Show the privacy note: "Do not paste API keys, passwords, or secrets into prompts."

## Demo complete (5:00)
