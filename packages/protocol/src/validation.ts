/**
 * Zod validation schemas for AgentEvent.
 *
 * These mirror the TypeScript types in events.ts. The API uses them to
 * validate incoming Bridge events. The Bridge (Rust) must produce JSON that
 * passes these schemas — cross-language tests verify this.
 */

import { z } from 'zod';
import { EVENT_TYPES, type AgentEvent, type EventType } from './events.js';
import { PROTOCOL_VERSION } from './version.js';

// ─── Primitives ──────────────────────────────────────────────

const iso8601 = z
  .string()
  .min(1)
  .refine((v) => !Number.isNaN(Date.parse(v)), {
    message: 'must be a valid ISO 8601 timestamp',
  });

const uuid = z.string().min(1);

const provider = z.enum(['zai', 'simulated']);

// ─── Payload schemas ─────────────────────────────────────────

export const SessionStartedPayloadSchema = z.object({
  provider,
  model: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  initialPlan: z.array(z.string()),
});

export const SessionStatusChangedPayloadSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  reason: z.string().nullable(),
});

export const CurrentActionChangedPayloadSchema = z.object({
  action: z.string().min(1),
  detail: z.string().nullable(),
});

export const PlanUpdatedPayloadSchema = z.object({
  steps: z.array(
    z.object({
      label: z.string().min(1),
      status: z.enum(['pending', 'active', 'completed', 'skipped', 'failed']),
    }),
  ),
});

export const CommandStartedPayloadSchema = z.object({
  commandId: z.string().min(1),
  command: z.string().min(1),
  cwd: z.string().nullable(),
});

export const CommandCompletedPayloadSchema = z.object({
  commandId: z.string().min(1),
  exitCode: z.number().int().nullable(),
  signal: z.string().nullable(),
  durationMs: z.number().int().nonnegative(),
  stdoutPreview: z.string().nullable(),
  stderrPreview: z.string().nullable(),
});

export const FileChangedPayloadSchema = z.object({
  filePath: z.string().min(1),
  changeKind: z.enum(['read', 'modified', 'created', 'deleted']),
  linesAdded: z.number().int().nullable(),
  linesRemoved: z.number().int().nullable(),
  diffId: z.string().nullable(),
});

export const DecisionRequiredPayloadSchema = z.object({
  decisionId: z.string().min(1),
  kind: z.enum([
    'binary_approval',
    'multiple_choice',
    'free_text',
    'file_review',
    'diff_review',
    'command_approval',
    'architecture_decision',
  ]),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  title: z.string().min(1),
  summary: z.string().min(1),
  options: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      description: z.string().nullable(),
      recommended: z.boolean(),
    }),
  ),
  attachments: z.array(
    z.object({
      kind: z.enum(['file', 'diff']),
      id: z.string().min(1),
    }),
  ),
  deadline: z.string().nullable(),
});

export const AgentMessagePayloadSchema = z.object({
  role: z.enum(['agent', 'user']),
  content: z.string().min(1),
  decisionId: z.string().nullable(),
});

export const SessionCompletedPayloadSchema = z.object({
  summary: z.string().min(1),
  filesModified: z.number().int().nonnegative(),
  filesCreated: z.number().int().nonnegative(),
  filesDeleted: z.number().int().nonnegative(),
  testsPassed: z.number().int().nullable(),
  testsFailed: z.number().int().nullable(),
  durationMs: z.number().int().nonnegative(),
});

export const SessionFailedPayloadSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    detail: z.string().nullable(),
  }),
  partial: z.object({
    filesModified: z.number().int().nonnegative(),
    commandsExecuted: z.number().int().nonnegative(),
  }),
});

export const TestProgressPayloadSchema = z.object({
  runner: z.string().min(1),
  passed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  current: z.string().nullable(),
});

// ─── Base + union ────────────────────────────────────────────

const eventBase = z.object({
  eventId: uuid,
  sequence: z.number().int().positive(),
  sessionId: z.string().min(1),
  bridgeId: z.string().min(1),
  timestamp: iso8601,
  protocolVersion: z.literal(PROTOCOL_VERSION),
});

const payloadByEventType: Record<EventType, z.ZodTypeAny> = {
  session_started: SessionStartedPayloadSchema,
  session_status_changed: SessionStatusChangedPayloadSchema,
  current_action_changed: CurrentActionChangedPayloadSchema,
  plan_updated: PlanUpdatedPayloadSchema,
  command_started: CommandStartedPayloadSchema,
  command_completed: CommandCompletedPayloadSchema,
  file_changed: FileChangedPayloadSchema,
  decision_required: DecisionRequiredPayloadSchema,
  agent_message: AgentMessagePayloadSchema,
  session_completed: SessionCompletedPayloadSchema,
  session_failed: SessionFailedPayloadSchema,
  test_progress: TestProgressPayloadSchema,
};

/**
 * Validation schema for AgentEvent. Uses a union of per-eventType object
 * schemas. Each schema includes the camelCase envelope + a literal eventType
 * discriminator + the typed payload.
 */
const eventSchemas = EVENT_TYPES.map((et) =>
  eventBase.extend({
    eventType: z.literal(et),
    payload: payloadByEventType[et],
  }),
);

export const AgentEventSchema = z.union(
  eventSchemas as unknown as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]],
);

export type AgentEventParseResult = { ok: true; event: AgentEvent } | { ok: false; error: string };

/**
 * Parse an unknown value as an AgentEvent. Returns a tagged result instead of
 * throwing so callers can produce clean 400 responses.
 *
 * z.union's default error message is "Invalid input" — useless for users.
 * We post-process: if any sub-schema failed with a more specific path, we
 * surface the first such issue.
 */
export function parseAgentEvent(input: unknown): AgentEventParseResult {
  // Fast path: full union parse.
  const parsed = AgentEventSchema.safeParse(input);
  if (parsed.success) {
    return { ok: true, event: parsed.data as AgentEvent };
  }

  // Slow path: try to surface a more useful error.
  if (typeof input !== 'object' || input === null) {
    return { ok: false, error: '(root): expected an object' };
  }
  const obj = input as Record<string, unknown>;

  // Base-field issues (these apply regardless of eventType).
  for (const field of [
    'eventId',
    'sequence',
    'sessionId',
    'bridgeId',
    'timestamp',
    'protocolVersion',
  ]) {
    if (!(field in obj)) {
      return { ok: false, error: `${field}: missing required field` };
    }
  }
  if (typeof obj.protocolVersion === 'string' && obj.protocolVersion !== PROTOCOL_VERSION) {
    return {
      ok: false,
      error: `protocolVersion: expected ${PROTOCOL_VERSION}, got ${obj.protocolVersion}`,
    };
  }

  // eventType-specific payload check.
  const eventType = obj.eventType;
  const payloadSchema =
    typeof eventType === 'string' ? payloadByEventType[eventType as EventType] : undefined;
  if (!payloadSchema) {
    return {
      ok: false,
      error: `eventType: unknown value ${JSON.stringify(eventType)}`,
    };
  }
  const payloadResult = payloadSchema.safeParse(obj.payload);
  if (!payloadResult.success) {
    const firstIssue = payloadResult.error.issues[0];
    const path =
      firstIssue && firstIssue.path.length > 0 ? `payload.${firstIssue.path.join('.')}` : 'payload';
    return {
      ok: false,
      error: firstIssue ? `${path}: ${firstIssue.message}` : 'payload: invalid',
    };
  }

  // Fallback: union failed for some other reason.
  const firstIssue = parsed.error.issues[0];
  const path = firstIssue && firstIssue.path.length > 0 ? firstIssue.path.join('.') : '(root)';
  return { ok: false, error: `${path}: ${firstIssue?.message ?? 'validation failed'}` };
}
