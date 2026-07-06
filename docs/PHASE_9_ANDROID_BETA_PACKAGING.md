# Phase 9 — Android Beta Packaging

Phase 9 prepares GLM Command for Android internal/closed beta testing with a clean app identity, release configuration, privacy/disclaimer docs, Android build scripts, and Play Store readiness checklist.

No new product features. No new API endpoints. No new event types.

## What's new

| Component                                                | Change                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/mobile/android/`                                   | **New**: full Android project structure (settings.gradle.kts, build.gradle.kts, app/build.gradle.kts, AndroidManifest.xml, MainActivity.kt, strings.xml, styles.xml, network_security_config.xml, launch_background.xml) |
| `apps/mobile/android/key.properties.example`             | **New**: signing config template (gitignored when filled in)                                                                                                                                                             |
| `apps/mobile/assets/brand/icon.svg`                      | **New**: original app icon SVG source (command-deck concept, NOT Z.ai logo)                                                                                                                                              |
| `apps/mobile/lib/features/settings/settings_screen.dart` | **Rewritten**: full Settings screen with app identity, disclaimer, config, privacy note, open source info                                                                                                                |
| `apps/mobile/lib/app.dart`                               | Added Settings as third bottom-nav tab                                                                                                                                                                                   |
| `scripts/mobile/build-android-debug.sh`                  | **New**: debug APK build script (requires Flutter)                                                                                                                                                                       |
| `scripts/mobile/build-android-release-apk.sh`            | **New**: release APK build script (requires HTTPS + signing key)                                                                                                                                                         |
| `scripts/mobile/build-android-release-aab.sh`            | **New**: release AAB build script for Play Store                                                                                                                                                                         |
| `docs/PRIVACY_POLICY_DRAFT.md`                           | **New**: privacy policy draft                                                                                                                                                                                            |
| `docs/PLAY_STORE_DRAFT.md`                               | **New**: Play Store listing copy                                                                                                                                                                                         |
| `docs/GOOGLE_PLAY_DATA_SAFETY_NOTES.md`                  | **New**: Data Safety form preparation                                                                                                                                                                                    |
| `docs/ANDROID_BETA_CHECKLIST.md`                         | **New**: internal/closed testing checklist                                                                                                                                                                               |
| `docs/ANDROID_SIGNING.md`                                | **New**: signing key setup + CI guidance                                                                                                                                                                                 |
| `.gitignore`                                             | Added `*.jks`, `*.keystore`, `key.properties`                                                                                                                                                                            |

## Android app identity

| Property       | Value                                       |
| -------------- | ------------------------------------------- |
| Display name   | GLM Command                                 |
| Application ID | `com.vampfay.glmcommand`                    |
| Debug suffix   | `.debug` (→ `com.vampfay.glmcommand.debug`) |
| Version        | `0.1.0+1` (from pubspec.yaml)               |
| Min SDK        | 23 (Android 6.0)                            |
| Target SDK     | 34 (Android 14)                             |

## App icon

Original SVG source at `apps/mobile/assets/brand/icon.svg`. Concept: a compact command-deck symbol — an abstract terminal window with a pulse/status dot and an agent node. Dark background, blue accent.

**NOT a Z.ai, OpenAI, or Google logo.** No copyrighted branding assets are used.

To regenerate Android launcher icons:

1. Convert the SVG to a 1024×1024 PNG.
2. Use `flutter_launcher_icons` package to generate all required densities.
3. See `docs/PHASE_9_ANDROID_BETA_PACKAGING.md` for details.

## Permissions audit

| Permission                    | Needed? | Justification                               |
| ----------------------------- | ------- | ------------------------------------------- |
| `INTERNET`                    | ✅ Yes  | Connect to GLM Command API + WebSocket      |
| `ACCESS_NETWORK_STATE`        | ✅ Yes  | Dio connectivity checks                     |
| `CAMERA`                      | ❌ No   | Not used                                    |
| `MICROPHONE`                  | ❌ No   | Not used                                    |
| `LOCATION`                    | ❌ No   | Not used                                    |
| `CONTACTS`                    | ❌ No   | Not used                                    |
| `SMS`                         | ❌ No   | Not used                                    |
| `CALL_LOG`                    | ❌ No   | Not used                                    |
| `READ/WRITE_EXTERNAL_STORAGE` | ❌ No   | Not used (Flutter uses app-private storage) |
| `POST_NOTIFICATIONS`          | ❌ No   | No push notifications yet (Phase 10+)       |

Only `INTERNET` and `ACCESS_NETWORK_STATE` are requested in `AndroidManifest.xml`.

## Network security

| Build type | Cleartext (HTTP)                                                                    | HTTPS       |
| ---------- | ----------------------------------------------------------------------------------- | ----------- |
| Debug      | ✅ Allowed for `10.0.2.2`, `10.0.0.0/8`, `192.168.0.0/16`, `localhost`, `127.0.0.1` | ✅ Allowed  |
| Release    | ❌ NOT allowed                                                                      | ✅ Required |

Enforced via `network_security_config.xml`. Release builds must use an `https://` API_BASE_URL.

## Build commands

### Debug (emulator)

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

Or via script:

```bash
./scripts/mobile/build-android-debug.sh
```

### Release APK

```bash
./scripts/mobile/build-android-release-apk.sh https://your-backend.example.com
```

### Release AAB (Play Store)

```bash
./scripts/mobile/build-android-release-aab.sh https://your-backend.example.com
```

Release scripts require:

- Flutter SDK installed
- `key.properties` configured (see `docs/ANDROID_SIGNING.md`)
- HTTPS API base URL

## Backend beta setup

### Option A: Local developer beta

- API runs on developer machine (`pnpm api:dev`)
- Android emulator uses `http://10.0.2.2:3000`
- Physical device needs LAN IP or tunnel (e.g., `ngrok http 3000`)

### Option B: Hosted beta

- API hosted on VPS / Render / Fly.io / Railway
- `EVENT_STORE=postgres`
- `DATABASE_URL` configured
- `ZAI_API_KEY` configured server-side
- HTTPS required (reverse proxy with TLS)
- Mobile app uses `--dart-define=API_BASE_URL=https://your-backend.example.com`

## Disclaimer

The app is clearly labelled as unofficial in:

- `AndroidManifest.xml` → `app_name` = "GLM Command"
- `strings.xml` → `disclaimer` string resource
- Settings screen → About card
- Privacy policy draft
- Play Store draft copy
- README

> "GLM Command is an unofficial client for GLM/Z.ai APIs. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI."

## Release safety checklist

- [x] No real API keys committed (ZAI_API_KEY is env-only)
- [x] No keystores committed (.gitignore covers `*.jks`, `*.keystore`, `key.properties`)
- [x] No cleartext release backend default (network_security_config.xml blocks it)
- [x] No unnecessary Android permissions (only INTERNET + ACCESS_NETWORK_STATE)
- [x] App has disclaimer (Settings screen + strings.xml + docs)
- [x] Privacy draft exists (`docs/PRIVACY_POLICY_DRAFT.md`)
- [x] Play Store draft exists (`docs/PLAY_STORE_DRAFT.md`)
- [x] Android signing docs exist (`docs/ANDROID_SIGNING.md`)
- [x] Build instructions exist (`scripts/mobile/` + this doc)

## Known limitations

1. **Flutter SDK not in dev container** — Android project files are created manually. Run `flutter create . --platforms=android --org com.vampfay --project-name glm_command` locally to fill in any missing generated files.
2. **No launcher icons generated yet** — SVG source exists; PNG generation requires Flutter SDK or an SVG renderer.
3. **No splash screen package** — using Android's native launch background (dark). A Flutter-native splash can be added with `flutter_native_splash` in a future iteration.
4. **No ProGuard/R8 rules** — Flutter handles minification automatically; no custom rules needed for Phase 9.
5. **Debug signing fallback for release** — if `key.properties` is missing, release builds fall back to debug signing (unsuitable for Play Store but allows local testing). The build script warns about this.
6. **No CI/CD for Android builds** — signing docs include a reference GitHub Actions snippet but no workflow is implemented yet.
