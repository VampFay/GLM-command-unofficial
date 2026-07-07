# Beta Backend Deployment Guide

> Deploy the GLM Command API for beta testing.

## Recommended Beta Backend

| Component      | Requirement                                    |
| -------------- | ---------------------------------------------- |
| Node.js API    | v22+, running Fastify                          |
| PostgreSQL     | v16+                                           |
| HTTPS          | Required (reverse proxy with TLS)              |
| ZAI_API_KEY    | Your Z.ai API key (server-side only)           |
| BETA_API_TOKEN | Strong random token (optional but recommended) |

## Environment Variables

```bash
# Store backend
EVENT_STORE=postgres
DATABASE_URL=postgres://glm_command:your-strong-password@localhost:5432/glm_command

# Z.ai
ZAI_API_KEY=your-zai-api-key
ZAI_BASE_URL=https://api.z.ai/api/paas/v4
ZAI_MODEL=glm-5.2
ZAI_TIMEOUT_MS=120000
ZAI_STREAMING_ENABLED=true

# Beta access
BETA_API_TOKEN=$(openssl rand -hex 32)

# API
API_PORT=3000
API_NODE_ENV=production
JWT_SECRET=$(openssl rand -hex 32)
```

## Deployment Options

### Option A: VPS (DigitalOcean, Hetzner, AWS EC2)

1. Provision a VPS (2 GB RAM minimum).
2. Install Node.js 22+, PostgreSQL 16+, pnpm.
3. Clone the repo.
4. Install deps: `pnpm install`
5. Build: `pnpm --filter @glm-command/protocol build && pnpm --filter @glm-command/instruments build && pnpm build`
6. Run migrations: `pnpm --filter @glm-command/api db:migrate:sql`
7. Set env vars in `.env` or systemd environment.
8. Start the API: `node services/api/dist/server.js`
9. Set up a reverse proxy (nginx/Caddy) with TLS.
10. Configure firewall: allow 443 (HTTPS), deny 5432 (Postgres).

### Option B: Render / Fly.io / Railway

1. Create a new web service pointing to the repo.
2. Set the build command: `pnpm install && pnpm --filter @glm-command/protocol build && pnpm --filter @glm-command/instruments build && pnpm build`
3. Set the start command: `node services/api/dist/server.js`
4. Add a PostgreSQL database add-on.
5. Set all environment variables.
6. Run migrations: `pnpm --filter @glm-command/api db:migrate:sql`
7. The platform handles TLS automatically.

### Option C: Docker Compose on VPS

```bash
# Start Postgres
docker compose up -d postgres

# Build + run the API
pnpm install
pnpm --filter @glm-command/protocol build
pnpm --filter @glm-command/instruments build
pnpm build
pnpm --filter @glm-command/api db:migrate:sql
node services/api/dist/server.js
```

## Post-Deployment Checks

```bash
# Health check
curl https://your-backend.example.com/health
# → {"status":"ok",...}

# Readiness check
curl https://your-backend.example.com/health/ready
# → {"status":"ready","checks":{"api":"ok","store":"ok","providers":"ok"}}

# Test session list
curl https://your-backend.example.com/v1/sessions
# → {"count":0,"totalCount":0,...}

# Test Z.ai (if key configured)
curl -X POST https://your-backend.example.com/v1/providers/zai/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"ping"}]}'
```

## Security Checklist

- [ ] Postgres NOT exposed to public internet (firewall blocks 5432)
- [ ] HTTPS enforced (reverse proxy with TLS)
- [ ] `BETA_API_TOKEN` set to a strong random value
- [ ] `JWT_SECRET` set to a strong random value (≥32 chars)
- [ ] `ZAI_API_KEY` set, never logged, never in error responses
- [ ] `API_NODE_ENV=production` (disables permissive CORS)
- [ ] No secrets in `.env` committed to git
- [ ] `check-secrets.sh` passes

## Backup Notes

- **PostgreSQL**: set up automated daily backups (`pg_dump`).
- **Event log**: consider a retention policy (`DELETE FROM agent_events WHERE created_at < NOW() - INTERVAL '30 days'`).
- **Decision responses**: same retention policy applies.

## Log Redaction Notes

- The API never logs `ZAI_API_KEY`, `Authorization` headers, or `DATABASE_URL` passwords.
- Provider errors are sanitized (`Bearer ***`).
- Request logs include method + URL + status code + response time only.
- If custom logging is added, use `sanitizeError()` from `security/redact.ts`.

## TLS Requirement

- **Release builds enforce HTTPS** via Android `network_security_config.xml`.
- The reverse proxy (nginx/Caddy) must terminate TLS.
- Use Let's Encrypt (free) or a platform-managed certificate.

## Firewall Notes

```
Allow: 443 (HTTPS)
Allow: 22 (SSH, restricted to your IP)
Deny: 5432 (Postgres — localhost only)
Deny: 3000 (API — behind reverse proxy only)
```

## Rotate BETA_API_TOKEN if Leaked

1. Generate a new token: `openssl rand -hex 32`
2. Update `BETA_API_TOKEN` in the API environment.
3. Restart the API.
4. Rebuild the mobile app with the new `--dart-define=API_TOKEN=...`.
5. The old token is immediately invalid.
