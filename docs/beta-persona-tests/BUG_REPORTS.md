# Bug Reports

## Blocker (0)

No blocker issues found.

## High (1)

### H-1: Bridge `run` command produces no visible stdout for the supervised command during execution

- **Severity**: High
- **Affected area**: Bridge CLI UX
- **Reproduction**: `./target/release/glm-bridge run --session-id test -- bash -lc "echo hello"`
- **Expected**: User sees "hello" printed to terminal as it happens (or at least a note that output is being captured)
- **Actual**: Bridge captures stdout and sends it as events to the API, but does not print it to the local terminal. The user sees only `← 201` POST confirmations. They don't see the actual command output locally.
- **Impact**: Users running local commands may think the command produced no output. They must open the mobile app to see what their command printed.
- **Suggested fix**: Add a `--passthrough` flag or always echo captured stdout/stderr to the local terminal in addition to sending events. At minimum, print a note: "Output is being captured and sent to the API. Open the mobile app to view it."
- **Status**: Documented as a known limitation. Not a beta blocker (events arrive correctly), but high friction.

## Medium (4)

### M-1: `demoSessionId` in config.dart is unused

- **Severity**: Medium (dead code)
- **Affected area**: `apps/mobile/lib/core/config.dart`
- **Reproduction**: Inspect code — `demoSessionId` is declared but never imported or used in any screen.
- **Expected**: No dead config fields.
- **Actual**: `static const String demoSessionId = 'demo-session';` exists but has no consumers.
- **Suggested fix**: Remove the field.

### M-2: BETA_TESTER_GUIDE.md references `$(seq 1 150)` which may not work on all shells

- **Severity**: Medium (doc accuracy)
- **Affected area**: `docs/BETA_TESTER_GUIDE.md` test case C
- **Reproduction**: Copy the command from the guide into a shell without `seq`.
- **Expected**: Commands in docs work on common shells.
- **Actual**: `seq` may not be available on all systems (e.g., some minimal Docker containers).
- **Suggested fix**: Add a note "requires bash" or provide an alternative.

### M-3: DEMO_SCRIPT.md step 6 (GLM-5.2) says "requires ZAI_API_KEY" but doesn't explain how to check

- **Severity**: Medium (doc clarity)
- **Affected area**: `docs/DEMO_SCRIPT.md`
- **Expected**: Demo script tells the presenter how to verify ZAI_API_KEY is set before starting step 6.
- **Actual**: Just says "Requires ZAI_API_KEY configured in the backend." No check command.
- **Suggested fix**: Add: "Verify: `curl http://localhost:3000/health/ready` or check `.env`."

### M-4: README still references GLM-4.6 in one place

- **Severity**: Medium (stale reference)
- **Affected area**: `README.md` line 7
- **Reproduction**: `grep "GLM-4.6" README.md`
- **Expected**: Should say GLM-5.2 (the Phase 8 default model).
- **Actual**: Says "GLM-4.6 (and successors)" — technically accurate but inconsistent with the rest of the docs which say GLM-5.2.
- **Suggested fix**: Change to "GLM-5.2 (and successors)".

## Low (3)

### L-1: Settings screen says "Android (Beta)" as platform info

- **Severity**: Low
- **Affected area**: `apps/mobile/lib/features/settings/settings_screen.dart`
- **Expected**: Platform info should use actual platform detection or be generic.
- **Actual**: Hardcoded `"Android (Beta)"` string.
- **Suggested fix**: Use `dart:io` Platform or remove the field. Acceptable for beta.

### L-2: Docker Compose `docker-compose.yml` has a Redis service that is never used

- **Severity**: Low
- **Affected area**: `docker-compose.yml`
- **Expected**: Only include services that are used.
- **Actual**: Redis service is included with `profiles: ["redis"]` (opt-in), which is acceptable but may confuse.
- **Suggested fix**: Add a comment explaining Redis is for future phases. Already has `profiles` so it doesn't start by default. Acceptable.

### L-3: `scripts/ws-smoke.mjs` requires `ws` package installed at root level

- **Severity**: Low
- **Affected area**: `scripts/ws-smoke.mjs`
- **Expected**: Script should document its dependency or be self-contained.
- **Actual**: Requires `ws` from root devDependencies. Works if `pnpm install` was run.
- **Suggested fix**: Add a comment at the top: "Requires `ws` package: `pnpm add -wD ws`"

## Polish (3)

### P-1: Bridge `emit-test-event` help text still says "Phase 0.5 hello slice"

- **Severity**: Polish
- **Affected area**: `crates/bridge/src/main.rs` line 112
- **Expected**: Help text should be current.
- **Actual**: Says "Emit a single test event to the API. Supports all 12 AgentEvent types." — acceptable, but the long_about in the command header mentions "Phase 0.5 hello slice" which is stale.
- **Suggested fix**: Remove the phase reference.

### P-2: `crates/bridge/src/bridge/daemon.rs` ASCII art box is slightly misaligned

- **Severity**: Polish
- **Affected area**: `crates/bridge/src/bridge/daemon.rs`
- **Expected**: Clean ASCII art.
- **Actual**: Box borders are slightly uneven on some lines.
- **Suggested fix**: Fix alignment. Acceptable for beta.

### P-3: Phase docs have inconsistent date format (some say 2026-01-01, some say 2026-07-07)

- **Severity**: Polish
- **Affected area**: Various docs
- **Expected**: Consistent dates.
- **Actual**: Initial scaffold docs use 2026-01-01; later phase docs use actual dates.
- **Suggested fix**: Standardize to actual implementation dates. Acceptable for beta.
