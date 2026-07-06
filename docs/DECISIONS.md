# Architecture Decision Records

> Numbered, immutable, append-only. New decision = new entry. Never edit a prior entry; supersede it.

Format: `ADR-NNNN — Title — Status (Proposed | Accepted | Superseded | Deprecated)`

---

## ADR-0001 — Monorepo with pnpm workspaces + Cargo workspace — Accepted

**Date**: 2026-01-01

**Context**. The product has four components with shared types: a Flutter mobile app, a Node.js backend, a Rust bridge, and a shared protocol package. The protocol types MUST stay in sync across TS and Rust.

**Decision**. Use a single git repository. pnpm workspaces for the JS/TS side (`apps/*`, `services/*`, `packages/*`). Cargo workspace for the Rust side (`crates/*`).

**Consequences**.

- ✅ Single source of truth for protocol types (`packages/protocol`).
- ✅ Atomic commits across mobile + API + bridge.
- ✅ One CI pipeline, one PR template, one issue tracker.
- ⚠️ Rust ↔ TS sync requires either codegen or hand-mirrored types with cross-tests. Chose hand-mirrored + cross-tests for MVP.
- ⚠️ Flutter is not pnpm-managed; `apps/mobile` is its own pub workspace. Acceptable.

---

## ADR-0002 — Fastify over NestJS for the API — Accepted

**Date**: 2026-01-01

**Context**. Backend needs WebSocket support, low overhead, TS-native schema validation, and minimal magic. NestJS adds decorators + DI + module system; Fastify is lighter.

**Decision**. Use **Fastify** with `@fastify/websocket`, `@fastify/cors`, `@fastify/jwt`, and `zod` for schema validation. No NestJS.

**Consequences**.

- ✅ Smaller dep tree, faster cold start.
- ✅ Explicit request lifecycle.
- ⚠️ Less hand-holding than NestJS — we write our own module boundaries.
- ⚠️ No built-in DI; use `fastify-plugin` + decorators for service injection.

---

## ADR-0003 — Drizzle ORM over Prisma — Accepted

**Date**: 2026-01-01

**Context**. DB ORM choice locks in migration tooling and schema DSL for the life of the project. Prisma is heavier; Drizzle is TS-native and SQL-flavoured.

**Decision**. Use **Drizzle Kit** + `drizzle-orm` for Postgres. Schema in `services/api/db/schema/*.ts`. Migrations via `drizzle-kit generate` + `drizzle-kit migrate`.

**Consequences**.

- ✅ No binary query engine. Smaller deploy image.
- ✅ Schema is plain TS; typecheck catches schema bugs at compile time.
- ✅ SQL-flavoured queries — easier to optimise based on `EXPLAIN ANALYZE`.

---

## ADR-0004 — Rust for the Bridge — Accepted

**Date**: 2026-01-01

**Context**. The Bridge runs on the developer's machine, brokers process lifecycle, captures events, buffers locally when offline, reconnects. Performance and memory safety matter; resource footprint should be small.

**Decision**. Implement the Bridge in **Rust**. Use `tokio` for async, `clap` for CLI, `tracing` for logs, `serde` for serialisation.

**Consequences**.

- ✅ Small binary (~10 MB stripped), low memory (~20 MB idle), fast startup.
- ✅ Memory-safe by construction.
- ⚠️ Slower to develop than Go or Node. Acceptable — the Bridge's surface area is small and stable.
- ⚠️ Distributing Rust binaries per-OS requires CI matrix builds (Linux, macOS arm64 + x86_64, Windows).

---

## ADR-0005 — Flutter for mobile — Accepted

**Date**: 2026-01-01

**Context**. Mobile targets are Android (MVP) + iOS (Phase 2). Single codebase is desirable.

**Decision**. Use **Flutter** with **Riverpod** for state management. Feature-based module structure under `apps/mobile/lib/features/`.

**Consequences**.

- ✅ Single codebase for Android + iOS.
- ✅ Skia rendering = consistent UI across platforms.
- ✅ Riverpod is compile-safe, testable, low-boilerplate.
- ⚠️ Dart is a second language for the repo. Mitigated by sharing protocol types via codegen or hand-mirror.

---

## ADR-0006 — Protocol versioning — Proposed

**Date**: 2026-01-01

**Context**. The Bridge, API, and Mobile all consume `AgentEvent` schemas. These will evolve. Backwards-incompatible changes must be deliberate.

**Decision** (proposed). Every event carries a `protocolVersion: string` (semver). The API accepts events with `protocolVersion` ≥ the API's minimum supported. Breaking changes bump MAJOR. Additive changes bump MINOR.

**Consequences**.

- ✅ Old Bridges keep working against new APIs (within a MAJOR).
- ✅ Mobile can detect when it's behind and prompt for update.
- ⚠️ Requires discipline — every event schema change must consider compat.

---

## ADR-0007 — No-simulation rule for production — Accepted

**Date**: 2026-01-01

**Context**. The product brief forbids fake integrations. But for local dev we need a way to test the pipeline without burning Z.ai tokens.

**Decision**. Simulated providers are allowed **only** when explicitly declared via `ProviderAdapter.kind === 'simulated'`. The API must refuse to start with a simulated adapter in production mode (`NODE_ENV=production`). Simulated events must be visually labelled in the mobile UI ("SIMULATED" badge).

**Consequences**.

- ✅ Local dev loop is fast and free.
- ✅ No risk of shipping a "fake" product.
- ✅ Clear separation in code: `services/api/src/providers/simulated/` vs `services/api/src/providers/zai/`.

---

## ADR-0008 — Bridge tokens vs user JWTs — Accepted

**Date**: 2026-01-01

**Context**. The Bridge authenticates to the API as a device, not as a user. Mobile authenticates as a user. Conflating the two leads to security bugs.

**Decision**. Two distinct token types:

1. **User JWT** — short-lived (15 min access, 7 day refresh), issued to mobile clients on login. Scopes: `mobile:read`, `mobile:write`.
2. **Bridge token** — long-lived (365 days, rotatable), issued per-device via a user-authenticated "register device" flow. Scopes: `bridge:events:write`, `bridge:control:read`. Bound to a single `userId` + `deviceId`.

The API enforces scope checks on every route.

**Consequences**.

- ✅ Compartmentalised blast radius.
- ✅ Bridge tokens can be revoked per-device without affecting the user's mobile sessions.
- ⚠️ Two token issuance flows to maintain. Acceptable.
