# Architecture

## Components

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                          │
│   ┌─────────────┐         ┌──────────────────┐         ┌─────────────┐  │
│   │   Flutter   │  HTTPS  │   services/api   │   WS    │  crates/    │  │
│   │   mobile    │ ◄─────► │   (Fastify + TS) │ ◄─────► │  bridge     │  │
│   │             │   +WS   │                  │         │  (Rust)     │  │
│   │  - Command  │         │  - Auth (JWT)    │         │             │  │
│   │  - Agent    │         │  - Postgres      │         │  - process  │  │
│   │  - Decision │         │  - Redis Pub/Sub │         │    lifecycle│  │
│   │  - Sessions │         │  - WS / SSE      │         │  - event    │  │
│   │  - Chat     │         │  - Provider      │         │    capture  │  │
│   │             │         │    adapters      │         │  - local    │  │
│   └─────────────┘         │  - Push (FCM/    │         │    buffer   │  │
│                            │    APNs)         │         │  - reconnect│  │
│                            └────────┬─────────┘         └──────┬──────┘  │
│                                     │                          │         │
│                                     │ HTTPS                    │ spawn   │
│                                     ▼                          ▼         │
│                            ┌──────────────────┐         ┌─────────────┐  │
│                            │   Z.ai / GLM-4   │         │  Local      │  │
│                            │   (chat / agent  │         │  agent      │  │
│                            │    APIs)         │         │  process    │  │
│                            └──────────────────┘         │  (CLI /     │  │
│                                                         │  GLM-5.2)   │  │
│                                                         └─────────────┘  │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

## Data flow — agent event

1. Local agent process emits structured output (file read, command run, etc.).
2. Bridge captures it, wraps in an `AgentEvent` (typed, sequenced, timestamped).
3. Bridge pushes event over authenticated WebSocket to `services/api`.
4. API validates event sequence (gap detection), writes to Postgres, publishes to Redis Pub/Sub channel `agent:{sessionId}:events`.
5. Mobile app (subscribed to that channel via API WS) receives the event.
6. Mobile UI renders the event in the activity stream, updates agent card, etc.

If the mobile client is offline: API queues high-priority events (Decision Required, Agent Failed) for push notification via FCM/APNs.

If the Bridge is offline: events buffered locally in `crates/bridge` (SQLite or file-based). On reconnect, Bridge replays the missing sequence range.

## Domain model (core entities)

See product brief → "DATABASE MODEL". Implementations live in `services/api/db/schema/`. Core entity in the protocol package:

```typescript
// packages/protocol/src/domain.ts (preview — see actual file for full schema)

interface AgentSession {
  id: string; // internal UUID
  providerSessionId: string | null;
  provider: 'zai' | 'simulated';
  model: string; // e.g. 'glm-4.6'
  projectId: string;
  title: string;
  status:
    'pending' | 'running' | 'waiting_for_user' | 'paused' | 'completed' | 'failed' | 'cancelled';
  startedAt: string; // ISO 8601
  updatedAt: string;
  completedAt: string | null;
  currentAction: string | null;
  progress: { current: number; total: number } | null;
  requiresHumanInput: boolean;
}
```

## Component responsibilities

### `apps/mobile` (Flutter)

- UI only. No direct Z.ai calls. No direct Bridge calls.
- Talks exclusively to `services/api` over HTTPS + WS.
- Caches event timeline locally (Drift / Isar) for offline viewing.
- Stale data must be visually labelled ("Last synced 2 min ago").
- Secrets (JWT, refresh token) in iOS Keychain / Android Keystore.

### `services/api` (Fastify + TS)

- Owns authoritative session state.
- Authenticates mobile (JWT) and Bridge (long-lived device tokens).
- Validates event sequence, deduplicates, persists to Postgres.
- Realtime fan-out via Redis Pub/Sub → WebSocket to mobile clients.
- Push notification dispatch (FCM, APNs).
- Hosts provider adapters (Z.ai, simulated). Adapter interface in `packages/protocol`.

### `crates/bridge` (Rust)

- Runs on the developer's machine as a daemon.
- Spawns / manages local agent processes (e.g. wraps `glm-agent` CLI).
- Captures structured events from agent stdout/stderr + filesystem watchers.
- Buffers events locally when offline; replays on reconnect.
- Validates every inbound control op from the mobile app against the device's authorised capabilities.
- Does NOT execute raw shell commands from the cloud. Every operation is a typed protocol op.

### `packages/protocol` (TS, shared)

- The single source of truth for event schemas, domain models, provider adapter interface, and protocol versioning.
- Consumed by `services/api` and `apps/mobile` (via TS→Dart codegen for mobile, or hand-mirrored).
- For Rust, the Bridge has its own `crates/bridge/src/protocol/` that mirrors the TS types (kept in sync by tests).

### `packages/instruments` (TS, shared)

- Telemetry definitions for the success metric: **human-wait idle time prevented**.

## Security boundaries

- **Mobile ↔ API**: HTTPS + JWT. JWT scopes: `mobile:read`, `mobile:write`.
- **Bridge ↔ API**: TLS + Bridge token (device-scoped). Bridge token scopes: `bridge:events:write`, `bridge:control:read`.
- **API ↔ Z.ai**: HTTPS + Z.ai API key. API key stored in API-side secret manager, never sent to mobile or Bridge.
- **Mobile → Bridge control ops**: not direct. Mobile sends op to API; API forwards to Bridge over the existing Bridge WebSocket. Bridge validates op against device capabilities.
- **No raw shell** anywhere in the mobile → machine path.
- **Audit log**: every remote control action (approve, pause, cancel, message) creates an `AuditEvent` row in Postgres.

## Failure modes (designed for)

- Mobile offline → API queues notifications; mobile syncs on reconnect.
- Bridge offline → local buffer; replays on reconnect.
- API down → Bridge buffers; mobile shows "API offline"; resume on recovery.
- Z.ai down → adapter returns `ProviderUnavailable`; agent marked `waiting_for_provider`; user notified.
- Event sequence gap → API requests replay from Bridge's local buffer.
- Duplicate events → idempotent ingestion via `(bridgeId, eventId)` unique constraint.
- Out-of-order events → events have monotonic sequence per session; API rejects retroactive updates below the high-water mark for non-commutative fields.

## Deployment (MVP target)

- **API**: Fly.io, single region, 1 GB RAM, autoscale on.
- **Postgres**: Fly.io managed Postgres (`fly pg`), daily backups.
- **Redis**: Upstash or Fly.io Redis, persistence on.
- **Mobile**: Android internal testing via Play Console; iOS TestFlight.
- **Bridge**: Distributed as a static binary via GitHub Releases. `cargo install glm-command-bridge` or curl install script.
