/**
 * Beta API token authentication.
 *
 * When BETA_API_TOKEN is set in the environment, protected endpoints
 * require `Authorization: Bearer <token>`. When unset, the API behaves
 * as before (open, for local dev).
 *
 * This is NOT a full auth system — it's a shared-secret beta gate.
 * Future phases will replace this with proper per-user auth.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

/** Whether the beta token is configured. Reads env var dynamically. */
export function isBetaTokenEnabled(): boolean {
  const token = process.env.BETA_API_TOKEN;
  return !!token && token.length > 0;
}

/** Get the current beta token from env. */
function getBetaToken(): string | undefined {
  return process.env.BETA_API_TOKEN;
}

/** Validate a Bearer token against the configured BETA_API_TOKEN. */
export function validateBetaToken(authHeader: string | undefined, expectedToken?: string): boolean {
  const configuredToken = expectedToken ?? getBetaToken();
  if (!configuredToken) return true; // token not configured → open mode
  if (!authHeader) return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  return match[1] === configuredToken;
}

export interface BetaTokenAuthOptions {
  /** Override the token (for testing). If unset, reads from BETA_API_TOKEN env var. */
  token?: string;
}

/**
 * Register the beta token auth hook on a Fastify instance.
 * Uses addHook directly (not a plugin) to avoid Fastify's encapsulation
 * scoping — hooks added inside a plugin only apply to routes registered
 * within that plugin's scope.
 *
 * If BETA_API_TOKEN is not set (and no override token is provided),
 * the hook is a no-op (open mode).
 */
export function registerBetaTokenAuth(app: FastifyInstance, opts: BetaTokenAuthOptions = {}): void {
  const resolveToken = (): string | undefined => opts.token ?? getBetaToken();

  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    const configuredToken = resolveToken();
    // No-op if token is not configured (open mode for local dev).
    if (!configuredToken) return;

    // Skip health checks (always open for monitoring).
    if (req.url.startsWith('/health')) return;

    const authHeader = req.headers.authorization;
    if (!validateBetaToken(authHeader, configuredToken)) {
      return reply.code(401).send({
        error: 'unauthorized',
        message: 'A valid Bearer token is required. Set Authorization: Bearer <token>.',
      });
    }
  });
}
