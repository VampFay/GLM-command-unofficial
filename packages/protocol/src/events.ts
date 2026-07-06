/**
 * Agent Protocol — event schemas.
 *
 * The Bridge emits these events. The API ingests them. The Mobile renders
 * them. Every event carries a monotonic sequence per session and a protocol
 * version.
 *
 * Design rules (see product brief → "INITIAL IMPLEMENTATION ORDER", Phase 2):
 *   - Every event has: eventId, sequence, sessionId, bridgeId, timestamp,
 *     protocolVersion, eventType, payload.
 *   - Sequence is 1-indexed, monotonic per session, gapless.
 *   - Events are idempotent on ingestion: (bridgeId, eventId) is unique.
 *   - Non-commutative fields reject retroactive updates below the high-water
 *     mark.
 */

import type { ProtocolVersion } from './index.js';

// ─── Event envelope ────────────────────────────────────────────

export type EventType =
  | 'session_started'
  | 'session_status_changed'
  | 'current_action_changed'
  | 'plan_updated'
  | 'command_started'
  | 'command_completed'
  | 'file_changed'
  | 'decision_required'
  | 'agent_message'
  | 'session_completed'
  | 'session_failed'
  | 'test_progress';

export interface AgentEventBase {
  /** UUIDv7 (time-ordered). Unique across the Bridge. */
  eventId: string;
  /** Monotonic per session, 1-indexed, gapless. */
  sequence: number;
  /** Session the event belongs to. */
  sessionId: string;
  /** Bridge that emitted the event. */
  bridgeId: string;
  /** ISO 8601, UTC, millisecond precision. */
  timestamp: string;
  /** Schema version of this event payload. */
  protocolVersion: ProtocolVersion;
}

export type AgentEvent =
  | (AgentEventBase & { eventType: 'session_started'; payload: SessionStartedPayload })
  | (AgentEventBase & { eventType: 'session_status_changed'; payload: SessionStatusChangedPayload })
  | (AgentEventBase & { eventType: 'current_action_changed'; payload: CurrentActionChangedPayload })
  | (AgentEventBase & { eventType: 'plan_updated'; payload: PlanUpdatedPayload })
  | (AgentEventBase & { eventType: 'command_started'; payload: CommandStartedPayload })
  | (AgentEventBase & { eventType: 'command_completed'; payload: CommandCompletedPayload })
  | (AgentEventBase & { eventType: 'file_changed'; payload: FileChangedPayload })
  | (AgentEventBase & { eventType: 'decision_required'; payload: DecisionRequiredPayload })
  | (AgentEventBase & { eventType: 'agent_message'; payload: AgentMessagePayload })
  | (AgentEventBase & { eventType: 'session_completed'; payload: SessionCompletedPayload })
  | (AgentEventBase & { eventType: 'session_failed'; payload: SessionFailedPayload })
  | (AgentEventBase & { eventType: 'test_progress'; payload: TestProgressPayload });

// ─── Payloads ──────────────────────────────────────────────────

export interface SessionStartedPayload {
  provider: 'zai' | 'simulated';
  model: string;
  projectId: string;
  title: string;
  initialPlan: string[];
}

export interface SessionStatusChangedPayload {
  from: string;
  to: string;
  reason: string | null;
}

export interface CurrentActionChangedPayload {
  action: string;
  detail: string | null;
}

export interface PlanUpdatedPayload {
  steps: Array<{
    label: string;
    status: 'pending' | 'active' | 'completed' | 'skipped' | 'failed';
  }>;
}

export interface CommandStartedPayload {
  commandId: string;
  command: string;
  cwd: string | null;
}

export interface CommandCompletedPayload {
  commandId: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  stdoutPreview: string | null;
  stderrPreview: string | null;
}

export interface FileChangedPayload {
  filePath: string;
  changeKind: 'read' | 'modified' | 'created' | 'deleted';
  linesAdded: number | null;
  linesRemoved: number | null;
  diffId: string | null;
}

export interface DecisionRequiredPayload {
  decisionId: string;
  kind:
    | 'binary_approval'
    | 'multiple_choice'
    | 'free_text'
    | 'file_review'
    | 'diff_review'
    | 'command_approval'
    | 'architecture_decision';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  summary: string;
  options: Array<{
    id: string;
    label: string;
    description: string | null;
    recommended: boolean;
  }>;
  attachments: Array<{ kind: 'file' | 'diff'; id: string }>;
  deadline: string | null;
}

export interface AgentMessagePayload {
  role: 'agent' | 'user';
  content: string;
  decisionId: string | null;
}

export interface SessionCompletedPayload {
  summary: string;
  filesModified: number;
  filesCreated: number;
  filesDeleted: number;
  testsPassed: number | null;
  testsFailed: number | null;
  durationMs: number;
}

export interface SessionFailedPayload {
  error: {
    code: string;
    message: string;
    detail: string | null;
  };
  partial: {
    filesModified: number;
    commandsExecuted: number;
  };
}

export interface TestProgressPayload {
  runner: string;
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  current: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────

/** Type guard: narrow an AgentEvent by eventType. */
export function isEventType<E extends EventType>(
  event: AgentEvent,
  type: E,
): event is Extract<AgentEvent, { eventType: E }> {
  return event.eventType === type;
}

/** All valid event types, as a readonly array (useful for zod enums). */
export const EVENT_TYPES: readonly EventType[] = [
  'session_started',
  'session_status_changed',
  'current_action_changed',
  'plan_updated',
  'command_started',
  'command_completed',
  'file_changed',
  'decision_required',
  'agent_message',
  'session_completed',
  'session_failed',
  'test_progress',
] as const;
