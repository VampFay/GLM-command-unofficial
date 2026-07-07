# Persona: Security Researcher

## Profile

- Technical level: Expert (security-focused)
- Device/context: Linux dev machine
- Goal: Find unsafe assumptions, secret leaks, remote shell paths
- Patience: High for thorough testing
- Likely misunderstandings: May assume the worst until proven otherwise

## Test Environment

- Backend mode: memory (port 3000 + 3001)
- Token mode: tested (BETA_API_TOKEN=tok123)
- Z.ai key: NOT RUN
- Bridge: local command supervision
- Flutter: NOT RUN on device

## Tasks Performed

1. Secret scan: `./scripts/security/check-secrets.sh` → ✓ No secrets
2. Token enforcement: 401 without token, 401 wrong token, 200 correct token
3. Health bypass: `/health` returns 200 even with token enabled ✅ (correct behavior)
4. Token not in error body: `grep -c "tok123" response` → 0 ✅
5. ZAI_API_KEY: never in mobile (verified by code inspection — not in any Dart file)
6. Authorization header redaction: `sanitizeError()` tested → "Bearer ***"
7. DATABASE_URL redaction: `redactUrlCredentials()` tested → "user:***@"
8. Remote shell path: searched all routes — no shell execution exists in API
9. Decision responses: typed only (option_selected/rejected/free_text) — no shell
10. Bridge: only runs commands from local CLI `-- <cmd>` — no remote trigger
11. .gitignore: covers *.jks, *.keystore, key.properties ✅
12. Android network_security_config: release blocks cleartext ✅
13. Event log privacy: stores prompts/responses in plaintext (documented)

## Observations

- Security model is well-documented in THREAT_MODEL.md
- BETA_API_TOKEN is optional and well-implemented
- No remote shell path exists anywhere in the codebase
- ZAI_API_KEY is backend-only, never logged, never in error responses
- Simulated provider is rejected in production mode (ADR-0007)
- No Z.ai Web Chat sync, no cookies, no private endpoints (FORBIDDEN in capability matrix)
- Secret scan script works and passes clean
- Event log stores sensitive data (documented as known limitation)

## Bugs Found

- None. No security issues found.

## UX Friction

- None from a security perspective. Security docs are thorough.

## Security/Privacy Concerns

- Event log stores prompts/responses in plaintext — documented, users warned
- No rate limiting — documented as future work
- WebSocket unauthenticated without token — documented
- No E2E encryption — documented (HTTPS only)

## Recommendation

Release. No security blockers.

## Persona Verdict

From a security perspective, GLM Command is ready for closed beta. The threat model is honest, the secret handling is correct, and there is no remote shell path. The optional BETA_API_TOKEN is a reasonable beta gate. The main risk is the event log storing sensitive data in plaintext, but this is clearly documented and users are warned. Ready for beta.
