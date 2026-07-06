import { describe, it, expect } from 'vitest';
import { parseAgentEvent, PROTOCOL_VERSION } from '../src/index.js';

const validBase = {
  eventId: 'evt_0001',
  sequence: 1,
  sessionId: 'ses_1',
  bridgeId: 'brg_1',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

const validSessionStarted = {
  ...validBase,
  eventType: 'session_started',
  payload: {
    provider: 'simulated',
    model: 'glm-4.6',
    projectId: 'proj_1',
    title: 'Test session',
    initialPlan: ['Step 1', 'Step 2'],
  },
};

describe('parseAgentEvent — valid events', () => {
  it('accepts a well-formed SessionStarted event', () => {
    const result = parseAgentEvent(validSessionStarted);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.event.eventType).toBe('session_started');
      expect(result.event.sequence).toBe(1);
    }
  });

  it('accepts a CurrentActionChanged event', () => {
    const result = parseAgentEvent({
      ...validBase,
      eventType: 'current_action_changed',
      payload: { action: 'Running tests', detail: null },
    });
    expect(result.ok).toBe(true);
  });
});

describe('parseAgentEvent — invalid events', () => {
  it('rejects missing eventId', () => {
    const { eventId: _omit, ...rest } = validSessionStarted;
    void _omit;
    const result = parseAgentEvent(rest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('eventId');
    }
  });

  it('rejects non-positive sequence', () => {
    const result = parseAgentEvent({
      ...validSessionStarted,
      sequence: 0,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('sequence');
    }
  });

  it('rejects invalid timestamp', () => {
    const result = parseAgentEvent({
      ...validSessionStarted,
      timestamp: 'not-a-date',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('timestamp');
    }
  });

  it('rejects wrong protocolVersion', () => {
    const result = parseAgentEvent({
      ...validSessionStarted,
      protocolVersion: '99.0.0',
    });
    expect(result.ok).toBe(false);
  });

  it('rejects unknown eventType', () => {
    const result = parseAgentEvent({
      ...validBase,
      eventType: 'totally_made_up',
      payload: {},
    });
    expect(result.ok).toBe(false);
  });

  it('rejects payload missing required fields', () => {
    const result = parseAgentEvent({
      ...validBase,
      eventType: 'session_started',
      payload: {
        provider: 'simulated',
        // model missing
        projectId: 'proj_1',
        title: 'Test',
        initialPlan: [],
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('model');
    }
  });

  it('rejects invalid provider enum', () => {
    const result = parseAgentEvent({
      ...validBase,
      eventType: 'session_started',
      payload: {
        provider: 'anthropic',
        model: 'glm-4.6',
        projectId: 'proj_1',
        title: 'Test',
        initialPlan: [],
      },
    });
    expect(result.ok).toBe(false);
  });

  it('rejects payload type mismatch (SessionStarted payload on a current_action_changed event)', () => {
    const result = parseAgentEvent({
      ...validBase,
      eventType: 'current_action_changed',
      payload: {
        provider: 'simulated',
        model: 'glm-4.6',
        projectId: 'proj_1',
        title: 'Test',
        initialPlan: [],
      },
    });
    expect(result.ok).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(parseAgentEvent(null).ok).toBe(false);
    expect(parseAgentEvent('hello').ok).toBe(false);
    expect(parseAgentEvent(42).ok).toBe(false);
    expect(parseAgentEvent(undefined).ok).toBe(false);
  });
});
