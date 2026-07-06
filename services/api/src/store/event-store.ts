/**
 * In-memory event store.
 *
 * Phase 0.5: keeps events in a Map keyed by `(bridgeId, eventId)`. The
 * interface is shaped so PostgreSQL can replace it without touching the
 * route layer.
 *
 * Concurrency model: a single Node.js event loop services all requests, so
 * synchronous Map operations are safe. The store is also an EventEmitter so
 * the realtime layer can subscribe to `event` notifications without polling.
 *
 * Phase 4 will swap this for a Postgres-backed implementation with the same
 * interface (see ADR-0003).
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

export interface EventStore {
  ingest(event: AgentEvent): IngestResult;
  listBySession(sessionId: string): AgentEvent[];
  getByEventId(bridgeId: string, eventId: string): AgentEvent | undefined;
  clear(): void;
  size(): number;
  listSessionIds(): string[];
  listAllSessions(): Map<string, AgentEvent[]>;
}

export class InMemoryEventStore extends EventEmitter implements EventStore {
  private readonly eventsByBridgeAndEventId = new Map<string, AgentEvent>();
  private readonly eventsBySession = new Map<string, AgentEvent[]>();
  /** Per-session high-water mark for sequence. Used to reject regression. */
  private readonly sessionHighWater = new Map<string, number>();

  private key(bridgeId: string, eventId: string): string {
    return `${bridgeId}::${eventId}`;
  }

  ingest(event: AgentEvent): IngestResult {
    const existing = this.eventsByBridgeAndEventId.get(this.key(event.bridgeId, event.eventId));
    if (existing) {
      return { created: false, duplicate: true, event: existing };
    }

    // Sequence regression check: reject events whose sequence is below the
    // session's high-water mark. (Equal-or-higher is accepted; future phases
    // may tighten this to strictly-greater.)
    const highWater = this.sessionHighWater.get(event.sessionId) ?? 0;
    if (event.sequence < highWater) {
      return {
        created: false,
        duplicate: false,
        rejected: 'sequence_regression',
        event,
      };
    }

    // Store.
    this.eventsByBridgeAndEventId.set(this.key(event.bridgeId, event.eventId), event);
    const list = this.eventsBySession.get(event.sessionId) ?? [];
    list.push(event);
    this.eventsBySession.set(event.sessionId, list);
    this.sessionHighWater.set(event.sessionId, event.sequence);

    // Notify subscribers (realtime layer).
    this.emit('event', event);

    return { created: true, duplicate: false, event };
  }

  listBySession(sessionId: string): AgentEvent[] {
    const list = this.eventsBySession.get(sessionId);
    if (!list) return [];
    // Return a sorted copy — never expose the internal array.
    return [...list].sort((a, b) => a.sequence - b.sequence);
  }

  getByEventId(bridgeId: string, eventId: string): AgentEvent | undefined {
    return this.eventsByBridgeAndEventId.get(this.key(bridgeId, eventId));
  }

  clear(): void {
    this.eventsByBridgeAndEventId.clear();
    this.eventsBySession.clear();
    this.sessionHighWater.clear();
  }

  size(): number {
    return this.eventsByBridgeAndEventId.size;
  }

  /**
   * Returns all session IDs that have at least one event. Used by the
   * SessionSummary derivation layer.
   */
  listSessionIds(): string[] {
    return [...this.eventsBySession.keys()];
  }

  /**
   * Returns the events for a session, ordered by sequence ascending.
   * (Same as listBySession — kept as an alias for clarity at call sites
   * that want to express "give me everything for the summary".)
   */
  listAllSessions(): Map<string, AgentEvent[]> {
    const out = new Map<string, AgentEvent[]>();
    for (const [sessionId, events] of this.eventsBySession) {
      out.set(
        sessionId,
        [...events].sort((a, b) => a.sequence - b.sequence),
      );
    }
    return out;
  }
}

/** Singleton store used by the route handlers. */
export const eventStore = new InMemoryEventStore();
