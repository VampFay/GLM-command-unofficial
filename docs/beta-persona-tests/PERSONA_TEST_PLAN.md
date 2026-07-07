# Persona Test Plan

## Overview

Simulated beta testing of GLM Command using 18 fictionalized user archetypes. Each persona evaluates the product from their perspective, testing real flows against the actual running API + Bridge + Flutter codebase.

## Test Environment

| Component                    | Status                                  |
| ---------------------------- | --------------------------------------- |
| API (memory mode, port 3000) | ✅ Running                              |
| API (token mode, port 3001)  | ✅ Tested                               |
| Rust Bridge (release binary) | ✅ Built                                |
| Flutter app                  | ✅ `flutter analyze` passes (no device) |
| Z.ai provider                | ⚠️ No ZAI_API_KEY — 503 tested          |
| Android device               | ❌ No physical device                   |
| Postgres                     | ❌ Not running (memory mode only)       |

## Scenarios Executed

| #   | Scenario                                            | Status        | Method                            |
| --- | --------------------------------------------------- | ------------- | --------------------------------- |
| 1   | Baseline health/readiness                           | ✅ PASS       | curl                              |
| 2   | Successful local command                            | ✅ PASS       | bridge run + curl verify          |
| 3   | Failed local command (exit 7 + stderr)              | ✅ PASS       | bridge run + curl verify          |
| 4   | Many output lines (150 events)                      | ✅ PASS       | bridge run + pagination verify    |
| 5   | Decision Centre (emit + submit + duplicate)         | ✅ PASS       | emit-test-event + curl POST       |
| 6   | Bridge poll-decisions                               | ✅ PASS       | bridge poll-decisions             |
| 7   | Z.ai without API key                                | ✅ PASS (503) | curl POST                         |
| 8   | Token mode (no/wrong/correct token + health bypass) | ✅ PASS       | curl with/without auth            |
| 9   | Token not leaked in error                           | ✅ PASS       | grep response body                |
| 10  | Buffer + flush (API offline → online)               | ✅ PASS       | bridge run offline + flush-buffer |
| 11  | Session list pagination                             | ✅ PASS       | curl with limit/offset            |
| 12  | Event timeline pagination (afterSequence)           | ✅ PASS       | curl with afterSequence           |
| 13  | Secret scan                                         | ✅ PASS       | check-secrets.sh                  |
| 14  | Flutter analyze                                     | ✅ PASS       | zero issues                       |
| 15  | TS pipeline (typecheck/lint/test/build)             | ✅ PASS       | 120 tests pass                    |
| 16  | Rust pipeline (fmt/clippy/test/build)               | ✅ PASS       | 41 tests pass                     |

## Scenarios NOT Run

| #   | Scenario                           | Reason                                   |
| --- | ---------------------------------- | ---------------------------------------- |
| A   | Physical Android device test       | No physical device available             |
| B   | Real Z.ai GLM-5.2 call             | No ZAI_API_KEY available                 |
| C   | Postgres durable mode              | Postgres not running in this environment |
| D   | WebSocket live streaming on device | Requires Flutter device                  |
| E   | Push notifications                 | Not implemented (documented limitation)  |

## Persona Matrix

See `PERSONA_MATRIX.md` for the full list of 18 personas.
