/**
 * Tests for SessionSummary derivation.
 *
 * Verifies that the derivation layer correctly extracts status, currentAction,
 * command, exitCode, failureReason, and ordering from the event log.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { eventStore } from '../src/store/index.js';
import { deriveAllSessionSummaries, deriveSessionSummary } from '../src/store/session-summary.js';

const base = {
  eventId: 'evt_x',
  sequence: 1,
  sessionId: 'ses_test',
  bridgeId: 'brg_test',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

function sessionStarted(overrides: Partial<AgentEvent> = {}): AgentEvent {
  return {
    ...base,
    eventId: 'evt_ss',
    sequence: 1,
    eventType: 'session_started',
    payload: {
      provider: 'simulated',
      model: 'glm-4.6',
      projectId: 'proj_test',
      title: 'Test session',
      initialPlan: [],
    },
    ...overrides,
  };
}

function actionEvent(seq: number, action: string, overrides: Partial<AgentEvent> = {}): AgentEvent {
  return {
    ...base,
    eventId: `evt_action_${seq}`,
    sequence: seq,
    eventType: 'current_action_changed',
    payload: { action, detail: null },
    ...overrides,
  };
}

function cmdStarted(seq: number, command: string): AgentEvent {
  return {
    ...base,
    eventId: `evt_cmd_${seq}`,
    sequence: seq,
    eventType: 'command_started',
    payload: {
      commandId: `cmd_${seq}`,
      command,
      cwd: null,
    },
  };
}

function cmdCompleted(seq: number, exitCode: number | null): AgentEvent {
  return {
    ...base,
    eventId: `evt_cmdc_${seq}`,
    sequence: seq,
    eventType: 'command_completed',
    payload: {
      commandId: `cmd_${seq}`,
      exitCode,
      signal: null,
      durationMs: 1000,
      stdoutPreview: null,
      stderrPreview: null,
    },
  };
}

function sessionCompleted(seq: number): AgentEvent {
  return {
    ...base,
    eventId: `evt_sc_${seq}`,
    sequence: seq,
    eventType: 'session_completed',
    payload: {
      summary: 'done',
      filesModified: 0,
      filesCreated: 0,
      filesDeleted: 0,
      testsPassed: null,
      testsFailed: null,
      durationMs: 1000,
    },
  };
}

function sessionFailed(seq: number, message: string): AgentEvent {
  return {
    ...base,
    eventId: `evt_sf_${seq}`,
    sequence: seq,
    eventType: 'session_failed',
    payload: {
      error: { code: 'E_TEST', message, detail: null },
      partial: { filesModified: 0, commandsExecuted: 0 },
    },
  };
}

function statusChanged(seq: number, from: string, to: string): AgentEvent {
  return {
    ...base,
    eventId: `evt_st_${seq}`,
    sequence: seq,
    eventType: 'session_status_changed',
    payload: { from, to, reason: null },
  };
}

beforeEach(async () => {
  await eventStore.clear();
});

describe('deriveSessionSummary', () => {
  it('returns null for an empty event list', () => {
    expect(deriveSessionSummary([])).toBeNull();
  });

  it('derives a basic summary from session_started alone', () => {
    const s = deriveSessionSummary([sessionStarted()])!;
    expect(s.sessionId).toBe('ses_test');
    expect(s.bridgeId).toBe('brg_test');
    expect(s.status).toBe('running');
    expect(s.provider).toBe('simulated');
    expect(s.model).toBe('glm-4.6');
    expect(s.startedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(s.eventCount).toBe(1);
    expect(s.latestEventType).toBe('session_started');
    expect(s.currentAction).toBeNull();
    expect(s.command).toBeNull();
    expect(s.exitCode).toBeNull();
    expect(s.failureReason).toBeNull();
    expect(s.completedAt).toBeNull();
  });

  it('current_action_changed updates currentAction', () => {
    const s = deriveSessionSummary([sessionStarted(), actionEvent(2, 'Reading file')])!;
    expect(s.currentAction).toBe('Reading file');
    expect(s.latestEventType).toBe('current_action_changed');
  });

  it('command_started sets command', () => {
    const s = deriveSessionSummary([sessionStarted(), cmdStarted(2, 'npm test')])!;
    expect(s.command).toBe('npm test');
  });

  it('command_completed sets exitCode', () => {
    const s = deriveSessionSummary([
      sessionStarted(),
      cmdStarted(2, 'npm test'),
      cmdCompleted(3, 0),
    ])!;
    expect(s.exitCode).toBe(0);
  });

  it('session_completed marks status as completed and sets completedAt', () => {
    const s = deriveSessionSummary([
      { ...sessionStarted(), timestamp: '2026-01-01T00:00:00.000Z' },
      { ...sessionCompleted(2), timestamp: '2026-01-01T00:00:05.000Z' },
    ])!;
    expect(s.status).toBe('completed');
    expect(s.completedAt).toBe('2026-01-01T00:00:05.000Z');
  });

  it('session_failed marks status as failed and sets failureReason', () => {
    const s = deriveSessionSummary([
      { ...sessionStarted(), timestamp: '2026-01-01T00:00:00.000Z' },
      { ...sessionFailed(2, 'Kernel compatibility issue'), timestamp: '2026-01-01T00:00:05.000Z' },
    ])!;
    expect(s.status).toBe('failed');
    expect(s.failureReason).toBe('Kernel compatibility issue');
    expect(s.completedAt).toBe('2026-01-01T00:00:05.000Z');
  });

  it('session_status_changed to running keeps status as running', () => {
    const s = deriveSessionSummary([sessionStarted(), statusChanged(2, 'pending', 'running')])!;
    expect(s.status).toBe('running');
  });

  it('latest event type and timestamp are from the last event', () => {
    const s = deriveSessionSummary([
      { ...sessionStarted(), timestamp: '2026-01-01T00:00:00.000Z' },
      { ...actionEvent(2, 'x'), timestamp: '2026-01-01T00:00:10.000Z' },
      { ...cmdCompleted(3, 0), timestamp: '2026-01-01T00:00:20.000Z' },
    ])!;
    expect(s.latestEventType).toBe('command_completed');
    expect(s.latestEventTimestamp).toBe('2026-01-01T00:00:20.000Z');
    expect(s.updatedAt).toBe('2026-01-01T00:00:20.000Z');
  });

  it('eventCount is correct', () => {
    const s = deriveSessionSummary([
      sessionStarted(),
      actionEvent(2, 'a'),
      actionEvent(3, 'b'),
      cmdStarted(4, 'cmd'),
      cmdCompleted(5, 0),
      sessionCompleted(6),
    ])!;
    expect(s.eventCount).toBe(6);
  });

  it('does not crash on a session with only non-session_started events', () => {
    // A partial session — e.g. only an agent_message event (shouldn't happen
    // in practice, but the derivation must not crash).
    const partial: AgentEvent = {
      ...base,
      eventId: 'evt_partial',
      sequence: 1,
      eventType: 'agent_message',
      payload: { role: 'agent', content: 'hello', decisionId: null },
    };
    const s = deriveSessionSummary([partial])!;
    expect(s.sessionId).toBe('ses_test');
    expect(s.provider).toBeNull();
    expect(s.model).toBeNull();
    expect(s.startedAt).toBeNull();
    expect(s.status).toBe('pending');
  });
});

describe('deriveAllSessionSummaries', () => {
  it('returns summaries sorted by updatedAt descending', () => {
    const map = new Map<string, AgentEvent[]>();
    // Older session
    map.set('ses_old', [
      { ...sessionStarted(), sessionId: 'ses_old', timestamp: '2026-01-01T00:00:00.000Z' },
    ]);
    // Newer session
    map.set('ses_new', [
      { ...sessionStarted(), sessionId: 'ses_new', timestamp: '2026-01-02T00:00:00.000Z' },
    ]);
    const summaries = deriveAllSessionSummaries(map);
    expect(summaries).toHaveLength(2);
    expect(summaries[0]!.sessionId).toBe('ses_new');
    expect(summaries[1]!.sessionId).toBe('ses_old');
  });

  it('returns an empty array for an empty map', () => {
    expect(deriveAllSessionSummaries(new Map())).toEqual([]);
  });

  it('handles sessions with malformed timestamps by pushing them to the end', () => {
    const map = new Map<string, AgentEvent[]>();
    map.set('ses_bad', [{ ...sessionStarted(), sessionId: 'ses_bad', timestamp: 'not-a-date' }]);
    map.set('ses_good', [
      { ...sessionStarted(), sessionId: 'ses_good', timestamp: '2026-01-01T00:00:00.000Z' },
    ]);
    const summaries = deriveAllSessionSummaries(map);
    expect(summaries[0]!.sessionId).toBe('ses_good');
    expect(summaries[1]!.sessionId).toBe('ses_bad');
  });
});

describe('GET /v1/sessions — integration via eventStore', () => {
  it('derives summaries from the real event store after ingestion', async () => {
    await eventStore.ingest(
      sessionStarted({ sessionId: 'ses_A', eventId: 'evt_A' } as Partial<AgentEvent>),
    );
    await eventStore.ingest(
      sessionStarted({ sessionId: 'ses_B', eventId: 'evt_B' } as Partial<AgentEvent>),
    );
    const summaries = deriveAllSessionSummaries(await eventStore.listAllSessions());
    expect(summaries).toHaveLength(2);
    const ids = summaries.map((s) => s.sessionId).sort();
    expect(ids).toEqual(['ses_A', 'ses_B']);
  });
});
