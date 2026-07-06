/**
 * DecisionResponse — a user's typed response to a `decision_required` event.
 *
 * Safety boundary: DecisionResponses are user actions, NOT agent events. They
 * are stored in a separate table/collection. They NEVER carry raw shell
 * commands — only `selectedOptionId` (must match an option from the original
 * decision) or `freeText` (bounded-length text instruction).
 *
 * The Bridge can poll decision responses to learn what the user chose, but
 * the response itself is never executed as a command. The Bridge maps
 * responses to typed protocol operations on its side (Phase 8+).
 */

import type { EventEmitter } from 'node:events';
import type { AgentEvent } from '@glm-command/protocol';

export type DecisionResponseType = 'option_selected' | 'rejected' | 'free_text';

export interface DecisionResponse {
  responseId: string;
  sessionId: string;
  decisionId: string;
  bridgeId: string;
  responseType: DecisionResponseType;
  selectedOptionId: string | null;
  freeText: string | null;
  createdByDevice: string | null;
  status: 'recorded';
  createdAt: string;
}

export interface CreateDecisionResponseInput {
  responseType: DecisionResponseType;
  selectedOptionId?: string | null;
  freeText?: string | null;
  createdByDevice?: string | null;
}

/**
 * DecisionResponseStore — storage interface for user decision responses.
 *
 * Extends EventEmitter so the realtime layer can subscribe to `response`
 * events for in-process fan-out. (Multi-instance API deployment would need
 * Redis Pub/Sub — not implemented in Phase 7.)
 */
export interface DecisionResponseStore extends EventEmitter {
  /**
   * Record a decision response. Enforces one-response-per-decision:
   * if a response already exists for (sessionId, decisionId), returns
   * `{ created: false, response: existing }`.
   */
  record(input: {
    sessionId: string;
    decisionId: string;
    bridgeId: string;
    responseType: DecisionResponseType;
    selectedOptionId: string | null;
    freeText: string | null;
    createdByDevice: string | null;
  }): Promise<{ created: boolean; response: DecisionResponse }>;

  /** List all responses for a given (sessionId, decisionId). */
  listByDecision(sessionId: string, decisionId: string): Promise<DecisionResponse[]>;

  /** List all responses for a session (used by the Bridge poll endpoint). */
  listBySession(sessionId: string): Promise<DecisionResponse[]>;

  clear(): Promise<void>;
}

// ─── Validation ──────────────────────────────────────────────

export const MAX_FREE_TEXT_CHARS = 4000;

export type ValidationResult = { ok: true } | { ok: false; code: string; message: string };

/**
 * Validate a CreateDecisionResponseInput against the protocol rules:
 *   - responseType must be one of the 3 allowed values
 *   - option_selected requires selectedOptionId
 *   - free_text requires freeText (non-empty)
 *   - rejected: freeText optional
 *   - freeText must be ≤ MAX_FREE_TEXT_CHARS when present
 */
export function validateDecisionResponseInput(
  input: unknown,
): { ok: true; value: CreateDecisionResponseInput } | { ok: false; code: string; message: string } {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, code: 'invalid_body', message: 'request body must be an object' };
  }
  const obj = input as Record<string, unknown>;
  const responseType = obj['responseType'];
  if (
    responseType !== 'option_selected' &&
    responseType !== 'rejected' &&
    responseType !== 'free_text'
  ) {
    return {
      ok: false,
      code: 'invalid_response_type',
      message: `responseType must be one of: option_selected, rejected, free_text`,
    };
  }

  const selectedOptionId =
    typeof obj['selectedOptionId'] === 'string' ? (obj['selectedOptionId'] as string) : null;
  const freeText = typeof obj['freeText'] === 'string' ? (obj['freeText'] as string) : null;
  const createdByDevice =
    typeof obj['createdByDevice'] === 'string' ? (obj['createdByDevice'] as string) : null;

  if (responseType === 'option_selected') {
    if (!selectedOptionId || selectedOptionId.trim() === '') {
      return {
        ok: false,
        code: 'missing_selected_option_id',
        message: 'selectedOptionId is required when responseType is option_selected',
      };
    }
  } else if (responseType === 'free_text') {
    if (!freeText || freeText.trim() === '') {
      return {
        ok: false,
        code: 'missing_free_text',
        message: 'freeText is required when responseType is free_text',
      };
    }
  }
  // rejected: freeText optional

  if (freeText && freeText.length > MAX_FREE_TEXT_CHARS) {
    return {
      ok: false,
      code: 'free_text_too_long',
      message: `freeText must be ≤ ${MAX_FREE_TEXT_CHARS} characters (got ${freeText.length})`,
    };
  }

  return {
    ok: true,
    value: { responseType, selectedOptionId, freeText, createdByDevice },
  };
}

/**
 * Validate that a decisionId exists in the session's event log — i.e. there
 * is a `decision_required` event whose payload.decisionId matches.
 *
 * Returns the bridgeId from the matching event (for ownership checks) or null.
 */
export function findDecisionInEvents(
  events: AgentEvent[],
  decisionId: string,
): { bridgeId: string; optionIds: Set<string> } | null {
  for (const event of events) {
    if (event.eventType === 'decision_required' && event.payload.decisionId === decisionId) {
      return {
        bridgeId: event.bridgeId,
        optionIds: new Set(event.payload.options.map((o) => o.id)),
      };
    }
  }
  return null;
}

/**
 * Additional validation: if responseType is option_selected, the
 * selectedOptionId must be one of the options defined in the original
 * decision_required event.
 */
export function validateSelectedOptionId(
  optionIds: Set<string>,
  selectedOptionId: string,
): ValidationResult {
  if (!optionIds.has(selectedOptionId)) {
    return {
      ok: false,
      code: 'invalid_option_id',
      message: `selectedOptionId '${selectedOptionId}' is not one of the options defined in the decision`,
    };
  }
  return { ok: true };
}
