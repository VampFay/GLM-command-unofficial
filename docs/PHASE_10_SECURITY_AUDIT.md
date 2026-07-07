# Phase 10 — Security Audit, Threat Model, and Hardening Pass

Phase 10 performs a comprehensive security review of the entire GLM Command system and implements practical hardening for beta testing.

## What's new

| Component                                      | Change                                                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `docs/THREAT_MODEL.md`                         | **New**: full threat model with trust boundaries, assets, threats, mitigations, remaining risks, and future controls |
| `docs/SECURITY_HARDENING.md`                   | **New**: practical hardening guide for local dev + hosted beta                                                       |
| `services/api/src/security/redact.ts`          | **New**: secret redaction utilities (redactBearerToken, redactUrlCredentials, sanitizeError, redactSecrets)          |
| `services/api/src/security/beta-token-auth.ts` | **New**: optional BETA_API_TOKEN middleware                                                                          |
| `services/api/tests/security.test.ts`          | **New**: 17 tests for redaction + beta token auth                                                                    |
| `scripts/security/check-secrets.sh`            | **New**: secret scanner script                                                                                       |
| `crates/bridge/src/bridge/sender.rs`           | Updated: `HttpEventSender::with_token()` sends `Authorization: Bearer <token>`                                       |
| `crates/bridge/src/bridge/decisions.rs`        | Updated: `poll-decisions` sends auth header when token is configured                                                 |
| `crates/bridge/src/bridge/mod.rs`              | Updated: `emit_test_event` sends auth header when token is configured                                                |
| `crates/bridge/src/bridge/supervisor.rs`       | Updated: `run_command` passes token to HttpEventSender                                                               |
| `crates/bridge/src/main.rs`                    | Added global `--api-token` flag (env: `GLM_COMMAND_API_TOKEN`)                                                       |
| `apps/mobile/lib/core/config.dart`             | Added `apiToken` from `--dart-define=API_TOKEN=...`                                                                  |
| `apps/mobile/lib/core/network/api_client.dart` | Sends `Authorization: Bearer <token>` when API_TOKEN is set                                                          |
| `.env.example`                                 | Added `BETA_API_TOKEN`                                                                                               |

## BETA_API_TOKEN

Optional shared-secret beta gate. When set, protected API endpoints require `Authorization: Bearer <token>`.

- **Unset** (default): API is open — acceptable for local dev.
- **Set**: all endpoints except `/health/*` require the token.

### API

- `registerBetaTokenAuth(app)` adds an `onRequest` hook that checks the token.
- Health endpoints are always open (for monitoring).
- Token is read from `process.env.BETA_API_TOKEN` at request time (not cached in config singleton).
- 401 response does not include the token value.

### Bridge

- Global flag: `--api-token <token>` or env `GLM_COMMAND_API_TOKEN`.
- Applied to: `run`, `emit-test-event`, `flush-buffer`, `poll-decisions`.
- Token sent as `Authorization: Bearer <token>` header.
- Token never logged.

### Mobile

- `--dart-define=API_TOKEN=...` sets the token.
- `ApiClient` attaches `Authorization: Bearer <token>` to all requests when token is non-empty.
- Token is a compile-time constant — not stored in shared preferences.

## Secret scan

```bash
./scripts/security/check-secrets.sh
# → ✓ No high-confidence secrets found.
```

Scans for: GitHub PATs, API keys, Bearer tokens, PEM private keys, passwords, DATABASE_URL credentials, JWT secrets. Excludes `.env.example`, lock files, and the scan script itself.

## Redaction utilities

```typescript
redactBearerToken('Authorization: Bearer ghp_1234...');
// → 'Authorization: Bearer ***'

redactUrlCredentials('postgres://user:secretpass@host:5432/db');
// → 'postgres://user:***@host:5432/db'

sanitizeError('Error: Bearer mytoken at postgres://user:pass@host/db');
// → 'Error: Bearer *** at postgres://user:***@host/db'
```

## Security audit results

### Android

- ✅ Only INTERNET + ACCESS_NETWORK_STATE permissions
- ✅ Release builds enforce HTTPS (network_security_config.xml)
- ✅ Keystores gitignored (*.jks, *.keystore, key.properties)
- ✅ No ZAI_API_KEY in mobile
- ✅ allowBackup=false, fullBackupContent=false

### Bridge

- ✅ Only local user-typed commands are executed (no remote command path)
- ✅ Decision poll is read-only (no execution)
- ✅ Buffer file does not contain API token
- ✅ Token not logged
- ✅ Errors are clear and sanitized

### API

- ✅ Body size limit: 1 MiB
- ✅ ZAI_API_KEY backend-only, never logged, never in responses
- ✅ Provider errors sanitized (ZaiApiError truncates body, removes auth header)
- ✅ Decision freeText bounded (≤4000 chars)
- ✅ Event ingestion validates schema (zod)
- ✅ Idempotency + sequence regression checks
- ✅ Optional BETA_API_TOKEN for protected endpoints
- ⚠️ No rate limiting (documented as limitation)
- ⚠️ No per-device identity (documented as limitation)

## Verification (all clean)

```
scripts/security/check-secrets.sh → ✓ No secrets found
flutter analyze                   → No issues found
pnpm typecheck                    → 5/5 packages
pnpm lint                         → 0 errors
pnpm test                         → 108 tests pass + 9 skipped
cargo clippy -D warnings          → clean
cargo test                        → 41 tests pass
```

## Known remaining risks

1. No authentication (BETA_API_TOKEN is optional, not full auth)
2. No per-device identity or API keys
3. WebSocket streams unauthenticated without token
4. Event log stores sensitive data (no redaction)
5. No rate limiting
6. No audit trail for device identity
7. No encryption at rest
8. CORS permissive in dev
9. No secret scanning in CI (script exists, not wired to GitHub Actions)
