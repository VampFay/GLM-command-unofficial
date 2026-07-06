# GLM Command (Unofficial)

> The mobile command centre for autonomous GLM-powered AI agents.

> **Disclaimer:** This is an unofficial community project. It is not affiliated with, endorsed by, or sponsored by Z.ai or the GLM team. "GLM" is a trademark of its respective owners. This project integrates with Z.ai's public APIs only where documented; nothing here reverse-engineers, scrapes, or impersonates Z.ai's private endpoints.

GLM-4.6 (and successors) can work for hours on a codebase — auditing, refactoring, testing, debugging. **GLM Command** means the developer doesn't have to sit in front of the computer while it does.

Start an agent on your laptop. Leave. From your phone: see what it's doing, respond to decisions, approve actions, review diffs, pause/resume/cancel, browse session history. The phone becomes the command centre; the laptop is just where the agent runs.

---

## Status

**Phase 3 done** — real Bridge daemon: `run` supervises local commands, captures lifecycle events, buffers when API is offline, replays on `flush-buffer`. See [`docs/PHASE_3_BRIDGE_DAEMON.md`](docs/PHASE_3_BRIDGE_DAEMON.md), [`docs/PHASE_2_PROTOCOL_LOCKDOWN.md`](docs/PHASE_2_PROTOCOL_LOCKDOWN.md), [`docs/PHASE_0_5_HELLO_SLICE.md`](docs/PHASE_0_5_HELLO_SLICE.md).

| Phase | Goal                                                         | Status                            |
| ----- | ------------------------------------------------------------ | --------------------------------- |
| 0     | Z.ai capability matrix                                       | 🟡 template                       |
| 0.5   | "Hello slice" — one event end-to-end (Bridge → API → Mobile) | 🟢 done                           |
| 1     | Monorepo + tooling + CI                                      | 🟢 scaffolded                     |
| 2     | Agent Protocol (event schemas)                               | 🟢 all 12 types + shared fixtures |
| 3     | Rust Bridge (process lifecycle, event emission, reconnect)   | 🟢 run + daemon + flush-buffer    |
| 4     | Backend ingestion (WebSocket, Postgres, Redis Pub/Sub)       | 🟡 in-memory store + WS; no DB    |
| 5     | Flutter Command screen                                       | 🟡 demo-session only              |
| 6     | Agent Live View                                              | ⬜                                |
| 7     | Decision Centre + push                                       | ⬜                                |
| 8     | GLM-4.6 provider adapter                                     | ⬜                                |
| 9     | Session history + continuation                               | ⬜                                |
| 10    | Security audit                                               | ⬜                                |
| 11    | Performance pass                                             | ⬜                                |
| 12    | MVP release (Android internal beta)                          | ⬜                                |

---

## Repository layout

```
glm-command/
├── apps/
│   └── mobile/                 # Flutter app (Android + iOS)
├── services/
│   └── api/                    # Fastify + TS + Drizzle + Postgres + Redis
├── crates/
│   └── bridge/                 # Rust daemon: connects local agents → backend
├── packages/
│   ├── protocol/               # TS event schemas (shared Bridge↔API↔Mobile)
│   └── instruments/            # Telemetry (the "idle-time-prevented" metric)
├── docs/
│   ├── ZAI_CAPABILITY_MATRIX.md
│   ├── ARCHITECTURE.md
│   └── DECISIONS.md            # ADR log
└── .github/workflows/ci.yml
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
| Redis      | 7+      | For `services/api`                                                |

---

## Quick start

```bash
git clone https://github.com/VampFay/GLM-command-unofficial.git
cd GLM-command-unofficial

pnpm install
cp .env.example .env       # edit .env — fill DATABASE_URL, REDIS_URL, JWT_SECRET, ZAI_API_KEY

pnpm api:dev               # → http://localhost:3000/health
pnpm bridge -- --help      # in another terminal
cd apps/mobile && flutter pub get && flutter run
```

---

## Development

```bash
pnpm lint          # eslint across all TS packages
pnpm typecheck     # tsc --noEmit across all TS packages
pnpm test          # vitest across all TS packages
pnpm build         # build all TS packages

cargo fmt --all
cargo clippy --all-targets -- -D warnings
cargo test --all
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
                           │  Z.ai GLM-4  │
                           └──────────────┘
```

---

## Security model (summary)

- **No raw shell** from mobile → machine. Every action is a typed protocol op (`cancelAgent`, `approveDecision`, `pauseAgent`), validated by the Bridge.
- **Bridge tokens** are device-scoped, long-lived, revocable, separate from user JWTs.
- **TLS everywhere** for MVP. **E2E encryption** for file diffs is a Phase 2 option (data model doesn't preclude it).
- **No scraping**, no cookie-stealing, no reverse-engineered Z.ai endpoints. Adapter-only.
- Every remote control action creates an **audit event**.

Full threat model lives in `docs/SECURITY.md` (Phase 10).

---

## License

MIT — see [`LICENSE`](LICENSE).
