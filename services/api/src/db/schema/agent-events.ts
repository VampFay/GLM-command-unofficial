/**
 * Drizzle schema for the agent_events table.
 *
 * The event log is the source of truth (see ADR-0003). Session summaries
 * are derived from events — no separate sessions table.
 *
 * Schema design:
 *   - `id` BIGSERIAL: internal row ID, monotonic, used for ordering by
 *     insertion. Not the same as `sequence` (which is per-session).
 *   - `event_id` TEXT: the protocol's eventId (UUIDv7 from the Bridge).
 *     Unique per `(bridge_id, event_id)` — idempotency key.
 *   - `bridge_id`, `session_id`: denormalised from the envelope for indexing.
 *   - `sequence` BIGINT: per-session sequence number.
 *   - `protocol_version`, `event_type`, `timestamp`: from the envelope.
 *   - `payload` JSONB: the full typed payload (eventType-discriminated).
 *   - `provider`, `model`: denormalised from session_started payload for
 *     fast session-summary derivation without scanning all events.
 *     Nullable (only set on session_started events).
 *   - `created_at`: server-side insertion timestamp, for debugging.
 *
 * Constraints:
 *   - UNIQUE (bridge_id, event_id): idempotency. Re-delivery of the same
 *     event is a no-op.
 *   - Indexes on session_id, bridge_id, event_type, timestamp, created_at
 *     for the query patterns used by the API.
 */

import { sql } from 'drizzle-orm';
import {
  bigserial,
  bigint,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const agentEvents = pgTable(
  'agent_events',
  {
    id: bigserial('id', { mode: 'bigint' }).primaryKey(),
    eventId: text('event_id').notNull(),
    bridgeId: text('bridge_id').notNull(),
    sessionId: text('session_id').notNull(),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    protocolVersion: varchar('protocol_version', { length: 32 }).notNull(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    timestamp: timestamp('timestamp', { withTimezone: true, mode: 'date' }).notNull(),
    payload: jsonb('payload').notNull(),
    // Denormalised from session_started payload for fast summary derivation.
    provider: varchar('provider', { length: 32 }),
    model: varchar('model', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (table) => [
    // Idempotency: re-delivery of the same (bridgeId, eventId) is a no-op.
    uniqueIndex('agent_events_bridge_event_unique').on(table.bridgeId, table.eventId),
    // Query patterns.
    index('agent_events_session_id_idx').on(table.sessionId),
    index('agent_events_bridge_id_idx').on(table.bridgeId),
    index('agent_events_event_type_idx').on(table.eventType),
    index('agent_events_timestamp_idx').on(table.timestamp),
    index('agent_events_created_at_idx').on(table.createdAt),
    // Session-summary derivation: find the latest event per session quickly.
    index('agent_events_session_timestamp_idx').on(table.sessionId, table.timestamp),
  ],
);

export type AgentEventRow = typeof agentEvents.$inferSelect;
export type NewAgentEventRow = typeof agentEvents.$inferInsert;
