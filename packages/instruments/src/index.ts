/**
 * @glm-command/instruments
 *
 * Telemetry definitions. The product's primary success metric is:
 *
 *   > Human-wait idle time prevented.
 *
 * i.e. the time an autonomous agent would have spent waiting for its
 * developer, that GLM Command prevented by delivering the decision / status
 * / notification to the developer's phone in near-real-time.
 */

export type InstrumentName =
  | 'human_wait_idle_time_prevented_ms'
  | 'decision_response_latency_ms'
  | 'agent_session_count'
  | 'agent_session_duration_ms'
  | 'push_notification_dispatched'
  | 'push_notification_opened'
  | 'bridge_reconnect_count'
  | 'event_ingestion_lag_ms';

export interface InstrumentEvent {
  name: InstrumentName;
  value: number;
  unit: 'ms' | 'count' | 'ratio';
  observedAt: string;
  attributes: {
    userId?: string;
    sessionId?: string;
    bridgeId?: string;
    provider?: string;
    model?: string;
    source?: 'mobile' | 'bridge' | 'api';
    [key: string]: unknown;
  };
}

export interface InstrumentReporter {
  report(event: InstrumentEvent): void;
}

export const noopReporter: InstrumentReporter = {
  report() {
    // intentionally empty
  },
};

/**
 * Compute idle time prevented for a single decision in a session.
 *
 * Definition: the time between when the agent raised the decision (decision
 * `createdAt`) and when the user responded (`respondedAt`), minus a baseline
 * "would-have-waited" estimate (the latency the user would have incurred
 * without GLM Command — e.g. time until they next opened their laptop).
 *
 * For MVP, the baseline is a configurable constant (default 30 min). Phase 11
 * can refine this with a per-user model.
 */
export function computeIdleTimePrevented(args: {
  decisionCreatedAt: string;
  decisionRespondedAt: string;
  baselineLatencyMs?: number;
}): number {
  const created = Date.parse(args.decisionCreatedAt);
  const responded = Date.parse(args.decisionRespondedAt);
  if (Number.isNaN(created) || Number.isNaN(responded) || responded < created) {
    return 0;
  }
  const actualLatency = responded - created;
  const baseline = args.baselineLatencyMs ?? 30 * 60 * 1000; // 30 min default
  return Math.max(0, baseline - actualLatency);
}
