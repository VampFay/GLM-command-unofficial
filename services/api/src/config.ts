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
  port: integer('API_PORT', 8080),
  host: optional('API_HOST', '0.0.0.0')!,
  logLevel: optional('API_LOG_LEVEL', 'info')!,

  databaseUrl: required('DATABASE_URL', 'postgres://glm:glm@localhost:5432/glm_command'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),

  jwtSecret: required('JWT_SECRET', 'dev-only-change-me-min-32-chars-please'),
  jwtAccessTtl: optional('JWT_ACCESS_TTL', '15m')!,
  jwtRefreshTtl: optional('JWT_REFRESH_TTL', '7d')!,
  bridgeTokenTtl: optional('BRIDGE_TOKEN_TTL', '365d')!,

  zaiApiKey: optional('ZAI_API_KEY'),
  zaiApiBaseUrl: optional('ZAI_API_BASE_URL', 'https://api.z.ai/api/paas/v4')!,
  zaiDefaultModel: optional('ZAI_DEFAULT_MODEL', 'glm-4.6')!,
} as const;

export type Config = typeof config;
