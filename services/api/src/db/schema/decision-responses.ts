/**
 * Drizzle schema for the decision_responses table.
 *
 * Decision responses are USER ACTIONS, not agent events. They are stored
 * separately from the event log. The event log remains the source of truth
 * for what the agent did; decision_responses track what the user decided.
 *
 * Safety: this table never stores raw shell commands. Only:
 *   - selectedOptionId (must match an option from the original decision)
 *   - freeText (bounded-length text instruction, ≤ 4000 chars)
 *
 * Constraints:
 *   - UNIQUE (session_id, decision_id): one response per decision per session.
 *   - response_id is globally unique (UUID).
 */

import { sql } from 'drizzle-orm';
import { bigserial, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const decisionResponses = pgTable(
  'decision_responses',
  {
    id: bigserial('id', { mode: 'bigint' }).primaryKey(),
    responseId: text('response_id').notNull(),
    sessionId: text('session_id').notNull(),
    decisionId: text('decision_id').notNull(),
    bridgeId: text('bridge_id').notNull(),
    responseType: text('response_type').notNull(),
    selectedOptionId: text('selected_option_id'),
    freeText: text('free_text'),
    createdByDevice: text('created_by_device'),
    status: text('status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .default(sql`now()`),
  },
  (table) => [
    uniqueIndex('decision_responses_response_id_unique').on(table.responseId),
    // One response per decision per session.
    uniqueIndex('decision_responses_session_decision_unique').on(table.sessionId, table.decisionId),
    index('decision_responses_session_id_idx').on(table.sessionId),
    index('decision_responses_decision_id_idx').on(table.decisionId),
    index('decision_responses_bridge_id_idx').on(table.bridgeId),
    index('decision_responses_created_at_idx').on(table.createdAt),
  ],
);

export type DecisionResponseRow = typeof decisionResponses.$inferSelect;
export type NewDecisionResponseRow = typeof decisionResponses.$inferInsert;
