import { describe, it, expect } from 'vitest';
import { EVENT_TYPES, isEventType, PROTOCOL_VERSION, type AgentEvent } from '../src/index.js';

describe('protocol constants', () => {
  it('exposes a semver protocol version', () => {
    expect(PROTOCOL_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('lists exactly the 12 event types from the spec', () => {
    expect(EVENT_TYPES).toHaveLength(12);
    expect([...EVENT_TYPES]).toEqual([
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
    ]);
  });
});

describe('isEventType type guard', () => {
  const base = {
    eventId: 'evt_0001',
    sequence: 1,
    sessionId: 'ses_1',
    bridgeId: 'brg_1',
    timestamp: '2026-01-01T00:00:00.000Z',
    protocolVersion: PROTOCOL_VERSION,
  } as const;

  const sessionStarted: AgentEvent = {
    ...base,
    eventType: 'session_started',
    payload: {
      provider: 'simulated',
      model: 'glm-4.6',
      projectId: 'proj_1',
      title: 'Test session',
      initialPlan: ['Step 1', 'Step 2'],
    },
  };

  it('narrows when eventType matches', () => {
    expect(isEventType(sessionStarted, 'session_started')).toBe(true);
    if (isEventType(sessionStarted, 'session_started')) {
      expect(sessionStarted.payload.model).toBe('glm-4.6');
    }
  });

  it('returns false when eventType does not match', () => {
    expect(isEventType(sessionStarted, 'session_failed')).toBe(false);
  });
});

describe('event envelope invariants', () => {
  it('every event type carries the base fields', () => {
    const sample: AgentEvent = {
      eventId: 'evt_0001',
      sequence: 1,
      sessionId: 'ses_1',
      bridgeId: 'brg_1',
      timestamp: '2026-01-01T00:00:00.000Z',
      protocolVersion: PROTOCOL_VERSION,
      eventType: 'session_failed',
      payload: {
        error: { code: 'E_TEST', message: 'fail', detail: null },
        partial: { filesModified: 0, commandsExecuted: 0 },
      },
    };
    expect(sample.eventType).toBe('session_failed');
    expect(sample.sequence).toBe(1);
  });
});
