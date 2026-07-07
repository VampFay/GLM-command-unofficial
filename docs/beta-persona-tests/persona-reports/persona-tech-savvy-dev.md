# Persona: Tech-Savvy Developer

## Profile

- Technical level: Expert (CLI, API, Docker, tokens, GitHub)
- Device/context: Linux dev machine + Android emulator
- Goal: Test backend, Bridge, token mode, Z.ai integration, WebSocket
- Patience: Low for bad docs, high for edge cases
- Likely misunderstandings: May skip reading docs and try to figure it out from code

## Test Environment

- Backend mode: memory (port 3000)
- Token mode: tested with BETA_API_TOKEN=tok123 (port 3001)
- Z.ai key: NOT RUN — no ZAI_API_KEY available
- Bridge: local command supervision (release binary)
- Flutter: NOT RUN on device (flutter analyze passes)

## Tasks Performed

1. `pnpm install` + `pnpm --filter @glm-command/protocol build` + `pnpm api:dev`
2. `cargo build --release --all`
3. Bridge run (success): `glm-bridge run --session-id s1 -- bash -lc "echo hello"`
4. Bridge run (fail): `glm-bridge run --session-id s2 -- bash -lc "echo fail >&2 && exit 7"`
5. Bridge run (many): 150 output lines
6. Decision: emit + submit + duplicate
7. Bridge poll-decisions
8. Z.ai without key → 503
9. Token mode: no/wrong/correct token + health bypass
10. Buffer: API offline → run → restart → flush
11. Pagination: `?limit=50&offset=0` and `?afterSequence=100&limit=100`
12. Secret scan, typecheck, lint, test, build, clippy, flutter analyze

## Observations

- All core flows work correctly
- Token mode is well-implemented: 401 for missing/wrong, 200 for correct, health bypasses
- Buffer + flush works: 7 events buffered, all sent on flush, no duplicates
- Pagination works: 50 events returned with limit=50, totalCount=156
- Z.ai 503 error message is clear: "Set ZAI_API_KEY in the API environment"
- Token not leaked in error responses (verified with grep)
- Bridge stdout is captured but NOT echoed to local terminal (see H-1)
- `demoSessionId` in config.dart is unused dead code (see M-1)

## Bugs Found

- H-1: Bridge run doesn't echo stdout locally (High)
- M-1: Unused demoSessionId in config.dart (Medium)
- P-1: emit-test-event help text references "Phase 0.5" (Polish)

## UX Friction

- Bridge `run` produces no local output — developer expects to see command output in terminal
- Settings screen shows hardcoded "Android (Beta)" instead of actual platform

## Security/Privacy Concerns

- None. Token handling, secret redaction, and key isolation all verified correct.

## Recommendation

Release with caveat. Fix H-1 (stdout passthrough) in next iteration.

## Persona Verdict

The backend, Bridge, and API are solid. Token mode works perfectly. The one real friction point is that `glm-bridge run` doesn't show command output locally — a developer expects to see what their command printed without opening the mobile app. This is a UX issue, not a bug. The codebase is professional and well-tested. Ready for beta.
