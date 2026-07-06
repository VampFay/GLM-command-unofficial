/**
 * Store factory — selects the EventStore implementation based on
 * the EVENT_STORE env var.
 *
 *   EVENT_STORE=memory     → InMemoryEventStore (default, for tests/dev)
 *   EVENT_STORE=postgres   → PostgresEventStore (durable, requires DATABASE_URL)
 *
 * In production mode (NODE_ENV=production), EVENT_STORE=postgres is the
 * only sensible choice. If memory is selected in production, the API
 * logs a warning — events will be lost on restart.
 *
 * If EVENT_STORE=postgres but DATABASE_URL is missing or invalid, the
 * API fails fast at startup. We do NOT silently fall back to memory —
 * that would hide a serious misconfiguration.
 */

import { Pool } from 'pg';
import { config } from '../config.js';
import type { EventStore } from './event-store.js';
import { InMemoryEventStore } from './event-store.js';
import { PostgresEventStore } from './postgres-event-store.js';

export type { EventStore, IngestResult } from './event-store.js';

let _store: EventStore | null = null;
let _pgPool: Pool | null = null;

export function getEventStore(): EventStore {
  if (_store) return _store;

  const kind = config.eventStore;

  if (kind === 'postgres') {
    if (!config.databaseUrl) {
      throw new Error(
        'EVENT_STORE=postgres but DATABASE_URL is not set. ' +
          'Either set DATABASE_URL or use EVENT_STORE=memory.',
      );
    }
    _pgPool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    _store = new PostgresEventStore({ pool: _pgPool });
    if (config.nodeEnv === 'production') {
      console.log('[store] using PostgresEventStore (durable)');
    }
  } else {
    _store = new InMemoryEventStore();
    if (config.nodeEnv === 'production') {
      console.warn(
        '[store] WARNING: using InMemoryEventStore in production — ' +
          'events will be lost on restart. Set EVENT_STORE=postgres.',
      );
    }
  }

  return _store;
}

/** Singleton store used by the route handlers. */
export const eventStore: EventStore = getEventStore();

/** Close the store + any underlying connections. Call on shutdown. */
export async function closeEventStore(): Promise<void> {
  if (_store && _store.kind === 'postgres') {
    await (_store as PostgresEventStore).close();
  }
  if (_pgPool) {
    await _pgPool.end();
  }
  _store = null;
  _pgPool = null;
}
