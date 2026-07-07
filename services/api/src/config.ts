/**
 * Centralised, validated configuration.
 * All env reads happen here. The rest of the app imports `config`.
 */

import { config as loadEnv } from 'dotenv';

loadEnv();

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required env var: ${name}`);
  }
  return v;
}

function optional(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  return v;
}

function integer(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) throw new Error(`Env var ${name} must be an integer, got: ${v}`);
  return n;
}

export const config = {
  nodeEnv: optional('API_NODE_ENV', 'development') as 'development' | 'production' | 'test',
  port: integer('API_PORT', 3000),
  host: optional('API_HOST', '0.0.0.0')!,
  logLevel: optional('API_LOG_LEVEL', 'info')!,

  /**
   * Event store implementation.
   *   - 'memory': default, in-memory, lost on restart. For tests + quick dev.
   *   - 'postgres': durable, requires DATABASE_URL. For real usage.
   *
   * In production, postgres is strongly recommended. If memory is selected
   * in production, the API logs a warning but still starts.
   */
  eventStore: optional('EVENT_STORE', 'memory') as 'memory' | 'postgres',

  /**
   * Postgres connection URL. Required when EVENT_STORE=postgres.
   * Must start with 'postgres://' or 'postgresql://'.
   */
  databaseUrl: (() => {
    const url = optional('DATABASE_URL');
    if (url && !url.startsWith('postgres')) {
      // Ignore non-postgres URLs (e.g. a container might set DATABASE_URL
      // to a SQLite path for a different service). Only surface this as
      // an error when EVENT_STORE=postgres.
      return undefined;
    }
    return url;
  })(),
  redisUrl: optional('REDIS_URL'),

  jwtSecret: required('JWT_SECRET', 'dev-only-change-me-min-32-chars-please'),
  jwtAccessTtl: optional('JWT_ACCESS_TTL', '15m')!,
  jwtRefreshTtl: optional('JWT_REFRESH_TTL', '7d')!,
  bridgeTokenTtl: optional('BRIDGE_TOKEN_TTL', '365d')!,

  zaiApiKey: optional('ZAI_API_KEY'),
  zaiApiBaseUrl:
    optional('ZAI_BASE_URL', optional('ZAI_API_BASE_URL', 'https://api.z.ai/api/paas/v4')) ??
    'https://api.z.ai/api/paas/v4',
  zaiDefaultModel: optional('ZAI_MODEL', optional('ZAI_DEFAULT_MODEL', 'glm-5.2')) ?? 'glm-5.2',
  zaiTimeoutMs: integer('ZAI_TIMEOUT_MS', 120_000),
  zaiStreamingEnabled: optional('ZAI_STREAMING_ENABLED', 'true') !== 'false',

  // BETA_API_TOKEN is read dynamically by security/beta-token-auth.ts
  // to support test-time env var changes without reloading the module.
} as const;

export type Config = typeof config;
