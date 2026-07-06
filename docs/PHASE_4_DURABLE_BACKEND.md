# Phase 4 — Durable Backend

Phase 4 replaces the in-memory event store with a durable PostgreSQL-backed implementation. The API now survives restarts — events and sessions persist.

The event log remains the source of truth. Session summaries are still derived from events. No duplicate session state.

## What's new

| Component                                              | Change                                                                                                                                                                            |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/api/src/store/event-store.ts`                | `EventStore` interface is now **async** (`Promise<IngestResult>` etc). Both implementations conform.                                                                              |
| `services/api/src/store/postgres-event-store.ts`       | **New**: `PostgresEventStore` — durable event log backed by PostgreSQL via Drizzle ORM. SERIALIZABLE transactions for atomic high-water check + insert.                           |
| `services/api/src/store/index.ts`                      | **New**: store factory. Selects `InMemoryEventStore` or `PostgresEventStore` based on `EVENT_STORE` env var. Fails fast if `postgres` is selected without a valid `DATABASE_URL`. |
| `services/api/src/store/event-mapping.ts`              | **New**: row ↔ event mapping.                                                                                                                                                     |
| `services/api/src/db/schema/agent-events.ts`           | **New**: Drizzle schema for `agent_events` table.                                                                                                                                 |
| `services/api/src/db/migrations/0001_agent_events.sql` | **New**: raw SQL migration.                                                                                                                                                       |
| `services/api/src/db/run-migrations.ts`                | **New**: standalone migration runner (`pnpm db:migrate:sql`).                                                                                                                     |
| `services/api/src/server.ts`                           | Runs migrations on startup (postgres mode). Closes DB pool on shutdown.                                                                                                           |
| `services/api/src/config.ts`                           | Added `EVENT_STORE` env var. `DATABASE_URL` validated to be a Postgres URL.                                                                                                       |
| `services/api/tests/postgres-integration.test.ts`      | **New**: 8 integration tests gated by `RUN_POSTGRES_TESTS=1`.                                                                                                                     |
| `docker-compose.yml`                                   | **New**: Postgres + optional Redis for local dev.                                                                                                                                 |
| `scripts/start-postgres.sh`                            | **New**: helper to start Postgres via Docker Compose.                                                                                                                             |

## Architecture

```
┌──────────────┐    POST     ┌──────────────────────────┐
│  Bridge      │ ──────────► │  POST /v1/bridge/events  │
│  (Rust)      │             │                          │
└──────────────┘             │  ┌────────────────────┐  │
                             │  │  EventStore        │  │
┌──────────────┐    GET      │  │  (interface)       │  │
│  Mobile      │ ◄────────── │  │                    │  │
│  (Flutter)   │             │  │  ┌──────────────┐  │  │
└──────────────┘             │  │  │ InMemory     │  │  │
                             │  │  │ (default)    │  │  │
┌──────────────┐    WS       │  │  └──────────────┘  │  │
│  Mobile      │ ◄────────── │  │                    │  │
│  (Flutter)   │             │  │  ┌──────────────┐  │  │
└──────────────┘             │  │  │ Postgres     │  │  │
                             │  │  │ (durable)    │  │  │
                             │  │  └──────┬───────┘  │  │
                             │  └─────────┼──────────┘  │
                             └────────────┼─────────────┘
                                          │
                              ┌───────────▼───────────┐
                              │  PostgreSQL           │
                              │  agent_events table   │
                              │  (source of truth)    │
                              └───────────────────────┘
```

**Realtime fan-out**: in-process `EventEmitter`. Both `InMemoryEventStore` and `PostgresEventStore` extend `EventEmitter` and emit `'event'` on ingest. The WebSocket handler subscribes to this. Multi-instance API deployment would need Redis Pub/Sub (not implemented in Phase 4 — documented as a limitation).

## Database schema

```sql
CREATE TABLE agent_events (
  id               BIGSERIAL    PRIMARY KEY,
  event_id         TEXT         NOT NULL,
  bridge_id        TEXT         NOT NULL,
  session_id       TEXT         NOT NULL,
  sequence         BIGINT       NOT NULL,
  protocol_version VARCHAR(32)  NOT NULL,
  event_type       VARCHAR(64)  NOT NULL,
  timestamp        TIMESTAMPTZ  NOT NULL,
  payload          JSONB        NOT NULL,
  provider         VARCHAR(32),       -- denormalised from session_started
  model            VARCHAR(128),      -- denormalised from session_started
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Idempotency: re-delivery of (bridge_id, event_id) is a no-op.
CREATE UNIQUE INDEX agent_events_bridge_event_unique
  ON agent_events (bridge_id, event_id);

-- Query pattern indexes.
CREATE INDEX agent_events_session_id_idx   ON agent_events (session_id);
CREATE INDEX agent_events_bridge_id_idx    ON agent_events (bridge_id);
CREATE INDEX agent_events_event_type_idx   ON agent_events (event_type);
CREATE INDEX agent_events_timestamp_idx    ON agent_events (timestamp);
CREATE INDEX agent_events_created_at_idx   ON agent_events (created_at);
CREATE INDEX agent_events_session_timestamp_idx ON agent_events (session_id, timestamp);
```

**Design decisions:**

- `id` BIGSERIAL: internal row ID, monotonic by insertion. Not the same as `sequence` (which is per-session).
- `payload` JSONB: the full typed payload.eventType-discriminated.
- `provider` + `model`: denormalised from `session_started` payload for fast session-summary derivation without scanning JSONB.
- No separate `sessions` table — summaries are derived from events.
- `UNIQUE (bridge_id, event_id)`: idempotency key.

## Environment variables

| Variable       | Default  | Description                                                                                                      |
| -------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| `EVENT_STORE`  | `memory` | `memory` (in-memory, lost on restart) or `postgres` (durable)                                                    |
| `DATABASE_URL` | _(none)_ | Postgres connection URL. Required when `EVENT_STORE=postgres`. Must start with `postgres://` or `postgresql://`. |
| `REDIS_URL`    | _(none)_ | Optional. Not required for Phase 4 (realtime uses in-process EventEmitter).                                      |

**Failure modes:**

- `EVENT_STORE=postgres` + no `DATABASE_URL` → API fails fast at startup with a clear error.
- `EVENT_STORE=postgres` + invalid `DATABASE_URL` (e.g. not postgres://) → API fails fast.
- `EVENT_STORE=postgres` + unreachable Postgres → API fails fast with `ECONNREFUSED`.
- `EVENT_STORE=memory` in production → API starts but logs a warning.

**No silent fallback.** If postgres is requested but unavailable, the API does NOT fall back to memory — that would hide a serious misconfiguration.

## Setup

### Option 1: Docker Compose (recommended)

```bash
docker compose up -d postgres
# Postgres is now on localhost:5432
# DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command
```

### Option 2: Manual Postgres

```bash
# macOS:
brew install postgresql@17 && brew services start postgresql@17
createdb glm_command

# Ubuntu:
sudo apt install postgresql-17
sudo -u postgres createdb glm_command
```

### Run with Postgres

```bash
# Set env vars
export EVENT_STORE=postgres
export DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command

# Start API (migrations run automatically on first start)
pnpm api:dev

# Or run migrations manually:
pnpm --filter @glm-command/api db:migrate:sql
```

### Run with memory (default, for tests)

```bash
# No env vars needed — memory is the default
pnpm api:dev
```

## Migration commands

```bash
# Run migrations (idempotent — safe to run multiple times)
pnpm --filter @glm-command/api db:migrate:sql

# Or via the API startup (migrations run automatically in postgres mode)
EVENT_STORE=postgres DATABASE_URL=... pnpm api:dev
```

Migrations are tracked in a `__migrations` table. Each `.sql` file in `db/migrations/` is applied once, in alphabetical order.

## Smoke tests

### A. Durable successful session

```bash
# Start Postgres + API
docker compose up -d postgres
export EVENT_STORE=postgres
export DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command
pnpm api:dev

# Run a bridge command
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id durable-success \
  -- bash -lc "echo hello && sleep 1 && echo done"

# Verify
curl http://localhost:3000/v1/sessions | jq '.sessions[] | {sessionId, status, eventCount, exitCode}'
# → status: completed, exitCode: 0

# Restart the API (Ctrl+C, then restart)
# ... API restarts ...

# Verify session survived
curl http://localhost:3000/v1/sessions | jq '.sessions[] | {sessionId, status, eventCount}'
# → session still there, events still there

curl http://localhost:3000/v1/sessions/durable-success/events | jq '.count'
# → 8 (or however many events the command produced)
```

### B. Durable failed session

```bash
./target/release/glm-bridge run \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id durable-fail \
  -- bash -lc "echo before-fail && exit 7"

curl http://localhost:3000/v1/sessions/durable-fail | jq '{status, exitCode, failureReason}'
# → status: failed, exitCode: 7, failureReason: "Command exited with code 7"

# Restart API — session still there with failed status
```

### C. WebSocket still works

```bash
# Terminal 1: API with postgres
EVENT_STORE=postgres DATABASE_URL=... pnpm api:dev

# Terminal 2: WS smoke
node scripts/ws-smoke.mjs
# → stream_open + event frames received

# Terminal 3: bridge run
./target/release/glm-bridge run --session-id ws-test -- bash -lc "echo live"
# → event appears in WS client live
```

### D. Postgres integration tests

```bash
# Start Postgres
docker compose up -d postgres

# Run integration tests
DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command \
  pnpm --filter @glm-command/api test:integration
```

**Expected:** 8 tests pass (ingest, idempotency, sequence regression, ordering, summary derivation, failure derivation, persistence across store restart, listAllSessions).

## Rollback notes

To roll back from Phase 4 to Phase 3 (in-memory only):

1. Set `EVENT_STORE=memory` (or unset it — memory is the default).
2. Restart the API.
3. The API will use `InMemoryEventStore`. Events from previous Postgres sessions are NOT loaded into memory — they're still in Postgres but not visible to the memory store.

To roll back the database schema:

```sql
DROP TABLE IF EXISTS agent_events;
DROP TABLE IF EXISTS __migrations;
```

## Why the event log remains the source of truth

- **No `sessions` table.** Session summaries are derived from events on every `GET /v1/sessions` call. This avoids state drift between the event log and a denormalised sessions table.
- **Derivation is fast** for MVP-scale (hundreds of events per session). Phase 11 (performance) may add a materialised summary view if measured query times exceed targets.
- **`provider` and `model` are denormalised** into the `agent_events` row (only set on `session_started` events). This is a measured optimisation: it lets the summary derivation find the session's provider/model without scanning all events' JSONB payloads. It is NOT a separate session state — it's a cached field on the event row itself.

## Known limitations

1. **In-process EventEmitter for realtime.** Single-instance only. Multi-instance API deployment needs Redis Pub/Sub for cross-instance event fan-out. Documented as a future improvement.
2. **No connection pooling tuning.** The Postgres pool uses `max: 10` connections. Production should tune this based on expected load.
3. **`listAllSessions()` scans all events.** For large datasets, this is expensive. Phase 11 will add a `DISTINCT ON (session_id)` query or a materialised summary view.
4. **Migrations are raw SQL.** No drizzle-kit journal file. This is intentional — simpler, fewer moving parts, easier to audit. The `__migrations` table tracks applied files.
5. **Postgres integration tests are gated.** They require `RUN_POSTGRES_TESTS=1` + a live Postgres. They skip gracefully by default. The unit tests (InMemoryEventStore) run in every CI environment.
6. **No Postgres in the dev container.** The restricted container environment does not have Postgres installed. The implementation is complete and typechecked; integration tests are designed to run locally with Docker Compose.

## Test coverage

### Regular tests (always run, no Postgres required)

- `tests/health.test.ts` (2 tests)
- `tests/events.test.ts` (13 tests) — validation, ingestion, idempotency, regression, ordering
- `tests/fixtures.test.ts` (21 tests) — all 12 event types accepted + streamed
- `tests/session-summary.test.ts` (15 tests) — derivation logic
- `tests/sessions-endpoint.test.ts` (6 tests) — endpoint integration
- `tests/postgres-integration.test.ts` (1 test runs, 8 skipped) — gating sanity check

**Total: 58 pass + 8 skipped = 66 tests.**

### Integration tests (gated by `RUN_POSTGRES_TESTS=1`)

- `tests/postgres-integration.test.ts` (8 tests):
  - Ingests a session_started event and retrieves it
  - Idempotency: re-ingesting the same event returns duplicate
  - Sequence regression: a different event with old sequence is rejected
  - Events are returned sorted by sequence
  - Derives a session summary from the stored events
  - Derives failure summary from session_failed
  - Survives a store restart (persistence)
  - listAllSessions returns all sessions with their events

### Rust tests (unchanged)

38 tests (25 internal + 13 fixture round-trip).
