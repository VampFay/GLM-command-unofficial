/**
 * PostgresDecisionResponseStore — durable decision response storage.
 *
 * Schema: see db/migrations/0002_decision_responses.sql.
 * Enforces one-response-per-decision via UNIQUE (session_id, decision_id).
 */

import { EventEmitter } from 'node:events';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { decisionResponses } from '../db/schema/decision-responses.js';
import type { DecisionResponse, DecisionResponseStore } from './decision-response.js';

export interface PostgresDecisionResponseStoreOptions {
  pool: Pool;
}

export class PostgresDecisionResponseStore extends EventEmitter implements DecisionResponseStore {
  private readonly db: ReturnType<typeof drizzle>;
  private readonly pool: Pool;

  constructor(opts: PostgresDecisionResponseStoreOptions) {
    super();
    this.pool = opts.pool;
    this.db = drizzle({ client: opts.pool, schema: { decisionResponses } });
  }

  async record(input: {
    sessionId: string;
    decisionId: string;
    bridgeId: string;
    responseType: DecisionResponse['responseType'];
    selectedOptionId: string | null;
    freeText: string | null;
    createdByDevice: string | null;
  }): Promise<{ created: boolean; response: DecisionResponse }> {
    // Check for existing first (so we can return the existing response,
    // not just a conflict error).
    const existing = await this.db
      .select()
      .from(decisionResponses)
      .where(
        and(
          eq(decisionResponses.sessionId, input.sessionId),
          eq(decisionResponses.decisionId, input.decisionId),
        ),
      )
      .limit(1);
    if (existing.length > 0) {
      return { created: false, response: rowToResponse(existing[0]!) };
    }

    const responseId = `resp_${crypto.randomUUID()}`;
    const createdAt = new Date();
    await this.db.insert(decisionResponses).values({
      responseId,
      sessionId: input.sessionId,
      decisionId: input.decisionId,
      bridgeId: input.bridgeId,
      responseType: input.responseType,
      selectedOptionId: input.selectedOptionId,
      freeText: input.freeText,
      createdByDevice: input.createdByDevice,
      status: 'recorded',
      createdAt,
    });

    const response: DecisionResponse = {
      responseId,
      sessionId: input.sessionId,
      decisionId: input.decisionId,
      bridgeId: input.bridgeId,
      responseType: input.responseType,
      selectedOptionId: input.selectedOptionId,
      freeText: input.freeText,
      createdByDevice: input.createdByDevice,
      status: 'recorded',
      createdAt: createdAt.toISOString(),
    };
    this.emit('response', response);
    return { created: true, response };
  }

  async listByDecision(sessionId: string, decisionId: string): Promise<DecisionResponse[]> {
    const rows = await this.db
      .select()
      .from(decisionResponses)
      .where(
        and(
          eq(decisionResponses.sessionId, sessionId),
          eq(decisionResponses.decisionId, decisionId),
        ),
      );
    return rows.map(rowToResponse);
  }

  async listBySession(sessionId: string): Promise<DecisionResponse[]> {
    const rows = await this.db
      .select()
      .from(decisionResponses)
      .where(eq(decisionResponses.sessionId, sessionId));
    return rows.map(rowToResponse);
  }

  async clear(): Promise<void> {
    await this.db.delete(decisionResponses);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

function rowToResponse(row: typeof decisionResponses.$inferSelect): DecisionResponse {
  return {
    responseId: row.responseId,
    sessionId: row.sessionId,
    decisionId: row.decisionId,
    bridgeId: row.bridgeId,
    responseType: row.responseType as DecisionResponse['responseType'],
    selectedOptionId: row.selectedOptionId,
    freeText: row.freeText,
    createdByDevice: row.createdByDevice,
    status: row.status as 'recorded',
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  };
}
