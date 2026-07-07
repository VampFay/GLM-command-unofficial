# Release Notes — GLM Command v0.1.0-beta.1

**Version**: v0.1.0-beta.1
**Date**: 2026-07-07
**Status**: Closed Beta (pre-release)

> **GLM Command is an unofficial client for GLM/Z.ai APIs. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI.**

## Highlights

- **Mobile command centre** for local and GLM/Z.ai agent sessions
- **Agent Live View** with terminal output, event timeline, plan, test progress, files, and decisions
- **Real Z.ai GLM-5.2 integration** via OpenAI-compatible Chat Completions API
- **Typed Decision Centre** — respond to agent decisions with option/reject/free-text (no remote shell)
- **Durable PostgreSQL backend** — sessions survive API restarts
- **Rust Bridge daemon** — supervise local commands, capture stdout/stderr, buffer offline events
- **Security hardening** — optional BETA_API_TOKEN, secret redaction, secret scan, HTTPS-only release builds

## Installation

### Android (Internal Testing)

1. Opt in via the Play Store testing URL (provided separately).
2. Install the app.
3. The app is pre-configured with the backend URL + optional API token.

### Local Development

```bash
git clone https://github.com/VampFay/GLM-command-unofficial.git
cd GLM-command-unofficial
pnpm install
pnpm --filter @glm-command/protocol build
pnpm --filter @glm-command/instruments build
pnpm api:dev
cargo build --release --all
cd apps/mobile && flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

## Backend Requirements

- Node.js 22+
- PostgreSQL 16+ (optional for memory mode; required for durable mode)
- ZAI_API_KEY (required for GLM-5.2 chat)
- HTTPS (required for release builds)

See [`docs/BETA_BACKEND_DEPLOYMENT.md`](BETA_BACKEND_DEPLOYMENT.md) for full deployment guide.

## Android Requirements

- Android 6.0+ (API 23)
- Internet access
- Backend API URL (provided by operator or self-hosted)

## Known Limitations

- No push notifications
- No authentication (BETA_API_TOKEN is optional shared-secret gate)
- No rate limiting
- No iOS support
- Server-side streaming buffering (not token-by-token to mobile)
- Terminal output capped at 100 lines
- One response per decision (no revocation)
- No diff viewer for file changes
- Event log stores prompts/responses in plaintext (no E2E encryption)
- No offline cache (requires constant backend connection)

## Security Notes

- ZAI_API_KEY is backend-only — never in the mobile app
- No remote shell access — mobile/API/Bridge never execute arbitrary commands
- Decision responses are typed protocol operations, not shell commands
- Release builds enforce HTTPS via Android network security config
- Optional BETA_API_TOKEN for protected endpoints
- Secret scan script: `scripts/security/check-secrets.sh`
- See [`docs/THREAT_MODEL.md`](THREAT_MODEL.md) for full threat model

## Feedback

- GitHub Issues: https://github.com/VampFay/GLM-command-unofficial/issues
- Use the **Beta Feedback** issue template
- Do NOT paste API keys, passwords, or secrets in feedback
- See [`docs/BETA_TESTER_GUIDE.md`](BETA_TESTER_GUIDE.md) for the feedback template

## Open Source

MIT License. Source: https://github.com/VampFay/GLM-command-unofficial
