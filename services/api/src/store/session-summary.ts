/**
 * SessionSummary — derived per-session summary from the event log.
 *
 * The event log remains the source of truth (see ADR-0003). SessionSummaries
 * are computed on demand from the events of each session. No duplicate state
 * is stored.
 *
 * Derivation rules:
 *   - status: derived from the latest session_status_changed, or inferred
 *     from session_completed/session_failed, or 'running' as the default
 *     once a session_started has been seen.
 *   - provider + model: from the session_started payload.
 *   - startedAt: timestamp of the session_started event.
 *   - updatedAt: timestamp of the latest event.
 *   - completedAt: timestamp of session_completed or session_failed.
 *   - latestEventType / latestEventTimestamp: from the last event in the log.
 *   - eventCount: number of events for this session.
 *   - currentAction: from the latest current_action_changed payload.
 *   - command: from the latest command_started payload.
 *   - exitCode: from the latest command_completed payload.
 *   - failureReason: from the session_failed payload's error.message.
 */

import type { AgentEvent } from '@glm-command/protocol';

export type SessionStatus = 'pending' | 'running' | 'completed' | 'failed' | 'unknown';

export interface SessionSummary {
  sessionId: string;
  bridgeId: string;
  status: SessionStatus;
  provider: string | null;
  model: string | null;
  startedAt: string | null;
  updatedAt: string | null;
  completedAt: string | null;
  latestEventType: string | null;
  latestEventTimestamp: string | null;
  eventCount: number;
  currentAction: string | null;
  command: string | null;
  exitCode: number | null;
  failureReason: string | null;
}

/**
 * Derive a single session summary from its event list. Events MUST be sorted
 * ascending by sequence (the event store guarantees this).
 */
export function deriveSessionSummary(events: AgentEvent[]): SessionSummary | null {
  if (events.length === 0) return null;

  const first = events[0]!;
  const last = events[events.length - 1]!;

  let status: SessionStatus = 'pending';
  let provider: string | null = null;
  let model: string | null = null;
  let startedAt: string | null = null;
  let completedAt: string | null = null;
  let currentAction: string | null = null;
  let command: string | null = null;
  let exitCode: number | null = null;
  let failureReason: string | null = null;

  for (const event of events) {
    switch (event.eventType) {
      case 'session_started':
        provider = event.payload.provider;
        model = event.payload.model;
        startedAt = event.timestamp;
        status = 'running';
        break;
      case 'session_status_changed':
        // Map the free-form `to` field to one of our known statuses where
        // possible. Unknown values are kept as-is in the field but the
        // derived status stays as 'running' unless overridden by completion.
        if (event.payload.to === 'completed' || event.payload.to === 'failed') {
          // Don't override — let session_completed/session_failed do that.
        } else if (event.payload.to === 'running') {
          status = 'running';
        } else if (event.payload.to === 'paused') {
          status = 'running'; // treated as running for summary purposes
        }
        break;
      case 'current_action_changed':
        currentAction = event.payload.action;
        break;
      case 'command_started':
        command = event.payload.command;
        break;
      case 'command_completed':
        exitCode = event.payload.exitCode;
        break;
      case 'session_completed':
        status = 'completed';
        completedAt = event.timestamp;
        break;
      case 'session_failed':
        status = 'failed';
        completedAt = event.timestamp;
        failureReason = event.payload.error.message;
        break;
      // No-op for: plan_updated, command_completed (handled above),
      // file_changed, decision_required, agent_message, test_progress
      default:
        break;
    }
  }

  return {
    sessionId: first.sessionId,
    bridgeId: first.bridgeId,
    status,
    provider,
    model,
    startedAt,
    updatedAt: last.timestamp,
    completedAt,
    latestEventType: last.eventType,
    latestEventTimestamp: last.timestamp,
    eventCount: events.length,
    currentAction,
    command,
    exitCode,
    failureReason,
  };
}

/**
 * Derive summaries for all sessions known to the event store. Returns them
 * sorted by updatedAt descending (most recently updated first).
 */
export function deriveAllSessionSummaries(
  eventsBySession: Map<string, AgentEvent[]>,
): SessionSummary[] {
  const summaries: SessionSummary[] = [];
  for (const events of eventsBySession.values()) {
    const summary = deriveSessionSummary(events);
    if (summary) summaries.push(summary);
  }
  summaries.sort((a, b) => {
    const aTime = Date.parse(a.updatedAt ?? '');
    const bTime = Date.parse(b.updatedAt ?? '');
    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return 0;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;
    return bTime - aTime; // descending
  });
  return summaries;
}
