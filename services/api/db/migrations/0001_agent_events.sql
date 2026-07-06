-- Phase 4: agent_events table.
--
-- The event log is the source of truth. Session summaries are derived
-- from events — no separate sessions table.
--
-- See docs/PHASE_4_DURABLE_BACKEND.md and ADR-0003 (Drizzle ORM).

CREATE TABLE IF NOT EXISTS "agent_events" (
  "id" bigserial PRIMARY KEY,
  "event_id" text NOT NULL,
  "bridge_id" text NOT NULL,
  "session_id" text NOT NULL,
  "sequence" bigint NOT NULL,
  "protocol_version" varchar(32) NOT NULL,
  "event_type" varchar(64) NOT NULL,
  "timestamp" timestamptz NOT NULL,
  "payload" jsonb NOT NULL,
  "provider" varchar(32),
  "model" varchar(128),
  "created_at" timestamptz NOT NULL DEFAULT now()
);

-- Idempotency: re-delivery of the same (bridge_id, event_id) is a no-op.
CREATE UNIQUE INDEX IF NOT EXISTS "agent_events_bridge_event_unique"
  ON "agent_events" ("bridge_id", "event_id");

-- Query pattern indexes.
CREATE INDEX IF NOT EXISTS "agent_events_session_id_idx"
  ON "agent_events" ("session_id");
CREATE INDEX IF NOT EXISTS "agent_events_bridge_id_idx"
  ON "agent_events" ("bridge_id");
CREATE INDEX IF NOT EXISTS "agent_events_event_type_idx"
  ON "agent_events" ("event_type");
CREATE INDEX IF NOT EXISTS "agent_events_timestamp_idx"
  ON "agent_events" ("timestamp");
CREATE INDEX IF NOT EXISTS "agent_events_created_at_idx"
  ON "agent_events" ("created_at");

-- Session-summary derivation: find the latest event per session quickly.
CREATE INDEX IF NOT EXISTS "agent_events_session_timestamp_idx"
  ON "agent_events" ("session_id", "timestamp");
