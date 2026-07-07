# Beta Tester Guide — GLM Command

> **GLM Command is an unofficial client for GLM/Z.ai APIs. It is not affiliated with, endorsed by, or sponsored by Z.ai.**

## What GLM Command Is

GLM Command is a mobile command centre for local and GLM/Z.ai-powered AI agent sessions. It lets you:

- Monitor local agent sessions from your phone
- View live event timelines, terminal output, and status
- Respond to agent decisions with typed responses
- Start GLM-5.2 chat sessions through your backend

## What You Need

| Item                             | Required?        | Notes                                         |
| -------------------------------- | ---------------- | --------------------------------------------- |
| Android phone or emulator        | ✅ Required      | Android 6.0+ (API 23)                         |
| Backend API URL                  | ✅ Required      | Provided by the beta operator                 |
| API token                        | ⚠️ Optional      | Only if backend has BETA_API_TOKEN configured |
| Local machine for Bridge testing | ⚠️ Optional      | For local command supervision testing         |
| Z.ai API key                     | ❌ Not in mobile | Only needed if you operate your own backend   |

**The mobile app never has access to the Z.ai API key.** It is configured server-side only.

## Setup Flow 1: Hosted Backend Tester

1. Install the APK from the internal testing track (opt-in link provided).
2. The app is pre-configured with the backend URL.
3. If an API token is configured, it's also baked into the build.
4. Open the app → **Command** tab should show sessions (may be empty initially).
5. Tap **GLM Chat** tab → enter a prompt → tap "Start GLM Session".
6. The Agent Live View opens → watch the GLM response appear.
7. Tap **Settings** tab → verify the disclaimer + config info.

## Setup Flow 2: Developer / Local Tester

1. Clone the repo: `git clone https://github.com/VampFay/GLM-command-unofficial.git`
2. Install deps: `pnpm install`
3. Build shared packages: `pnpm --filter @glm-command/protocol build && pnpm --filter @glm-command/instruments build`
4. Start the API: `pnpm api:dev` (default: http://localhost:3000, memory store)
5. Build the Bridge: `cargo build --release --all`
6. Run a demo command:
   ```bash
   ./target/release/glm-bridge run \
     --api-url http://localhost:3000 \
     --bridge-id local-dev \
     --session-id demo \
     -- bash -lc "echo hello && sleep 1 && echo done"
   ```
7. Run the Flutter app:
   ```bash
   cd apps/mobile
   flutter pub get
   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
   ```
8. The session should appear in the Command tab. Tap it to see the Agent Live View.

## Test Cases

### A. Successful local command

```bash
./target/release/glm-bridge run --session-id test-success -- bash -lc "echo hello && sleep 1 && echo done"
```

**Expected**: Session appears as "COMPLETED" with exit code 0. Terminal output shows "hello" and "done".

### B. Failing local command

```bash
./target/release/glm-bridge run --session-id test-fail -- bash -lc "echo before-fail && exit 7"
```

**Expected**: Session appears as "FAILED" with exit code 7. Failure reason visible.

### C. Many output lines

```bash
./target/release/glm-bridge run --session-id test-many -- bash -lc "for i in $(seq 1 150); do echo line-$i; done"
```

**Expected**: Terminal output card shows last 100 lines. No UI freeze.

### D. Decision response

```bash
./target/release/glm-bridge emit-test-event --session-id test-decision --event-type decision_required --sequence 1
```

**Expected**: Decision card appears in Agent Live View with options. Tap an option → "Submit Option" → card transitions to "DECISION RESOLVED".

### E. GLM chat prompt

- Requires backend with `ZAI_API_KEY` configured.
- Open GLM Chat tab → enter "Say hello in 3 words" → tap "Start GLM Session".
- **Expected**: Agent Live View shows the GLM-5.2 response.

### F. Token mode

- Backend with `BETA_API_TOKEN=test-token`.
- Bridge with `--api-token test-token`.
- Mobile with `--dart-define=API_TOKEN=test-token`.
- **Expected**: All requests succeed. Without token → 401.

### G. API offline/reconnect

- Start a session, then stop the API.
- **Expected**: Mobile shows "RECONNECTING" badge. Restart API → events resume.

### H. Bridge buffer/flush

- Stop API. Run a Bridge command. Start API. Run `flush-buffer`.
- **Expected**: All buffered events are sent. No duplicates.

## Feedback Template

Copy this template when reporting issues:

```
**Device**: [e.g., Pixel 7, Samsung Galaxy S22]
**Android version**: [e.g., 14]
**App build**: [e.g., 0.1.0-debug]
**Backend mode**: [hosted / local-dev]
**What I tested**: [e.g., successful local command]
**Expected result**: [what you expected]
**Actual result**: [what happened]
**Screenshots/logs**: [attach if possible — no secrets!]
**Severity**: [blocker / major / minor / cosmetic]
**Reproduction steps**:
1. ...
2. ...
3. ...
```

**Do NOT paste API keys, passwords, or secrets in feedback.**
