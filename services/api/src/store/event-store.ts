/**
 * EventStore — the durable event log interface.
 *
 * Phase 4: the interface is async to accommodate Postgres-backed storage.
 * The API routes depend on this interface, not on a specific implementation.
 *
 * Two implementations:
 *   - InMemoryEventStore: default, for tests and quick local dev. Loses
 *     state on restart.
 *   - PostgresEventStore: durable. Survives restarts. Selected via
 *     `EVENT_STORE=postgres` + a valid `DATABASE_URL`.
 *
 * Both implementations extend EventEmitter so the realtime layer can
 * subscribe to `event` notifications for in-process fan-out. Multi-instance
 * deployments would need Redis Pub/Sub (not implemented in Phase 4 —
 * see docs/PHASE_4_DURABLE_BACKEND.md).
 */

import { EventEmitter } from 'node:events';
import type { AgentEvent } from '@glm-command/protocol';

export interface IngestResult {
  /** The event was newly stored. */
  created: boolean;
  /** The event already existed (idempotent re-delivery). */
  duplicate: boolean;
  /** The reason a created event was rejected (e.g. sequence regression). */
  rejected?: 'sequence_regression' | 'protocol_version_mismatch';
  event: AgentEvent;
}

export interface EventStore extends EventEmitter {
  ingest(event: AgentEvent): Promise<IngestResult>;
  listBySession(sessionId: string): Promise<AgentEvent[]>;
  listBySessionPaginated(
    sessionId: string,
    opts: { afterSequence?: number; limit: number; offset: number },
  ): Promise<{ events: AgentEvent[]; totalCount: number }>;
  getByEventId(bridgeId: string, eventId: string): Promise<AgentEvent | undefined>;
  clear(): Promise<void>;
  size(): Promise<number>;
  listSessionIds(): Promise<string[]>;
  listAllSessions(): Promise<Map<string, AgentEvent[]>>;
  listSessionSummariesPaginated(opts: {
    limit: number;
    offset: number;
  }): Promise<{ summaries: import('./session-summary.js').SessionSummary[]; totalCount: number }>;
  /** Human-readable kind for logging. */
  readonly kind: 'memory' | 'postgres';
}

// ─── InMemoryEventStore ──────────────────────────────────────

export class InMemoryEventStore extends EventEmitter implements EventStore {
  readonly kind = 'memory' as const;

  private readonly eventsByBridgeAndEventId = new Map<string, AgentEvent>();
  private readonly eventsBySession = new Map<string, AgentEvent[]>();
  private readonly sessionHighWater = new Map<string, number>();

  private key(bridgeId: string, eventId: string): string {
    return `${bridgeId}::${eventId}`;
  }

  async ingest(event: AgentEvent): Promise<IngestResult> {
    const existing = this.eventsByBridgeAndEventId.get(this.key(event.bridgeId, event.eventId));
    if (existing) {
      return { created: false, duplicate: true, event: existing };
    }

    const highWater = this.sessionHighWater.get(event.sessionId) ?? 0;
    if (event.sequence < highWater) {
      return {
        created: false,
        duplicate: false,
        rejected: 'sequence_regression',
        event,
      };
    }

    this.eventsByBridgeAndEventId.set(this.key(event.bridgeId, event.eventId), event);
    const list = this.eventsBySession.get(event.sessionId) ?? [];
    list.push(event);
    this.eventsBySession.set(event.sessionId, list);
    this.sessionHighWater.set(event.sessionId, event.sequence);

    this.emit('event', event);

    return { created: true, duplicate: false, event };
  }

  async listBySession(sessionId: string): Promise<AgentEvent[]> {
    const list = this.eventsBySession.get(sessionId);
    if (!list) return [];
    return [...list].sort((a, b) => a.sequence - b.sequence);
  }

  async getByEventId(bridgeId: string, eventId: string): Promise<AgentEvent | undefined> {
    return this.eventsByBridgeAndEventId.get(this.key(bridgeId, eventId));
  }

  async clear(): Promise<void> {
    this.eventsByBridgeAndEventId.clear();
    this.eventsBySession.clear();
    this.sessionHighWater.clear();
  }

  async size(): Promise<number> {
    return this.eventsByBridgeAndEventId.size;
  }

  async listSessionIds(): Promise<string[]> {
    return [...this.eventsBySession.keys()];
  }

  async listAllSessions(): Promise<Map<string, AgentEvent[]>> {
    const out = new Map<string, AgentEvent[]>();
    for (const [sessionId, events] of this.eventsBySession) {
      out.set(
        sessionId,
        [...events].sort((a, b) => a.sequence - b.sequence),
      );
    }
    return out;
  }

  async listBySessionPaginated(
    sessionId: string,
    opts: { afterSequence?: number; limit: number; offset: number },
  ): Promise<{ events: AgentEvent[]; totalCount: number }> {
    const all = this.eventsBySession.get(sessionId) ?? [];
    const totalCount = all.length;
    let filtered = [...all].sort((a, b) => a.sequence - b.sequence);
    if (opts.afterSequence !== undefined) {
      filtered = filtered.filter((e) => e.sequence > opts.afterSequence!);
    }
    const start = opts.offset;
    const end = start + opts.limit;
    return { events: filtered.slice(start, end), totalCount };
  }

  async listSessionSummariesPaginated(opts: {
    limit: number;
    offset: number;
  }): Promise<{ summaries: import('./session-summary.js').SessionSummary[]; totalCount: number }> {
    const { deriveAllSessionSummaries } = await import('./session-summary.js');
    const all = deriveAllSessionSummaries(await this.listAllSessions());
    const totalCount = all.length;
    return {
      summaries: all.slice(opts.offset, opts.offset + opts.limit),
      totalCount,
    };
  }
}

// ─── Singleton (default: in-memory) ──────────────────────────
//
// The actual store instance is created in `store/index.ts` based on the
// EVENT_STORE env var. Routes import `eventStore` from there.

export type { AgentEvent };
