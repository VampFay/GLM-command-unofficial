/**
 * Tests for BETA_API_TOKEN authentication and secret redaction.
 */

import { describe, it, expect, afterAll } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerBetaTokenAuth } from '../src/security/beta-token-auth.js';
import {
  redactBearerToken,
  redactUrlCredentials,
  sanitizeError,
  redactSecrets,
} from '../src/security/redact.js';

// ─── Redaction tests ─────────────────────────────────────────

describe('redactBearerToken', () => {
  it('redacts a Bearer token', () => {
    const input = 'Authorization: Bearer ghp_1234567890abcdef1234567890abcdef1234';
    const result = redactBearerToken(input);
    expect(result).toBe('Authorization: Bearer ***');
  });

  it('redacts multiple Bearer tokens', () => {
    const input = 'token1: Bearer abc123 and token2: Bearer xyz789';
    const result = redactBearerToken(input);
    expect(result).toBe('token1: Bearer *** and token2: Bearer ***');
  });

  it('handles case-insensitive Bearer', () => {
    const input = 'bearer my-secret-token-here-123456';
    const result = redactBearerToken(input);
    expect(result).toBe('Bearer ***');
  });

  it('leaves non-Bearer strings unchanged', () => {
    expect(redactBearerToken('hello world')).toBe('hello world');
  });
});

describe('redactUrlCredentials', () => {
  it('redacts password from postgres URL', () => {
    const input = 'postgres://user:secretpass@localhost:5432/db';
    const result = redactUrlCredentials(input);
    expect(result).toBe('postgres://user:***@localhost:5432/db');
  });

  it('redacts password from postgresql URL', () => {
    const input = 'postgresql://admin:supersecret@db.example.com:5432/prod';
    const result = redactUrlCredentials(input);
    expect(result).toBe('postgresql://admin:***@db.example.com:5432/prod');
  });

  it('leaves URLs without passwords unchanged', () => {
    expect(redactUrlCredentials('postgres://localhost:5432/db')).toBe(
      'postgres://localhost:5432/db',
    );
  });
});

describe('sanitizeError', () => {
  it('redacts both Bearer tokens and URL credentials', () => {
    const input =
      'Error calling postgres://user:secretpass@host/db with Authorization: Bearer my-token-123';
    const result = sanitizeError(input);
    expect(result).toContain('Bearer ***');
    expect(result).toContain('user:***@');
    expect(result).not.toContain('secretpass');
    expect(result).not.toContain('my-token-123');
  });
});

describe('redactSecrets', () => {
  it('redacts known secret values', () => {
    const input = 'The key is my-secret-api-key-12345 and it works';
    const result = redactSecrets(input, ['my-secret-api-key-12345']);
    expect(result).toBe('The key is *** and it works');
  });

  it('handles empty secrets array', () => {
    expect(redactSecrets('hello', [])).toBe('hello');
  });
});

// ─── Beta token auth tests ───────────────────────────────────

async function buildApp(opts: { token?: string }): Promise<FastifyInstance> {
  const app = Fastify();
  registerBetaTokenAuth(app, { token: opts.token });
  app.get('/test', async () => ({ ok: true }));
  app.get('/health', async () => ({ ok: true }));
  return app;
}

describe('BETA_API_TOKEN — no token configured (open mode)', () => {
  it('allows requests without Authorization header', async () => {
    const app = await buildApp({});
    const res = await app.inject({ method: 'GET', url: '/test' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });
});

describe('BETA_API_TOKEN — token configured', () => {
  const testToken = 'test-beta-token-12345';

  it('rejects requests without Authorization header (401)', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({ method: 'GET', url: '/test' });
    expect(res.statusCode).toBe(401);
    const body = res.json() as { error: string; message: string };
    expect(body.error).toBe('unauthorized');
    expect(body.message).not.toContain(testToken);
    await app.close();
  });

  it('rejects requests with wrong token (401)', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({
      method: 'GET',
      url: '/test',
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('accepts requests with correct token', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({
      method: 'GET',
      url: '/test',
      headers: { Authorization: `Bearer ${testToken}` },
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('allows health checks without token', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('does not leak the token in the 401 response body', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({ method: 'GET', url: '/test' });
    const bodyText = res.body;
    expect(bodyText).not.toContain(testToken);
    await app.close();
  });

  it('rejects malformed Authorization header', async () => {
    const app = await buildApp({ token: testToken });
    const res = await app.inject({
      method: 'GET',
      url: '/test',
      headers: { Authorization: 'Basic abc123' },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

afterAll(() => {
  delete process.env.BETA_API_TOKEN;
});
