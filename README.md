# GLM Command (Unofficial)

[![CI](https://github.com/VampFay/glm-command/actions/workflows/ci.yml/badge.svg)](https://github.com/VampFay/glm-command/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/API-Fastify%20%2B%20TypeScript-3178C6?logo=typescript&logoColor=white)](services/api)
[![Rust](https://img.shields.io/badge/Bridge-Rust-000000?logo=rust&logoColor=white)](crates/bridge)
[![Flutter](https://img.shields.io/badge/Mobile-Flutter-02569B?logo=flutter&logoColor=white)](apps/mobile)

> The mobile command centre for autonomous GLM-powered AI agents.

> **Disclaimer:** This is an unofficial community project. It is not affiliated with, endorsed by, or sponsored by Z.ai or the GLM team. "GLM" is a trademark of its respective owners. This project integrates with Z.ai's public APIs only where documented; nothing here reverse-engineers, scrapes, or impersonates Z.ai's private endpoints.

GLM-5.2 (and successors) can work for hours on a codebase — auditing, refactoring, testing, debugging. **GLM Command** means the developer doesn't have to sit in front of the computer while it does.

Start an agent on your laptop. Leave. From your phone: see what it's doing, respond to decisions, approve actions, review diffs, pause/resume/cancel, browse session history. The phone becomes the command centre; the laptop is just where the agent runs.

---

## Status

**v0.1.0-beta.1 tagged and released.** Closed beta live. See [GitHub release](https://github.com/VampFay/glm-command/releases/tag/v0.1.0-beta.1).

| Phase | Goal                                                         | Status                               |
| ----- | ------------------------------------------------------------ | ------------------------------------ |
| 0     | Z.ai capability matrix                                       | 🟢 audited                           |
| 0.5   | "Hello slice" — one event end-to-end (Bridge → API → Mobile) | 🟢 done                              |
| 1     | Monorepo + tooling + CI                                      | 🟢 scaffolded                        |
| 2     | Agent Protocol (event schemas)                               | 🟢 all 12 types + shared fixtures    |
| 3     | Rust Bridge (process lifecycle, event emission, reconnect)   | 🟢 run + daemon + flush-buffer       |
| 4     | Backend ingestion (WebSocket, Postgres, Redis Pub/Sub)       | 🟢 Postgres + memory; in-process WS  |
| 5     | Flutter Command screen                                       | 🟢 session list + detail + live WS   |
| 6     | Agent Live View                                              | 🟢 polished live view + widgets      |
| 7     | Decision Centre                                              | 🟢 typed responses + bridge poll     |
| 8     | GLM-5.2 provider adapter                                     | 🟢 real Z.ai Chat Completions API    |
| 9     | Android Beta Packaging                                       | 🟢 identity + icon + signing + docs  |
| 10    | Security audit                                               | 🟢 threat model + token + redaction  |
| 11    | Performance & reliability                                    | 🟢 pagination + health + verified    |
| 12    | MVP release (Android internal beta)                          | 🟢 beta docs + preflight + templates |
| 13A   | Codebase re-audit & cleanup                                  | 🟢 audited + dead code removed       |
| 13B   | Persona-based beta testing                                   | 🟢 18 personas, 0 blockers           |

---

## Repository layout

```
glm-command/
├── apps/
│   └── mobile/                 # Flutter app (Android + iOS)
│       ├── android/            # Android project (Phase 9)
│       ├── lib/
│       │   ├── core/           # network, realtime, config, theme
│       │   ├── features/       # command, chat, sessions, settings
│       │   └── protocol/       # hand-mirrored event types
│       └── assets/brand/       # original app icon SVG
├── services/
│   └── api/                    # Fastify + TS + Drizzle + Postgres + Redis
│       ├── src/
│       │   ├── routes/         # bridge, sessions, decisions, zai-provider, health
│       │   ├── store/          # event-store, decision-response, session-summary
│       │   ├── providers/      # zai (real), simulated (dev)
│       │   ├── security/       # beta-token-auth, redact
│       │   ├── db/             # Drizzle schema + migrations
│       │   └── ws/             # WebSocket realtime handlers
│       ├── db/migrations/      # SQL migration files
│       └── tests/              # 108 API tests
├── crates/
│   └── bridge/                 # Rust daemon: connects local agents → backend
│       ├── src/bridge/         # session, sender, buffer, supervisor, daemon, decisions
│       └── tests/              # 13 fixture round-trip tests
├── packages/
│   ├── protocol/               # TS event schemas (shared Bridge↔API↔Mobile)
│   │   ├── fixtures/events/    # 12 JSON fixtures
│   │   └── tests/              # 51 protocol tests
│   └── instruments/            # Telemetry (the "idle-time-prevented" metric)
├── scripts/
│   ├── mobile/                 # Android build scripts
│   ├── security/               # Secret scan script
│   └── ws-smoke.mjs            # WebSocket smoke test
├── docs/                       # 20 documentation files
├── .github/workflows/ci.yml    # TS + Rust + Flutter CI
├── docker-compose.yml          # Postgres + Redis for local dev
└── .env.example                # All environment variables documented
```

---

## Prerequisites

| Tool       | Min ver | Notes                                                             |
| ---------- | ------- | ----------------------------------------------------------------- |
| Node.js    | 22+     | LTS recommended                                                   |
| pnpm       | 10+     | `corepack enable` or `npm i -g pnpm`                              |
| Rust       | 1.80+   | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |
| Flutter    | 3.24+   | Only needed for `apps/mobile`                                     |
| PostgreSQL | 16+     | For `services/api` (or run via Docker)                            |
| Redis      | 7+      | Optional — not required for Phase 4+                              |

---

## Quick start

```bash
git clone https://github.com/VampFay/glm-command.git
cd glm-command

pnpm install
cp .env.example .env       # edit .env — fill DATABASE_URL, JWT_SECRET, ZAI_API_KEY

# Build shared packages
pnpm --filter @glm-command/protocol build
pnpm --filter @glm-command/instruments build

# Start the API (default: memory store, port 3000)
pnpm api:dev

# In another terminal: run a supervised command via the Bridge
cargo build --release --all
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id demo \
  -- bash -lc "echo hello && sleep 1 && echo done"

# Or start a GLM-5.2 chat session (requires ZAI_API_KEY)
curl -X POST http://localhost:3000/v1/providers/zai/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Say hello in 3 words"}]}'

# Run the Flutter app
cd apps/mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

---

## Development

```bash
pnpm lint          # eslint across all TS packages
pnpm typecheck     # tsc --noEmit across all TS packages
pnpm test          # vitest across all TS packages (108 tests)
pnpm build         # build all TS packages

cargo fmt --all
cargo clippy --all-targets -- -D warnings
cargo test --all   # 41 Rust tests

cd apps/mobile
flutter analyze    # zero issues
dart format lib/
```

### Commit convention

**Conventional Commits** — `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`. Trunk-based: short-lived branches off `main`, PRs squash-merged.

---

## Architecture

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Summary:

```
┌─────────────┐     WS     ┌──────────────┐    WS    ┌───────────┐    TLS    ┌─────────┐
│  Flutter    │ ◄────────► │  services/   │ ◄──────► │  crates/  │ ◄───────► │ Local   │
│  mobile app │            │  api (Fastify│          │  bridge   │           │ agent   │
└─────────────┘            │  + Postgres  │          │  (Rust)   │           │ process │
                           │  + Redis)    │          └───────────┘           └─────────┘
                           └──────┬───────┘
                                  │  HTTPS (provider adapter)
                                  ▼
                           ┌──────────────┐
                           │  Z.ai GLM-5.2│
                           └──────────────┘
```

---

## Security

See [`SECURITY.md`](SECURITY.md), [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md), and [`docs/SECURITY_HARDENING.md`](docs/SECURITY_HARDENING.md). Summary:

- **No raw shell** from mobile → machine. Every action is a typed protocol op (`cancelAgent`, `approveDecision`, `pauseAgent`), validated by the Bridge.
- **Bridge tokens** are device-scoped, long-lived, revocable, separate from user JWTs.
- **ZAI_API_KEY** is backend-only. Never sent to mobile. Never logged.
- **Optional BETA_API_TOKEN** for protected endpoints in hosted beta.
- **TLS everywhere** for MVP. **E2E encryption** for file diffs is a Phase 2 option.
- **No scraping**, no cookie-stealing, no reverse-engineered Z.ai endpoints. Adapter-only.
- Every remote control action creates an **audit event**.
- **Secret scan**: `./scripts/security/check-secrets.sh`

---

## Security model (summary)

- **No raw shell** from mobile → machine. Every action is a typed protocol op (`cancelAgent`, `approveDecision`, `pauseAgent`), validated by the Bridge.
- **Bridge tokens** are device-scoped, long-lived, revocable, separate from user JWTs.
- **TLS everywhere** for MVP. **E2E encryption** for file diffs is a Phase 2 option.
- **No scraping**, no cookie-stealing, no reverse-engineered Z.ai endpoints. Adapter-only.
- Every remote control action creates an **audit event**.

Full threat model lives in `docs/THREAT_MODEL.md` (Phase 10).

---

## Documentation

| Document                                                                           | Description                                              |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`SECURITY.md`](SECURITY.md)                                                       | Vulnerability reporting & security boundaries            |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                                     | Component diagram, data flow, security boundaries        |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)                                           | 8 ADRs (monorepo, Fastify, Drizzle, Rust, Flutter, etc.) |
| [`docs/ZAI_CAPABILITY_MATRIX.md`](docs/ZAI_CAPABILITY_MATRIX.md)                   | Audited Z.ai capabilities (supported/forbidden)          |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md)                                     | Threat model with trust boundaries + risk assessment     |
| [`docs/SECURITY_HARDENING.md`](docs/SECURITY_HARDENING.md)                         | Practical hardening guide for dev + beta                 |
| [`docs/PRIVACY_POLICY_DRAFT.md`](docs/PRIVACY_POLICY_DRAFT.md)                     | Privacy policy draft for Play Store                      |
| [`docs/PLAY_STORE_DRAFT.md`](docs/PLAY_STORE_DRAFT.md)                             | Play Store listing copy                                  |
| [`docs/ANDROID_SIGNING.md`](docs/ANDROID_SIGNING.md)                               | Android signing key setup                                |
| [`docs/ANDROID_BETA_CHECKLIST.md`](docs/ANDROID_BETA_CHECKLIST.md)                 | Internal/closed testing checklist                        |
| [`docs/PHASE_0_5_HELLO_SLICE.md`](docs/PHASE_0_5_HELLO_SLICE.md)                   | Phase 0.5 — end-to-end hello slice                       |
| [`docs/PHASE_2_PROTOCOL_LOCKDOWN.md`](docs/PHASE_2_PROTOCOL_LOCKDOWN.md)           | Phase 2 — all 12 event types + fixtures                  |
| [`docs/PHASE_3_BRIDGE_DAEMON.md`](docs/PHASE_3_BRIDGE_DAEMON.md)                   | Phase 3 — real Bridge daemon                             |
| [`docs/PHASE_4_DURABLE_BACKEND.md`](docs/PHASE_4_DURABLE_BACKEND.md)               | Phase 4 — PostgreSQL event store                         |
| [`docs/PHASE_5_MOBILE_COMMAND_CENTRE.md`](docs/PHASE_5_MOBILE_COMMAND_CENTRE.md)   | Phase 5 — mobile command centre                          |
| [`docs/PHASE_6_AGENT_LIVE_VIEW.md`](docs/PHASE_6_AGENT_LIVE_VIEW.md)               | Phase 6 — Agent Live View polish                         |
| [`docs/PHASE_7_DECISION_CENTRE.md`](docs/PHASE_7_DECISION_CENTRE.md)               | Phase 7 — Decision Centre                                |
| [`docs/PHASE_8_ZAI_PROVIDER_ADAPTER.md`](docs/PHASE_8_ZAI_PROVIDER_ADAPTER.md)     | Phase 8 — Real Z.ai provider adapter                     |
| [`docs/PHASE_9_ANDROID_BETA_PACKAGING.md`](docs/PHASE_9_ANDROID_BETA_PACKAGING.md) | Phase 9 — Android beta packaging                         |
| [`docs/PHASE_10_SECURITY_AUDIT.md`](docs/PHASE_10_SECURITY_AUDIT.md)               | Phase 10 — Security audit                                |

---

## License

MIT — see [`LICENSE`](LICENSE).
