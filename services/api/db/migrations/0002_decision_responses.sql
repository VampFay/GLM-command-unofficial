-- Phase 7: decision_responses table.
--
-- Decision responses are USER ACTIONS, not agent events. They are stored
-- separately from the event log. The event log remains the source of truth
-- for what the agent did; decision_responses track what the user decided.
--
-- Safety: this table never stores raw shell commands. Only:
--   - selected_option_id (must match an option from the original decision)
--   - free_text (bounded-length text instruction, ≤ 4000 chars)
--
-- See docs/PHASE_7_DECISION_CENTRE.md.

CREATE TABLE IF NOT EXISTS "decision_responses" (
  "id" bigserial PRIMARY KEY,
  "response_id" text NOT NULL,
  "session_id" text NOT NULL,
  "decision_id" text NOT NULL,
  "bridge_id" text NOT NULL,
  "response_type" text NOT NULL,
  "selected_option_id" text,
  "free_text" text,
  "created_by_device" text,
  "status" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

-- response_id is globally unique.
CREATE UNIQUE INDEX IF NOT EXISTS "decision_responses_response_id_unique"
  ON "decision_responses" ("response_id");

-- One response per decision per session.
CREATE UNIQUE INDEX IF NOT EXISTS "decision_responses_session_decision_unique"
  ON "decision_responses" ("session_id", "decision_id");

-- Query pattern indexes.
CREATE INDEX IF NOT EXISTS "decision_responses_session_id_idx"
  ON "decision_responses" ("session_id");
CREATE INDEX IF NOT EXISTS "decision_responses_decision_id_idx"
  ON "decision_responses" ("decision_id");
CREATE INDEX IF NOT EXISTS "decision_responses_bridge_id_idx"
  ON "decision_responses" ("bridge_id");
CREATE INDEX IF NOT EXISTS "decision_responses_created_at_idx"
  ON "decision_responses" ("created_at");
