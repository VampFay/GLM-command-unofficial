/**
 * PostgresEventStore — durable event log backed by PostgreSQL.
 *
 * Uses Drizzle ORM for queries. The agent_events table is the source of
 * truth; session summaries are derived from events.
 *
 * Ingestion semantics (matches InMemoryEventStore):
 *   1. Idempotency: INSERT ... ON CONFLICT (bridge_id, event_id) DO NOTHING.
 *      If 0 rows affected, the event already existed → return duplicate.
 *   2. Sequence regression: before insert, check the per-session high-water
 *      mark (MAX(sequence) WHERE session_id = ?). If event.sequence <
 *      highWater, reject as sequence_regression.
 *   3. On successful insert, emit 'event' for in-process realtime fan-out.
 *
 * The high-water check + insert is wrapped in a SERIALIZABLE transaction
 * to prevent races between concurrent ingestions for the same session.
 * (In practice, a single API process handles all events for a session,
 * but this is correct under concurrent load too.)
 */

import { EventEmitter } from 'node:events';
import { and, eq, max, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool, QueryResult } from 'pg';
import type { AgentEvent } from '@glm-command/protocol';
import { agentEvents, type AgentEventRow } from '../db/schema/agent-events.js';
import type { EventStore, IngestResult } from './event-store.js';
import { rowToEvent } from './event-mapping.js';

export interface PostgresEventStoreOptions {
  pool: Pool;
}

export class PostgresEventStore extends EventEmitter implements EventStore {
  readonly kind = 'postgres' as const;

  private readonly db: ReturnType<typeof drizzle>;
  private readonly pool: Pool;

  constructor(opts: PostgresEventStoreOptions) {
    super();
    this.pool = opts.pool;
    this.db = drizzle({ client: opts.pool, schema: { agentEvents } });
  }

  async ingest(event: AgentEvent): Promise<IngestResult> {
    // Use a SERIALIZABLE transaction so the high-water check + insert are
    // atomic with respect to other concurrent ingestions for the same
    // session. (READ COMMITTED would allow two events with the same low
    // sequence to both pass the check before either inserts.)
    return this.db.transaction(
      async (tx) => {
        await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`);

        // 1. Check for exact duplicate first (idempotency before regression).
        const existing = await tx
          .select()
          .from(agentEvents)
          .where(
            and(eq(agentEvents.bridgeId, event.bridgeId), eq(agentEvents.eventId, event.eventId)),
          )
          .limit(1);
        if (existing.length > 0) {
          return {
            created: false,
            duplicate: true,
            event: rowToEvent(existing[0]!),
          };
        }

        // 2. Check sequence regression.
        const highWaterRow = await tx
          .select({ maxSeq: max(agentEvents.sequence) })
          .from(agentEvents)
          .where(eq(agentEvents.sessionId, event.sessionId));
        const highWater = highWaterRow[0]?.maxSeq ?? 0;
        if (event.sequence < (highWater ?? 0)) {
          return {
            created: false,
            duplicate: false,
            rejected: 'sequence_regression' as const,
            event,
          };
        }

        // 3. Insert.
        const row = eventToRow(event);
        await tx.insert(agentEvents).values(row);

        // 4. Notify in-process subscribers.
        this.emit('event', event);

        return { created: true, duplicate: false, event };
      },
      // On serialization failure, the caller should retry. For MVP we
      // surface the error; the Bridge's retry logic will handle it.
      { isolationLevel: 'serializable' },
    );
  }

  async listBySession(sessionId: string): Promise<AgentEvent[]> {
    const rows = await this.db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId))
      .orderBy(agentEvents.sequence);
    return rows.map((r) => rowToEvent(r));
  }

  async getByEventId(bridgeId: string, eventId: string): Promise<AgentEvent | undefined> {
    const rows = await this.db
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.bridgeId, bridgeId), eq(agentEvents.eventId, eventId)))
      .limit(1);
    return rows.length > 0 ? rowToEvent(rows[0]!) : undefined;
  }

  async clear(): Promise<void> {
    await this.db.delete(agentEvents);
  }

  async size(): Promise<number> {
    const result: QueryResult<{ count?: number }> = await this.db.execute(
      sql`SELECT COUNT(*)::int AS count FROM ${agentEvents}`,
    );
    const row = result.rows[0];
    return row?.count ?? 0;
  }

  async listSessionIds(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ sessionId: agentEvents.sessionId })
      .from(agentEvents);
    return rows.map((r) => r.sessionId);
  }

  /**
   * Returns all sessions with their events, each sorted by sequence.
   * For large datasets this is expensive — Phase 11 will add a derived
   * session-summary materialised view. For MVP, the query is acceptable
   * because the event count per session is small (hundreds, not millions).
   */
  async listAllSessions(): Promise<Map<string, AgentEvent[]>> {
    const rows = await this.db
      .select()
      .from(agentEvents)
      .orderBy(agentEvents.sessionId, agentEvents.sequence);
    const out = new Map<string, AgentEvent[]>();
    for (const row of rows) {
      const list = out.get(row.sessionId) ?? [];
      list.push(rowToEvent(row));
      out.set(row.sessionId, list);
    }
    return out;
  }

  /** Close the underlying connection pool. Call on shutdown. */
  async close(): Promise<void> {
    await this.pool.end();
  }

  async listBySessionPaginated(
    sessionId: string,
    opts: { afterSequence?: number; limit: number; offset: number },
  ): Promise<{ events: AgentEvent[]; totalCount: number }> {
    // Count total events for this session (for pagination metadata).
    const countRows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId));
    const totalCount = countRows[0]?.count ?? 0;

    // Build query with optional afterSequence filter.
    let query = this.db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId))
      .orderBy(agentEvents.sequence)
      .limit(opts.limit)
      .offset(opts.offset) as unknown as { where: unknown };

    if (opts.afterSequence !== undefined) {
      query = this.db
        .select()
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.sessionId, sessionId),
            sql`${agentEvents.sequence} > ${opts.afterSequence}`,
          ),
        )
        .orderBy(agentEvents.sequence)
        .limit(opts.limit)
        .offset(opts.offset) as unknown as { where: unknown };
    }

    const rows = await (query as unknown as Promise<(typeof agentEvents.$inferSelect)[]>).then(
      (r) => r,
    );
    return { events: rows.map(rowToEvent), totalCount };
  }

  async listSessionSummariesPaginated(opts: {
    limit: number;
    offset: number;
  }): Promise<{ summaries: import('./session-summary.js').SessionSummary[]; totalCount: number }> {
    const { deriveAllSessionSummaries } = await import('./session-summary.js');
    // For Postgres, listAllSessions loads everything. Phase 11 pagination
    // applies on top of the derived summaries to limit response size.
    // Future: replace with a DISTINCT ON query for the latest event per session.
    const all = deriveAllSessionSummaries(await this.listAllSessions());
    return {
      summaries: all.slice(opts.offset, opts.offset + opts.limit),
      totalCount: all.length,
    };
  }
}

// ─── Row ↔ Event mapping ─────────────────────────────────────

function eventToRow(event: AgentEvent): AgentEventRow {
  // Extract provider/model from session_started payload for fast summary
  // derivation without scanning JSONB.
  let provider: string | null = null;
  let model: string | null = null;
  if (event.eventType === 'session_started') {
    provider = event.payload.provider;
    model = event.payload.model;
  }

  return {
    id: undefined as unknown as bigint, // let DB assign
    eventId: event.eventId,
    bridgeId: event.bridgeId,
    sessionId: event.sessionId,
    sequence: event.sequence,
    protocolVersion: event.protocolVersion,
    eventType: event.eventType,
    timestamp: new Date(event.timestamp),
    payload: event.payload as unknown as Record<string, unknown>,
    provider,
    model,
    createdAt: undefined as unknown as Date, // DB default
  };
}
