# Release Process — GLM Command

## A. Pre-Release Checks

Run `scripts/release/preflight.sh` which executes:

1. `scripts/security/check-secrets.sh` — secret scan
2. `pnpm typecheck` — TypeScript type checking
3. `pnpm lint` — ESLint
4. `pnpm format:check` — Prettier format check
5. `pnpm test` — Vitest (all TS packages)
6. `pnpm build` — TypeScript build
7. `cargo fmt --check` — Rust format check
8. `cargo clippy --all-targets -- -D warnings` — Rust lint
9. `cargo test --all` — Rust tests
10. `cargo build --release --all` — Rust release build
11. `flutter analyze` (if Flutter SDK is installed)
12. `flutter test` (if Flutter SDK is installed)

If Flutter is missing, the script prints a warning. Set `STRICT_FLUTTER=1` to fail on missing Flutter.

All checks must pass before tagging.

## B. Versioning

| Component           | Version field         | Current   |
| ------------------- | --------------------- | --------- |
| Root package.json   | `version`             | `0.1.0`   |
| Mobile pubspec.yaml | `version`             | `0.1.0+1` |
| Bridge Cargo.toml   | `version` (workspace) | `0.1.0`   |
| API package.json    | `version`             | `0.1.0`   |

Version format: `MAJOR.MINOR.PATCH` (semver). Beta suffix: `-beta.N`.

## C. Tagging

```bash
# Only after all preflight checks pass
git tag v0.1.0-beta.1
git push origin v0.1.0-beta.1
```

## D. Android Release

1. Ensure `key.properties` is configured (see `docs/ANDROID_SIGNING.md`).
2. Build AAB:
   ```bash
   ./scripts/mobile/build-android-release-aab.sh https://your-backend.example.com
   ```
3. Upload to Play Console → Internal Testing → Create new release.
4. Add testers by email.
5. Share the opt-in URL.

## E. Rollback

1. **Stop rollout**: In Play Console, roll back to the previous release.
2. **Disable hosted backend**: Stop the API process or reverse proxy.
3. **Rotate BETA_API_TOKEN**: Generate a new token, redeploy API.
4. **Rotate ZAI_API_KEY** (if compromised): Update in Z.ai dashboard + API env var.
5. **Clear event log** (if sensitive data leaked): `DELETE FROM agent_events; DELETE FROM decision_responses;`
6. **Upload fixed build**: Fix the issue, rebuild AAB, upload as new release.
