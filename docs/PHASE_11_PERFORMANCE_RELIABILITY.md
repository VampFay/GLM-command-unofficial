# Phase 11 — Performance & Reliability Pass

Phase 11 profiles and hardens the system for realistic beta usage. No new features — only performance, reliability, resilience, and cleanup.

## What was fixed

### Session list pagination

- `GET /v1/sessions?limit=50&offset=0` — default limit 50, max 200
- Returns `totalCount`, `count`, `limit`, `offset` in response
- Both InMemoryEventStore and PostgresEventStore support paginated summary retrieval
- Invalid limits/offsets return 400

### Event timeline pagination

- `GET /v1/sessions/:sessionId/events?limit=200&offset=0&afterSequence=123`
- Default limit 200, max 1000
- `afterSequence` filters events with `sequence > N` (for incremental fetch after WS reconnect)
- Returns `totalCount`, `count`, `limit`, `offset`, `afterSequence` in response
- Existing behavior preserved when no query params are provided
- Both stores support it

### Health/readiness improvement

- `GET /health/ready` now checks store connectivity via `eventStore.size()`
- Returns 503 if store is unreachable

### EventStore interface extended

- `listBySessionPaginated(sessionId, { afterSequence?, limit, offset })` → `{ events, totalCount }`
- `listSessionSummariesPaginated({ limit, offset })` → `{ summaries, totalCount }`
- Both InMemoryEventStore and PostgresEventStore implement the new methods

### Mobile rendering verified

- `ListView.builder` used for session list (efficient)
- `ListView.builder` used for event timeline (efficient)
- Terminal output card capped at 100 lines with "⋯ N earlier lines hidden ⋯" indicator
- `EventTimeline` uses `shrinkWrap: true` + `NeverScrollableScrollPhysics` (embedded in parent scroll)
- Duplicate events handled by `eventId` dedup in `SessionEventStream`
- Events sorted by sequence in `SessionEventStream._emitEvents()`
- `flutter analyze`: **No issues found**

## Current bottlenecks (documented)

### API

1. **`listAllSessions()` in Postgres mode** loads ALL events from ALL sessions into memory, then derives summaries. For >1000 sessions with >100 events each, this is O(N*M). Future: replace with `DISTINCT ON (session_id)` query for latest event per session + window functions for summary fields.
2. **`listSessionSummariesPaginated()`** still derives all summaries then slices. The pagination limits response size but not computation. Future: push pagination into the SQL query.

### WebSocket

3. **Per-connection EventEmitter listener** — each WS subscriber adds a listener to the store's EventEmitter. For 100+ concurrent subscribers, this is O(N) per event. Future: use a single fan-out function.

### Bridge

4. **JSONL buffer** — `flush_to_sender()` reads all buffered events into memory, sends them one by one, then rewrites the file. For large buffers (1000+ events), this is memory-intensive. Future: stream from file, line by line.

### Mobile

5. **`SessionEventStream` holds all events in memory** via `_eventsById` Map. For sessions with 10,000+ events, this consumes significant memory. Future: paginate event loading + virtualize the timeline.

## Expected MVP load

| Metric                | Expected     | Current capacity        |
| --------------------- | ------------ | ----------------------- |
| Concurrent sessions   | 5–20         | ✅ Fine                 |
| Events per session    | 10–500       | ✅ Fine                 |
| Total events          | 100–5,000    | ✅ Fine                 |
| Concurrent WS clients | 1–5          | ✅ Fine                 |
| Sessions in list      | 10–100       | ✅ Fine with pagination |
| Bridge buffer size    | 0–100 events | ✅ Fine                 |
| Z.ai chat requests    | 1–50/day     | ✅ Fine                 |

## What remains future work

1. **SQL-level session summary derivation** — replace in-memory derivation with `DISTINCT ON` + window functions
2. **Rate limiting** — per-IP + per-token rate limiting middleware
3. **WS heartbeat/ping** — server-side ping to detect stale connections
4. **Bridge buffer streaming** — line-by-line flush instead of load-all-rewrite
5. **Mobile event virtualization** — only render visible timeline items
6. **Connection pooling tuning** — Postgres pool max=10 is fine for MVP; tune for production
7. **Query plan analysis** — run `EXPLAIN ANALYZE` on real Postgres with real data

## Tests added

- **12 pagination tests** (`tests/pagination.test.ts`):
  - Session list: default limit, limit+offset, reject >200, reject <1, reject negative offset
  - Event timeline: no params, limit, afterSequence, afterSequence+limit, reject >1000, beyond last event
  - Health/ready: store check in memory mode

## Verification (all clean)

```
check-secrets.sh     → ✓ No secrets found
flutter analyze      → No issues found
pnpm typecheck       → 5/5 packages
pnpm lint            → 0 errors
pnpm format          → clean
pnpm test            → 120 pass + 9 skipped (129 total)
pnpm build           → 3 packages
cargo fmt --check    → clean
cargo clippy         → clean
cargo test           → 41 tests pass
```
