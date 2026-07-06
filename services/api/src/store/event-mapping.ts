/**
 * Row ↔ AgentEvent mapping.
 *
 * The DB stores the event envelope fields as columns + the payload as JSONB.
 * To reconstruct the typed AgentEvent, we read the eventType from the column
 * and combine it with the payload.
 *
 * The payload is stored as JSONB and read back as `unknown`. We cast to the
 * correct shape based on eventType. This is safe because the API validated
 * the event before inserting (see routes/bridge.ts → parseAgentEvent).
 */

import type { AgentEvent, EventType } from '@glm-command/protocol';
import type { AgentEventRow } from '../db/schema/agent-events.js';

export function rowToEvent(row: AgentEventRow): AgentEvent {
  const eventType = row.eventType as EventType;
  const payload = row.payload as AgentEvent['payload'];
  return {
    eventId: row.eventId,
    sequence: row.sequence,
    sessionId: row.sessionId,
    bridgeId: row.bridgeId,
    timestamp: row.timestamp instanceof Date ? row.timestamp.toISOString() : String(row.timestamp),
    protocolVersion: row.protocolVersion,
    eventType,
    payload,
  } as AgentEvent;
}
