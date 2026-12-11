# Beta Handoff — GLM Command v0.1.0-beta.1

**Date**: 2026-07-27
**Tag**: [`v0.1.0-beta.1`](https://github.com/VampFay/glm-command/releases/tag/v0.1.0-beta.1)
**Repo**: https://github.com/VampFay/glm-command
**Status**: Closed beta — ready for tester distribution

> **GLM Command is an unofficial client for GLM/Z.ai APIs. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI.**

---

## 1. What's in this handoff

| Artifact                       | Path                                           | Notes                               |
| ------------------------------ | ---------------------------------------------- | ----------------------------------- |
| Debug APK (tester-installable) | `download/glm-command-v0.1.0-beta.1-debug.apk` | 75 MB, sideloadable on Android 6.0+ |
| Source code                    | `v0.1.0-beta.1` tag on GitHub                  | Reproducible from source            |
| Smoke test results             | This document, §5                              | All 6 smokes green                  |
| Backend setup guide            | `docs/BETA_BACKEND_DEPLOYMENT.md`              | Fastify + Postgres                  |
| Tester guide                   | `docs/BETA_TESTER_GUIDE.md`                    | End-user onboarding                 |

**APK signature**: debug keystore (sufficient for closed-beta sideload). For Play Store distribution, build a release APK with a proper signing keystore per `docs/ANDROID_SIGNING.md`.

**APK SHA-256**: `9a922c926f0d7d4eadf1e3756802f4654130c067ef5b888374f8920b8f747798`

---

## 2. What testers get

A dark-themed Material 3 Android app with four tabs:

1. **Command** — live session list + Agent Live View (terminal output, event timeline, current action, decisions)
2. **GLM Chat** — start a new GLM-5.2 chat session via your backend's Z.ai provider
3. **Sessions** — full session history with status (active/completed/failed)
4. **Settings** — about, version, disclaimer, backend config info

**What testers can do:**

- View local agent sessions (started via Bridge on their dev machine)
- View GLM-5.2 chat sessions (started from the app)
- Respond to agent decisions (option_selected / rejected / free_text)
- Watch live event timelines via WebSocket
- Browse session history

**What testers CANNOT do (by design):**

- Trigger arbitrary shell commands from the phone (no remote shell — see `THREAT_MODEL.md`)
- Access the Z.ai API key (it's server-side only)
- Sync with Z.ai Web Chat (out of scope — see `ZAI_CAPABILITY_MATRIX.md`)
- Use push notifications (not yet implemented)
- Use the app without a backend (the API URL must be reachable)

---

## 3. Backend setup (for the beta operator)

### Option A — Local backend (developer testing)

```bash
git clone https://github.com/VampFay/glm-command.git
cd glm-command
pnpm install
pnpm --filter @glm-command/protocol build
pnpm --filter @glm-command/instruments build

# Build the API
pnpm --filter @glm-command/api build

# Build the Bridge
cargo build --release --all

# Start the API (in-memory event store, no Postgres needed)
PORT=3000 node services/api/dist/server.js

# Optional: enable BETA_API_TOKEN
PORT=3000 BETA_API_TOKEN=your-secret-here node services/api/dist/server.js

# Optional: enable Z.ai GLM-5.2 chat
PORT=3000 ZAI_API_KEY=your-zai-key node services/api/dist/server.js
```

The API listens on `http://localhost:3000`. Health check: `curl http://localhost:3000/health`.

### Option B — Hosted backend (real beta distribution)

Follow `docs/BETA_BACKEND_DEPLOYMENT.md`. Required env vars:

| Env var             | Required?         | Purpose                                                          |
| ------------------- | ----------------- | ---------------------------------------------------------------- |
| `PORT`              | yes               | HTTP port (3000 typical)                                         |
| `DATABASE_URL`      | for Postgres mode | `postgresql://…` — omit for in-memory                            |
| `BETA_API_TOKEN`    | optional          | Shared-secret gate; mobile sends `Authorization: Bearer <token>` |
| `ZAI_API_KEY`       | for GLM chat      | Real Z.ai API key. Never sent to mobile.                         |
| `ZAI_DEFAULT_MODEL` | optional          | Defaults to `glm-4.5` (override if needed)                       |
| `NODE_ENV`          | optional          | `production` recommended                                         |
| `LOG_LEVEL`         | optional          | `info` default                                                   |

**HTTPS required** for release builds. The debug APK allows cleartext to `10.0.2.2` for emulator testing only.

---

## 4. Tester setup

### For hosted-beta testers (no laptop required)

1. Receive the APK file (`glm-command-v0.1.0-beta.1-debug.apk`).
2. On Android: enable "Install unknown apps" for your browser/file manager.
3. Install the APK.
4. Receive the backend URL + optional API token from the beta operator.
5. The APK is currently baked with `http://10.0.2.2:3000` (emulator-only). For real-device testing against a hosted backend, the beta operator must rebuild the APK with `--dart-define=API_BASE_URL=https://your-beta-backend.example.com` (see §6 below).
6. Open the app → Settings tab → confirm the disclaimer + version.
7. Switch to Command tab → sessions should appear (may be empty initially).
8. Switch to GLM Chat → enter a prompt → tap "Start GLM Session" → Agent Live View opens.
9. Report bugs via GitHub Issues using the beta bug template.

### For developer testers (with local backend + Bridge)

1. Clone the repo + install deps (see §3).
2. Start the API on your dev machine: `PORT=3000 node services/api/dist/server.js`.
3. Build the Bridge: `cargo build --release --all`.
4. Run a supervised command:
   ```bash
   ./target/release/glm-bridge run \
     --api-url http://localhost:3000 \
     --bridge-id local-dev \
     --session-id my-first-session \
     -- bash -lc "echo hello && sleep 2 && echo done"
   ```
5. Install the APK on an emulator (`flutter emulators --launch <id>` then `adb install -r <apk>`).
6. The emulator's `10.0.2.2` resolves to your dev machine's localhost, so the app will see the API.
7. Watch the session appear in real time on the Command tab.

---

## 5. Smoke test results — verified 2026-07-27

All 6 smoke tests passed against the built v0.1.0-beta.1.

| #   | Test                                                            | Result                                                                                                                                      |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Successful local command (`echo setup && sleep 1 && echo done`) | ✅ status=completed, exitCode=0, 8 events in timeline                                                                                       |
| 2   | Failing local command (`exit 7`)                                | ✅ status=failed, exitCode=7, failureReason="Command exited with code 7"                                                                    |
| 3   | Decision required + response + duplicate rejection              | ✅ first response recorded; duplicate rejected with `response_already_recorded`; bridge poll-decisions sees 1 response; no command executed |
| 4   | BETA_API_TOKEN mode                                             | ✅ correct token → 200; wrong token → 401; no token → 401; token not leaked in error messages                                               |
| 5   | Z.ai provider (no key)                                          | ✅ returns clean `provider_not_configured` 503 error with helpful message                                                                   |
| 6   | Event timeline pagination                                       | ✅ 8 events returned for final-smoke-success in correct sequence order                                                                      |

**Test counts at this tag:**

- TypeScript: 120 passed, 9 skipped (11 test files)
- Rust: 41 passed across unit + integration tests
- Flutter: `flutter analyze` zero issues; no widget tests yet (documented as known limitation)
- Secret scan: 0 high-confidence secrets committed

---

## 6. Building APKs with custom backend URLs

The APK in this handoff is baked with `http://10.0.2.2:3000` (Android emulator's alias for host localhost). To distribute to testers against a real backend, rebuild:

```bash
# Clone the exact tag
git clone https://github.com/VampFay/glm-command.git
cd glm-command
git checkout v0.1.0-beta.1

# Install Flutter 3.27+ (3.29.0 recommended), Android SDK 34, NDK 25+, JDK 21 (with jlink)
cd apps/mobile
flutter pub get

# Debug APK for emulator testing
flutter build apk --debug \
  --dart-define=API_BASE_URL=http://10.0.2.2:3000

# Release APK for real-device distribution
flutter build apk --release \
  --dart-define=API_BASE_URL=https://your-beta-backend.example.com \
  --dart-define=API_TOKEN=your-beta-api-token
```

**⚠️ Do NOT commit:**

- The built APK (unless explicitly intended for GitHub Release attachments)
- `key.properties` or signing keystore files
- `.env` files containing real API keys

The repo's `.gitignore` already excludes these — verify with `./scripts/security/check-secrets.sh` before pushing.

---

## 7. Required env vars (quick reference)

### Mobile (compile-time, via `--dart-define`)

| Var            | Required? | Default                 | Notes                                                                                     |
| -------------- | --------- | ----------------------- | ----------------------------------------------------------------------------------------- |
| `API_BASE_URL` | yes       | `http://localhost:3000` | Backend API URL, no trailing slash                                                        |
| `API_TOKEN`    | optional  | `''`                    | Sent as `Authorization: Bearer <token>`. Only if backend has `BETA_API_TOKEN` configured. |

### API server (runtime)

| Var                 | Required? | Default                | Notes                             |
| ------------------- | --------- | ---------------------- | --------------------------------- |
| `PORT`              | yes       | `3000`                 | HTTP port                         |
| `DATABASE_URL`      | optional  | (none, uses in-memory) | Postgres URL for durable mode     |
| `BETA_API_TOKEN`    | optional  | (none)                 | Shared-secret gate                |
| `ZAI_API_KEY`       | optional  | (none)                 | Required for GLM-5.2 chat         |
| `ZAI_DEFAULT_MODEL` | optional  | `glm-4.5`              | Override if needed                |
| `NODE_ENV`          | optional  | `development`          | Use `production` for real backend |
| `LOG_LEVEL`         | optional  | `info`                 | `debug` for verbose               |

### Bridge (runtime, via CLI flags or env)

| Var                     | Required?    | Default | Notes                                    |
| ----------------------- | ------------ | ------- | ---------------------------------------- |
| `--api-url`             | yes          | (none)  | API base URL                             |
| `--bridge-id`           | yes          | (none)  | Unique Bridge identifier                 |
| `--session-id`          | for `run`    | (none)  | Session identifier                       |
| `--api-token`           | optional     | (none)  | Required if backend has `BETA_API_TOKEN` |
| `GLM_COMMAND_API_TOKEN` | optional env | (none)  | Alternative to `--api-token` flag        |

---

## 8. Known limitations (closed beta)

These are documented, accepted limitations — not blockers for closed beta. See `docs/RELEASE_NOTES_v0.1.0.md` for the full list.

1. **No push notifications** — app must be foreground to receive WebSocket events
2. **No per-device auth** — `BETA_API_TOKEN` is a shared secret, not device-scoped
3. **No rate limiting** — rely on network-level protection for now
4. **No iOS support** — Android only at v0.1.0-beta.1
5. **Bridge stdout not streamed live** — captured at command completion (H-1 in backlog)
6. **No WebSocket heartbeat** — dead connections detected on next message attempt
7. **No Flutter widget tests** — unit/integration tests not yet written
8. **API URL is compile-time** — testers can't change it from the app UI (must rebuild)
9. **Z.ai Web Chat sync not supported** — by design (see `ZAI_CAPABILITY_MATRIX.md`)
10. **No remote shell** — by design (see `THREAT_MODEL.md`)

---

## 9. Smoke test checklist for testers

Before declaring a session "works", verify:

- [ ] App opens without crashing
- [ ] Settings tab shows the unofficial-Z.ai disclaimer
- [ ] Command tab loads (may show "no sessions" — that's fine)
- [ ] If backend is up: sessions appear in the list
- [ ] Tapping a session opens Agent Live View
- [ ] Terminal output is readable
- [ ] Failed sessions are clearly marked (red status badge)
- [ ] DecisionCard (if any decision_required events) shows options
- [ ] Selecting an option submits a response (look for "✓ Recorded" feedback)
- [ ] GLM Chat: tapping "Start GLM Session" creates a new session
- [ ] If ZAI_API_KEY not configured on backend: GLM Chat shows clear error
- [ ] If backend is down: app shows understandable "API unreachable" state (not a crash)

---

## 10. How to report bugs

Use GitHub Issues on the repo: https://github.com/VampFay/glm-command/issues

**Bug report template** (already in `.github/ISSUE_TEMPLATE/`):

- Device + Android version
- App version (from Settings tab)
- Backend URL (or "local" if self-hosted)
- Steps to reproduce
- Expected vs actual behavior
- Screenshots if applicable
- Session ID if a specific session misbehaved

**Security issues**: do NOT file a public issue. Email the maintainer directly (see `SECURITY.md` if present, otherwise use GitHub's private vulnerability reporting).

---

## 11. Privacy warning for testers

- The app sends **only** API requests to your configured backend URL.
- It does **not** collect telemetry, analytics, or crash reports.
- It does **not** send your phone's location, contacts, or files anywhere.
- The Z.ai API key is **never** on the phone — only on the backend.
- If you operate your own backend, you are responsible for the privacy of session data stored there.
- See `docs/PRIVACY_POLICY_DRAFT.md` for the full privacy policy.

---

## 12. Unofficial Z.ai disclaimer

**GLM Command is an unofficial client for GLM/Z.ai APIs.**

- It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI.
- "GLM" is a trademark of its respective owners.
- The app integrates with Z.ai's **public** Chat Completions API only — no reverse-engineering, scraping, cookie reuse, or private endpoint access.
- The app does **not** sync with Z.ai Web Chat. There is no browser-cookie integration. There are no private endpoints.
- If Z.ai changes their public API, this app may break. The maintainer will fix it as soon as feasible.
- Users of this app are responsible for their own Z.ai API usage and any associated costs.

---

## 13. Exact next action for human tester distribution

1. **Operator**: deploy backend (§3) on a host reachable from testers' phones.
2. **Operator**: rebuild APK with `--dart-define=API_BASE_URL=https://your-beta-backend` (§6) — OR distribute the debug APK in this handoff for emulator-only testing.
3. **Operator**: send testers the APK file + backend URL + optional API token.
4. **Testers**: install APK, follow tester setup (§4), work through smoke checklist (§9).
5. **Testers**: file bugs via GitHub Issues (§10).
6. **Operator**: triage bugs, decide on v0.1.0-beta.2 scope, repeat.

**Status: READY TO DISTRIBUTE TO CLOSED BETA TESTERS.**
