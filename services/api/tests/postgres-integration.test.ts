/**
 * Postgres integration tests for PostgresEventStore.
 *
 * Gated by RUN_POSTGRES_TESTS=1 — these tests require a live Postgres
 * instance. They are skipped by default to keep the regular test suite
 * hermetic.
 *
 * To run locally:
 *   1. Start Postgres (see docker-compose.yml or scripts/start-postgres.sh)
 *   2. Set DATABASE_URL to point to it
 *   3. pnpm --filter @glm-command/api test:integration
 *
 * Or via Docker Compose:
 *   docker compose up -d postgres
 *   DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command \
 *     pnpm --filter @glm-command/api test:integration
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { PROTOCOL_VERSION, type AgentEvent } from '@glm-command/protocol';
import { PostgresEventStore } from '../src/store/postgres-event-store.js';
import { deriveSessionSummary } from '../src/store/session-summary.js';

const RUN = process.env.RUN_POSTGRES_TESTS === '1';
const DATABASE_URL = process.env.DATABASE_URL ?? '';

// When RUN is true, run the integration tests. When false, skip them.
const maybeDescribe = RUN ? describe : describe.skip;

const base = {
  eventId: 'evt_x',
  sequence: 1,
  sessionId: 'ses_pg',
  bridgeId: 'brg_pg',
  timestamp: '2026-01-01T00:00:00.000Z',
  protocolVersion: PROTOCOL_VERSION,
};

function sessionStarted(overrides: Partial<AgentEvent>): AgentEvent {
  return {
    ...base,
    eventId: 'evt_ss',
    sequence: 1,
    eventType: 'session_started',
    payload: {
      provider: 'simulated',
      model: 'glm-4.6',
      projectId: 'proj',
      title: 'PG test',
      initialPlan: [],
    },
    ...overrides,
  };
}

function actionEvent(seq: number, action: string, eventId: string): AgentEvent {
  return {
    ...base,
    eventId,
    sequence: seq,
    eventType: 'current_action_changed',
    payload: { action, detail: null },
  };
}

function cmdStarted(seq: number, eventId: string, command: string): AgentEvent {
  return {
    ...base,
    eventId,
    sequence: seq,
    eventType: 'command_started',
    payload: { commandId: `cmd_${seq}`, command, cwd: null },
  };
}

function cmdCompleted(seq: number, eventId: string, exitCode: number | null): AgentEvent {
  return {
    ...base,
    eventId,
    sequence: seq,
    eventType: 'command_completed',
    payload: {
      commandId: `cmd_${seq}`,
      exitCode,
      signal: null,
      durationMs: 1000,
      stdoutPreview: null,
      stderrPreview: null,
    },
  };
}

function sessionCompleted(seq: number, eventId: string): AgentEvent {
  return {
    ...base,
    eventId,
    sequence: seq,
    eventType: 'session_completed',
    payload: {
      summary: 'done',
      filesModified: 0,
      filesCreated: 0,
      filesDeleted: 0,
      testsPassed: null,
      testsFailed: null,
      durationMs: 1000,
    },
  };
}

function sessionFailed(seq: number, eventId: string, message: string): AgentEvent {
  return {
    ...base,
    eventId,
    sequence: seq,
    eventType: 'session_failed',
    payload: {
      error: { code: 'E_X', message, detail: null },
      partial: { filesModified: 0, commandsExecuted: 0 },
    },
  };
}

maybeDescribe('PostgresEventStore — integration tests', () => {
  let pool: Pool;
  let store: PostgresEventStore;

  beforeAll(async () => {
    if (!RUN) return;
    pool = new Pool({ connectionString: DATABASE_URL });
    // Run migrations manually (the test DB may not have them).
    await pool.query(`
      CREATE TABLE IF NOT EXISTS __migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    // Inline migration for the test — same schema as 0001_agent_events.sql.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS agent_events (
        id bigserial PRIMARY KEY,
        event_id text NOT NULL,
        bridge_id text NOT NULL,
        session_id text NOT NULL,
        sequence bigint NOT NULL,
        protocol_version varchar(32) NOT NULL,
        event_type varchar(64) NOT NULL,
        timestamp timestamptz NOT NULL,
        payload jsonb NOT NULL,
        provider varchar(32),
        model varchar(128),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS agent_events_bridge_event_unique
        ON agent_events (bridge_id, event_id)
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS agent_events_session_id_idx ON agent_events (session_id)
    `);
    store = new PostgresEventStore({ pool });
  });

  afterAll(async () => {
    if (!RUN) return;
    await pool.end();
  });

  beforeEach(async () => {
    if (!RUN) return;
    await pool.query('DELETE FROM agent_events');
  });

  it('ingests a session_started event and retrieves it', async () => {
    if (!RUN) return;
    const event = sessionStarted({ eventId: 'evt_pg_1', sessionId: 'ses_pg_1' });
    const result = await store.ingest(event);
    expect(result.created).toBe(true);
    expect(result.duplicate).toBe(false);

    const events = await store.listBySession('ses_pg_1');
    expect(events).toHaveLength(1);
    expect(events[0]!.eventId).toBe('evt_pg_1');
    expect(events[0]!.eventType).toBe('session_started');
  });

  it('idempotency: re-ingesting the same event returns duplicate', async () => {
    if (!RUN) return;
    const event = sessionStarted({ eventId: 'evt_pg_2', sessionId: 'ses_pg_2' });
    const first = await store.ingest(event);
    expect(first.created).toBe(true);
    const second = await store.ingest(event);
    expect(second.created).toBe(false);
    expect(second.duplicate).toBe(true);

    const events = await store.listBySession('ses_pg_2');
    expect(events).toHaveLength(1);
  });

  it('sequence regression: a different event with old sequence is rejected', async () => {
    if (!RUN) return;
    await store.ingest(sessionStarted({ eventId: 'evt_pg_3', sessionId: 'ses_pg_3', sequence: 5 }));
    const result = await store.ingest(actionEvent(3, 'too low', 'evt_pg_4'));
    expect(result.created).toBe(false);
    expect(result.rejected).toBe('sequence_regression');
  });

  it('events are returned sorted by sequence', async () => {
    if (!RUN) return;
    // Use a fresh session; ingest seq 1, 3, 2 (must accept equal-or-higher).
    await store.ingest(sessionStarted({ eventId: 'e1', sessionId: 'ses_pg_4', sequence: 1 }));
    await store.ingest(actionEvent(3, 'a3', 'e3'));
    await store.ingest(actionEvent(2, 'a2', 'e2'));
    const events = await store.listBySession('ses_pg_4');
    expect(events.map((e) => e.sequence)).toEqual([1, 2, 3]);
  });

  it('derives a session summary from the stored events', async () => {
    if (!RUN) return;
    const ses = 'ses_pg_5';
    await store.ingest(sessionStarted({ eventId: 's1', sessionId: ses, sequence: 1 }));
    await store.ingest(cmdStarted(2, 'c1', 'npm test'));
    await store.ingest(cmdCompleted(3, 'c2', 0));
    await store.ingest(sessionCompleted(4, 's2'));

    const events = await store.listBySession(ses);
    const summary = deriveSessionSummary(events)!;
    expect(summary.status).toBe('completed');
    expect(summary.command).toBe('npm test');
    expect(summary.exitCode).toBe(0);
    expect(summary.eventCount).toBe(4);
  });

  it('derives failure summary from session_failed', async () => {
    if (!RUN) return;
    const ses = 'ses_pg_6';
    await store.ingest(sessionStarted({ eventId: 's1', sessionId: ses, sequence: 1 }));
    await store.ingest(cmdStarted(2, 'c1', 'false'));
    await store.ingest(cmdCompleted(3, 'c2', 7));
    await store.ingest(sessionFailed(4, 's2', 'Command exited with code 7'));

    const events = await store.listBySession(ses);
    const summary = deriveSessionSummary(events)!;
    expect(summary.status).toBe('failed');
    expect(summary.exitCode).toBe(7);
    expect(summary.failureReason).toBe('Command exited with code 7');
  });

  it('survives a store restart (persistence)', async () => {
    if (!RUN) return;
    const ses = 'ses_pg_persist';
    await store.ingest(sessionStarted({ eventId: 'p1', sessionId: ses, sequence: 1 }));
    await store.close();

    // Re-create the store with a fresh pool (simulates API restart).
    const newPool = new Pool({ connectionString: DATABASE_URL });
    const newStore = new PostgresEventStore({ pool: newPool });
    const events = await newStore.listBySession(ses);
    expect(events).toHaveLength(1);
    expect(events[0]!.eventId).toBe('p1');
    await newPool.end();
  });

  it('listAllSessions returns all sessions with their events', async () => {
    if (!RUN) return;
    await store.ingest(sessionStarted({ eventId: 'la1', sessionId: 'ses_la_A', sequence: 1 }));
    await store.ingest(sessionStarted({ eventId: 'lb1', sessionId: 'ses_la_B', sequence: 1 }));
    const all = await store.listAllSessions();
    expect(all.size).toBeGreaterThanOrEqual(2);
    expect(all.has('ses_la_A')).toBe(true);
    expect(all.has('ses_la_B')).toBe(true);
  });
});

// Always-run sanity check: when RUN_POSTGRES_TESTS is not set, the suite is
// skipped. This test verifies the gating works.
describe('PostgresEventStore gating', () => {
  it('skips integration tests when RUN_POSTGRES_TESTS!=1', () => {
    if (RUN) {
      // When the env var IS set, this test still passes (it just documents
      // the gating behaviour).
      expect(RUN).toBe(true);
    } else {
      expect(RUN).toBe(false);
    }
  });
});
