# Phase 12 — MVP Beta Release

Phase 12 prepares GLM Command for real MVP beta testing with testers. This is a release phase — no new features.

## What's new

| Document                                    | Purpose                                                       |
| ------------------------------------------- | ------------------------------------------------------------- |
| `docs/MVP_SCOPE.md`                         | What's included and excluded in the MVP beta                  |
| `docs/BETA_TESTER_GUIDE.md`                 | Tester onboarding, setup flows, test cases, feedback template |
| `docs/BETA_BACKEND_DEPLOYMENT.md`           | Backend deployment guide (VPS, Render, Docker Compose)        |
| `docs/DEMO_SCRIPT.md`                       | 5-minute demo script for recording or live pitching           |
| `docs/SCREENSHOT_CHECKLIST.md`              | Screenshot targets + Play Store notes                         |
| `docs/RELEASE_NOTES_v0.1.0.md`              | Release notes for v0.1.0-beta.1                               |
| `docs/RELEASE_PROCESS.md`                   | Pre-release checks, versioning, tagging, rollback             |
| `docs/GITHUB_RELEASE_CHECKLIST.md`          | GitHub release creation checklist                             |
| `docs/PHASE_12_MVP_BETA_RELEASE.md`         | This document                                                 |
| `.github/ISSUE_TEMPLATE/bug_report.md`      | Bug report issue template                                     |
| `.github/ISSUE_TEMPLATE/beta_feedback.md`   | Beta feedback issue template                                  |
| `.github/ISSUE_TEMPLATE/security_report.md` | Security report issue template                                |
| `.github/pull_request_template.md`          | Pull request template                                         |
| `scripts/release/preflight.sh`              | Pre-release check script (secrets + TS + Rust + Flutter)      |

## Version alignment

All components are at `0.1.0`:

- Root `package.json`: `0.1.0`
- Mobile `pubspec.yaml`: `0.1.0+1`
- Bridge `Cargo.toml`: `0.1.0` (workspace)
- API `package.json`: `0.1.0`

Beta tag: `v0.1.0-beta.1`

## Release checklist

- [x] MVP scope document exists
- [x] Beta tester guide exists
- [x] Backend deployment guide exists
- [x] Demo script exists
- [x] Screenshot checklist exists
- [x] Release notes exist
- [x] Release process exists
- [x] GitHub release checklist exists
- [x] Issue templates exist
- [x] PR template exists
- [x] Preflight script exists
- [x] README and CHANGELOG updated
- [x] TS, Rust, and Flutter checks pass
- [x] No secrets/keystores/env files committed
- [x] App clearly labelled unofficial
- [x] No remote command execution path introduced

## Safety boundaries (preserved)

1. Mobile observes sessions + submits typed decision responses. No shell commands.
2. API never executes shell commands.
3. Bridge only runs commands typed locally by the user.
4. ZAI_API_KEY is backend-only.
5. BETA_API_TOKEN is optional, never hardcoded.
6. No Z.ai Web Chat sync, no cookies, no private endpoints.
7. App is clearly labelled unofficial.
