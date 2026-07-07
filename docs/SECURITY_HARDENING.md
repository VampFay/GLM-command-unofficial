# Security Hardening Guide

> Practical guidance for securing GLM Command deployments.

## Local Dev Security

- **No secrets in `.env` committed to git.** `.env` is gitignored. Use `.env.example` as a template.
- **`ZAI_API_KEY` is optional for local dev.** Without it, `/v1/providers/zai/chat` returns 503.
- **`BETA_API_TOKEN` is optional.** Without it, the API is open (acceptable on localhost).
- **CORS is permissive in dev** (`origin: true`). This is fine for localhost; never use in production.
- **Postgres is optional.** `EVENT_STORE=memory` is the default. No database exposure.
- **Run `scripts/security/check-secrets.sh` before committing.**

## Hosted Beta Security

### Minimum requirements

1. **Set `BETA_API_TOKEN`** — generate a strong random token (e.g., `openssl rand -hex 32`).
2. **Set `EVENT_STORE=postgres`** with a real `DATABASE_URL`.
3. **Set `ZAI_API_KEY`** to your Z.ai API key.
4. **Set `JWT_SECRET`** to a strong random value (min 32 chars).
5. **Use HTTPS** — reverse proxy with TLS (nginx, Caddy, Traefik).
6. **Do NOT expose Postgres** to the public internet. Use a private network or Docker internal network.
7. **Restrict CORS** — set `API_NODE_ENV=production` (disables permissive CORS).

### Network topology

```
Internet → [HTTPS reverse proxy] → API (port 3000, localhost only)
                                      ↓
                                   Postgres (port 5432, localhost only)
```

Do NOT expose:

- Port 3000 directly (use a reverse proxy)
- Port 5432 (Postgres should be localhost or Docker internal)

## Environment Variables

| Variable                  | Security requirement                                                           |
| ------------------------- | ------------------------------------------------------------------------------ |
| `ZAI_API_KEY`             | Backend-only. Never in mobile. Never logged. Never in `.env` committed to git. |
| `DATABASE_URL`            | Backend-only. Must use strong password. Never logged.                          |
| `JWT_SECRET`              | Must be ≥32 chars in production. Never logged.                                 |
| `BETA_API_TOKEN`          | Optional. If set, required for protected endpoints. Never logged.              |
| `API_NODE_ENV=production` | Disables permissive CORS. Enables production warnings.                         |

## Z.ai API Key Handling

- **Read from `ZAI_API_KEY` env var only.**
- **Never sent to mobile.** The mobile app calls `/v1/providers/zai/chat`; the API adds the key server-side.
- **Never logged.** `ZaiHttpClient` sets `Authorization: Bearer <key>` but error messages are sanitized to `Bearer ***`.
- **Never in error responses.** The API response body does not contain the key.
- **Redaction utility** (`redactSecret()`) available for any code that handles secrets.

## Postgres Hardening

- Use a dedicated database user (not `postgres` superuser).
- Set a strong password.
- Restrict network access to localhost or Docker internal network.
- Enable TLS for Postgres connections if possible (`sslmode=require` in `DATABASE_URL`).
- Regular backups (automated if using a managed Postgres service).
- Data retention: implement a `DELETE FROM agent_events WHERE created_at < NOW() - INTERVAL '30 days'` cron job if needed.

## Android Release Hardening

- **HTTPS-only**: `network_security_config.xml` blocks cleartext in release.
- **No `ZAI_API_KEY` in mobile**: the app never has access to the Z.ai key.
- **`API_BASE_URL` baked in via `--dart-define`**: release builds use a specific HTTPS backend URL.
- **Signing key**: stored in `key.properties` (gitignored). Never committed.
- **Permissions**: only `INTERNET` + `ACCESS_NETWORK_STATE`.
- **`allowBackup=false`**: prevents app data backup to Google servers.
- **`fullBackupContent=false`**: explicitly disables backup.

## Bridge Buffer Handling

- **Location**: `.glm-command/bridge-buffer.jsonl` in the current working directory.
- **Contents**: event payloads (may include command output, prompts, responses).
- **Protection**: OS file permissions (user-readable only).
- **Not encrypted** at rest. If the host is compromised, the buffer is readable.
- **Cleanup**: delete `.glm-command/` directory when no longer needed.
- **No API token in buffer**: the buffer stores events only, not authentication tokens.

## Logging Policy

### API (Fastify + Pino)

- **Never log**: `ZAI_API_KEY`, `Authorization` header, `DATABASE_URL` password, `BETA_API_TOKEN`.
- **Provider errors**: sanitized by `ZaiApiError` (body truncated to 200 chars, no auth header).
- **Request logs**: Fastify's default logger logs method + URL + status code + response time. No body content is logged.
- **Error logs**: stack traces in dev only. In production, log error message + status code.

### Bridge (Rust + tracing)

- **Never log**: API token, `Authorization` header.
- **Event logs**: event ID, sequence, session ID, event type are logged at INFO level.
- **Command output**: not logged by the Bridge (it's sent as events to the API).

### Mobile (Flutter)

- **Never log**: API token, backend URL with credentials.
- **No `print()` statements**: `flutter analyze` enforces `avoid_print` lint rule.
- **Error messages**: displayed in UI, not logged to system logcat.

## Prompt Privacy Warning

> **Do not paste API keys, passwords, or secrets into prompts or command output.**

The event log stores:

- User prompts (as `agent_message` events)
- Model responses (as `agent_message` events)
- Command stdout/stderr (as `agent_message` events)
- Decision free-text responses

These are stored in plaintext in the event log (Postgres or in-memory). The backend operator can read them. No end-to-end encryption is implemented.

This warning is shown:

- In the mobile app Settings screen
- In `docs/PRIVACY_POLICY_DRAFT.md`
- In `docs/PHASE_8_ZAI_PROVIDER_ADAPTER.md`

## Incident Response Basics

1. **Revoke the `BETA_API_TOKEN`** — generate a new one, redeploy the API. Old token becomes invalid.
2. **Rotate `ZAI_API_KEY`** — if the Z.ai key is suspected compromised, rotate it in the Z.ai dashboard and update the API env var.
3. **Clear the event log** — `DELETE FROM agent_events; DELETE FROM decision_responses;` (Postgres) or restart the API (memory mode).
4. **Revoke mobile access** — change the `API_TOKEN` dart-define value and rebuild the app.
5. **Notify testers** — if the event log contained sensitive data, notify affected users.
6. **Review logs** — check API logs for suspicious activity (unusual event patterns, high request rates).
