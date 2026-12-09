# Security Policy

## Reporting a Vulnerability

**Do not post exploit details, proof-of-concept code, API keys, or tokens in public GitHub issues or pull requests.**

Please report security vulnerabilities privately through [GitHub Security Advisories](https://github.com/VampFay/glm-command/security/advisories/new).

When submitting an advisory, please include:

- Affected component (`services/api`, `crates/bridge`, `apps/mobile`, or `packages/protocol`)
- High-level description of the issue and potential impact
- Conditions required to reproduce or trigger the behavior
- Any suggested remediation, if known

Maintainers will acknowledge reports promptly and coordinate remediation and disclosure before any public advisory is published.

## In-Scope Components

| Component                      | Path                | Technology                               |
| ------------------------------ | ------------------- | ---------------------------------------- |
| Backend API & WebSocket server | `services/api`      | TypeScript, Fastify, Drizzle, PostgreSQL |
| Local Supervisor Bridge        | `crates/bridge`     | Rust (`tokio`, `reqwest`)                |
| Mobile Client                  | `apps/mobile`       | Flutter (Android / iOS)                  |
| Shared Event Protocol          | `packages/protocol` | TypeScript + Zod schemas                 |

## Implemented Security Controls

The following controls are implemented in this repository (see [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) and [`docs/SECURITY_HARDENING.md`](docs/SECURITY_HARDENING.md) for details):

- **No arbitrary remote shell execution:** Mobile clients and the API never execute shell commands. Remote control actions are restricted to typed protocol operations (`cancelAgent`, `approveDecision`, `pauseAgent`, and typed decision responses `option_selected | rejected | free_text`) validated with Zod schemas (`parseAgentEvent()`).
- **Server-side-only `ZAI_API_KEY`:** `ZAI_API_KEY` is read strictly from backend environment variables, never compiled into or transmitted to `apps/mobile`. Provider and API error responses are sanitized via `ZaiApiError` and the redaction helpers (`redactSecrets()`, `redactBearerToken()`, `redactUrlCredentials()`, and `sanitizeError()`) in `services/api/src/security/redact.ts`.
- **Optional shared-secret protection & Bridge scoping:** `BETA_API_TOKEN` protects HTTP endpoints and WebSocket upgrades in hosted beta deployments (`services/api/src/security/beta-token-auth.ts`), while Bridge event ingestion tracks device-scoped `bridgeId` identity with idempotency (`UNIQUE(bridge_id, event_id)`) and sequence regression checks (`409 Conflict`).
- **Android release hardening:** `apps/mobile/android` enforces HTTPS in release builds via `network_security_config.xml` (cleartext limited to `10.0.2.2` in debug), sets `allowBackup="false"` and `fullBackupContent="false"`, and requests only `INTERNET` and `ACCESS_NETWORK_STATE` permissions.
- **Local secret scanning:** `./scripts/security/check-secrets.sh` scans the working tree for accidentally committed secrets prior to commits or releases.

## Known Operational & Plaintext Boundaries

- **Plaintext event log and local buffer:** End-to-end payload encryption is **not** implemented. User prompts, model responses, local command `stdout`/`stderr`, and decision `freeText` stored in the event log (in-memory or PostgreSQL) and in `.glm-command/bridge-buffer.jsonl` are readable in plaintext by the self-hosted backend operator and local host user. Do not paste API keys, passwords, or secrets into prompts or supervised command output.
- **Deployment responsibility:** Operators running hosted instances should configure `BETA_API_TOKEN`, enforce TLS via a reverse proxy, restrict `API_NODE_ENV=production` CORS settings, and keep PostgreSQL off public networks as outlined in [`docs/SECURITY_HARDENING.md`](docs/SECURITY_HARDENING.md).
