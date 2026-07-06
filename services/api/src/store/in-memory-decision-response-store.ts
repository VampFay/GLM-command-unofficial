/**
 * InMemoryDecisionResponseStore — default store for tests + quick dev.
 *
 * Enforces one-response-per-decision: the first call to `record()` for a
 * (sessionId, decisionId) pair succeeds; subsequent calls return
 * `{ created: false, existing }`.
 */

import { EventEmitter } from 'node:events';
import type { DecisionResponse, DecisionResponseStore } from './decision-response.js';

export class InMemoryDecisionResponseStore extends EventEmitter implements DecisionResponseStore {
  private readonly responsesByKey = new Map<string, DecisionResponse>();

  private key(sessionId: string, decisionId: string): string {
    return `${sessionId}::${decisionId}`;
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
    const k = this.key(input.sessionId, input.decisionId);
    const existing = this.responsesByKey.get(k);
    if (existing) {
      return { created: false, response: existing };
    }
    const response: DecisionResponse = {
      responseId: `resp_${crypto.randomUUID()}`,
      sessionId: input.sessionId,
      decisionId: input.decisionId,
      bridgeId: input.bridgeId,
      responseType: input.responseType,
      selectedOptionId: input.selectedOptionId,
      freeText: input.freeText,
      createdByDevice: input.createdByDevice,
      status: 'recorded',
      createdAt: new Date().toISOString(),
    };
    this.responsesByKey.set(k, response);
    this.emit('response', response);
    return { created: true, response };
  }

  async listByDecision(sessionId: string, decisionId: string): Promise<DecisionResponse[]> {
    const r = this.responsesByKey.get(this.key(sessionId, decisionId));
    return r ? [r] : [];
  }

  async listBySession(sessionId: string): Promise<DecisionResponse[]> {
    const out: DecisionResponse[] = [];
    for (const r of this.responsesByKey.values()) {
      if (r.sessionId === sessionId) out.push(r);
    }
    return out;
  }

  async clear(): Promise<void> {
    this.responsesByKey.clear();
  }
}
