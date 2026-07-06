import { describe, it, expect } from 'vitest';
import { computeIdleTimePrevented, noopReporter, type InstrumentEvent } from '../src/index.js';

describe('computeIdleTimePrevented', () => {
  const base = '2026-01-01T00:00:00.000Z';

  it('returns 0 for invalid timestamps', () => {
    expect(
      computeIdleTimePrevented({
        decisionCreatedAt: 'not-a-date',
        decisionRespondedAt: base,
      }),
    ).toBe(0);
  });

  it('returns 0 when responded precedes created', () => {
    expect(
      computeIdleTimePrevented({
        decisionCreatedAt: '2026-01-01T01:00:00.000Z',
        decisionRespondedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toBe(0);
  });

  it('subtracts actual latency from the 30-minute baseline by default', () => {
    const result = computeIdleTimePrevented({
      decisionCreatedAt: '2026-01-01T00:00:00.000Z',
      decisionRespondedAt: '2026-01-01T00:05:00.000Z',
    });
    expect(result).toBe(25 * 60 * 1000);
  });

  it('respects a custom baseline', () => {
    const result = computeIdleTimePrevented({
      decisionCreatedAt: '2026-01-01T00:00:00.000Z',
      decisionRespondedAt: '2026-01-01T00:05:00.000Z',
      baselineLatencyMs: 10 * 60 * 1000,
    });
    expect(result).toBe(5 * 60 * 1000);
  });

  it('clamps at zero (no negative prevented time)', () => {
    const result = computeIdleTimePrevented({
      decisionCreatedAt: '2026-01-01T00:00:00.000Z',
      decisionRespondedAt: '2026-01-01T02:00:00.000Z',
    });
    expect(result).toBe(0);
  });
});

describe('noopReporter', () => {
  it('accepts any instrument event without throwing', () => {
    const event: InstrumentEvent = {
      name: 'human_wait_idle_time_prevented_ms',
      value: 1500000,
      unit: 'ms',
      observedAt: '2026-01-01T00:00:00.000Z',
      attributes: { sessionId: 'ses_1', userId: 'usr_1' },
    };
    expect(() => noopReporter.report(event)).not.toThrow();
  });
});
