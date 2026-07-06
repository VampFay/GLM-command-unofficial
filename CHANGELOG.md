# Changelog

All notable changes to GLM Command are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added — Phase 0 + Phase 1 scaffolding

- Monorepo structure: `apps/mobile`, `services/api`, `crates/bridge`, `packages/protocol`, `packages/instruments`, `docs/`
- Root tooling: pnpm workspace, turbo, tsconfig base, Cargo workspace, rust-toolchain, prettier, editorconfig, eslint flat config
- Root docs: `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE` (MIT)
- `docs/ZAI_CAPABILITY_MATRIX.md` — Phase 0 template (to be filled in before any production Z.ai integration code)
- `docs/ARCHITECTURE.md` — component diagram, data flow, security summary
- `docs/DECISIONS.md` — ADR log initialized (8 ADRs)
- `packages/protocol` — TypeScript event schemas (`AgentEvent` union, 12 event types from Phase 2 spec) + domain models + `ProviderAdapter` interface + capability flags
- `packages/instruments` — telemetry stubs (`HumanWaitIdleTimePrevented` metric definition + helper + tests)
- `services/api` — Fastify skeleton, `/health` + `/health/ready` endpoints, WebSocket server stubs (`/ws/bridge`, `/ws/mobile`), Drizzle config (no schema yet), simulated provider, Z.ai provider stub
- `crates/bridge` — Rust binary (`glm-bridge`), `clap` CLI (`start`, `status`, `sessions`, `version`), tracing init, protocol mirror module with round-trip serialization tests
- `apps/mobile` — Flutter project skeleton (pubspec + lib structure; `flutter pub get` will work when cloned locally). Dark-first calm theme. Command screen placeholder.
- `.github/workflows/ci.yml` — lint + typecheck + test for TS; `cargo check` + `cargo clippy` + `cargo test` for Rust; `flutter analyze` for mobile

### Not yet implemented

- Phase 0.5: "Hello slice" end-to-end test
- Phase 2: full Agent Protocol with serialization tests
- Phase 3: real Bridge process lifecycle (currently a stub)
- Phase 4: real backend ingestion + Postgres schema + Redis Pub/Sub
- Phase 5+: Flutter UI
- Phase 8: real Z.ai provider adapter (blocked on Phase 0 capability matrix completion)
- Phase 10: security audit
- Phase 12: MVP release

## [0.1.0] — when MVP ships

TBD.
