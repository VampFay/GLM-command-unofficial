/**
 * Fixture-driven tests for the AgentEvent protocol.
 *
 * Loads every JSON fixture from `fixtures/events/`, validates it with
 * `parseAgentEvent`, and asserts invariants:
 *   - filename matches eventType
 *   - all eventIds are unique
 *   - all fixtures parse successfully
 *   - mutations are rejected
 *   - protocolVersion is enforced
 *   - timestamps must be valid ISO 8601
 *   - eventType must be one of the 12 canonical types
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  parseAgentEvent,
  PROTOCOL_VERSION,
  EVENT_TYPES,
  type AgentEvent,
  type EventType,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '..', 'fixtures', 'events');

function loadFixtures(): Array<{ filename: string; event: AgentEvent; raw: unknown }> {
  const files = readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'));
  return files.map((filename) => {
    const text = readFileSync(join(FIXTURES_DIR, filename), 'utf8');
    const raw = JSON.parse(text);
    const parsed = parseAgentEvent(raw);
    if (!parsed.ok) {
      throw new Error(`fixture ${filename} failed to parse: ${parsed.error}`);
    }
    return { filename, event: parsed.event, raw };
  });
}

const fixtures = loadFixtures();

describe('fixtures — directory invariants', () => {
  it('has exactly 12 fixtures', () => {
    expect(fixtures).toHaveLength(12);
  });

  it('every fixture filename matches its eventType', () => {
    for (const { filename, event } of fixtures) {
      expect(filename).toBe(`${event.eventType}.json`);
    }
  });

  it('covers every canonical EventType exactly once', () => {
    const seen = new Set(fixtures.map((f) => f.event.eventType));
    for (const et of EVENT_TYPES) {
      expect(seen.has(et), `expected fixture for ${et}`).toBe(true);
    }
    expect(seen.size).toBe(EVENT_TYPES.length);
  });

  it('all eventIds are unique', () => {
    const ids = fixtures.map((f) => f.event.eventId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all fixtures use the current PROTOCOL_VERSION', () => {
    for (const f of fixtures) {
      expect(f.event.protocolVersion).toBe(PROTOCOL_VERSION);
    }
  });
});

describe('fixtures — every fixture parses successfully', () => {
  for (const { filename, event } of fixtures) {
    it(`${filename} → eventType=${event.eventType}, sequence=${event.sequence}`, () => {
      expect(event.eventId).toMatch(/^evt_fix_\d{4}$/);
      expect(event.sequence).toBeGreaterThan(0);
      expect(event.sessionId).toBeTruthy();
      expect(event.bridgeId).toBeTruthy();
      expect(Date.parse(event.timestamp)).not.toBe(Number.NaN);
    });
  }
});

describe('fixtures — per-type payload invariants', () => {
  const byType = new Map<EventType, AgentEvent>(fixtures.map((f) => [f.event.eventType, f.event]));

  it('session_started payload', () => {
    const e = byType.get('session_started')!;
    if (e.eventType !== 'session_started') throw new Error('wrong type');
    expect(['zai', 'simulated']).toContain(e.payload.provider);
    expect(e.payload.model).toBeTruthy();
    expect(e.payload.projectId).toBeTruthy();
    expect(Array.isArray(e.payload.initialPlan)).toBe(true);
  });

  it('session_status_changed payload', () => {
    const e = byType.get('session_status_changed')!;
    if (e.eventType !== 'session_status_changed') throw new Error('wrong type');
    expect(e.payload.from).toBeTruthy();
    expect(e.payload.to).toBeTruthy();
  });

  it('current_action_changed payload', () => {
    const e = byType.get('current_action_changed')!;
    if (e.eventType !== 'current_action_changed') throw new Error('wrong type');
    expect(e.payload.action).toBeTruthy();
  });

  it('plan_updated payload — at least one step, exactly one active in the fixture', () => {
    const e = byType.get('plan_updated')!;
    if (e.eventType !== 'plan_updated') throw new Error('wrong type');
    expect(e.payload.steps.length).toBeGreaterThan(0);
    const actives = e.payload.steps.filter((s) => s.status === 'active');
    expect(actives.length).toBe(1);
  });

  it('command_started payload', () => {
    const e = byType.get('command_started')!;
    if (e.eventType !== 'command_started') throw new Error('wrong type');
    expect(e.payload.commandId).toBeTruthy();
    expect(e.payload.command).toBeTruthy();
  });

  it('command_completed payload', () => {
    const e = byType.get('command_completed')!;
    if (e.eventType !== 'command_completed') throw new Error('wrong type');
    expect(e.payload.commandId).toBeTruthy();
    expect(typeof e.payload.durationMs).toBe('number');
  });

  it('file_changed payload', () => {
    const e = byType.get('file_changed')!;
    if (e.eventType !== 'file_changed') throw new Error('wrong type');
    expect(e.payload.filePath).toBeTruthy();
    expect(['read', 'modified', 'created', 'deleted']).toContain(e.payload.changeKind);
  });

  it('decision_required payload', () => {
    const e = byType.get('decision_required')!;
    if (e.eventType !== 'decision_required') throw new Error('wrong type');
    expect(e.payload.decisionId).toBeTruthy();
    expect(e.payload.options.length).toBeGreaterThan(0);
    const recommended = e.payload.options.filter((o) => o.recommended);
    expect(recommended.length).toBe(1);
  });

  it('agent_message payload', () => {
    const e = byType.get('agent_message')!;
    if (e.eventType !== 'agent_message') throw new Error('wrong type');
    expect(['agent', 'user']).toContain(e.payload.role);
    expect(e.payload.content).toBeTruthy();
  });

  it('session_completed payload', () => {
    const e = byType.get('session_completed')!;
    if (e.eventType !== 'session_completed') throw new Error('wrong type');
    expect(e.payload.summary).toBeTruthy();
    expect(e.payload.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('session_failed payload', () => {
    const e = byType.get('session_failed')!;
    if (e.eventType !== 'session_failed') throw new Error('wrong type');
    expect(e.payload.error.code).toBeTruthy();
    expect(e.payload.error.message).toBeTruthy();
  });

  it('test_progress payload', () => {
    const e = byType.get('test_progress')!;
    if (e.eventType !== 'test_progress') throw new Error('wrong type');
    expect(e.payload.runner).toBeTruthy();
    expect(e.payload.total).toBeGreaterThanOrEqual(e.payload.passed + e.payload.failed);
  });
});

describe('fixtures — rejection paths', () => {
  const sample = fixtures[0]!.raw as Record<string, unknown>;

  it('rejects wrong protocolVersion', () => {
    const result = parseAgentEvent({ ...sample, protocolVersion: '99.0.0' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('protocolVersion');
    }
  });

  it('rejects missing payload', () => {
    const { payload: _omit, ...rest } = sample;
    void _omit;
    const result = parseAgentEvent(rest);
    expect(result.ok).toBe(false);
  });

  it('rejects unknown eventType', () => {
    const result = parseAgentEvent({ ...sample, eventType: 'totally_made_up' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('eventType');
    }
  });

  it('rejects malformed timestamp', () => {
    const result = parseAgentEvent({ ...sample, timestamp: 'not-a-date' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('timestamp');
    }
  });

  it('rejects missing eventId', () => {
    const { eventId: _omit, ...rest } = sample;
    void _omit;
    const result = parseAgentEvent(rest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('eventId');
    }
  });

  it('rejects a payload whose shape does not match eventType', () => {
    // session_started fixture payload swapped into a current_action_changed envelope
    const sessionStartedRaw = fixtures.find((f) => f.event.eventType === 'session_started')!
      .raw as Record<string, unknown>;
    const result = parseAgentEvent({
      ...sessionStartedRaw,
      eventType: 'current_action_changed',
    });
    expect(result.ok).toBe(false);
  });
});
