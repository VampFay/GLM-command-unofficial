# GLM Command — Mobile App

Flutter app for Android + iOS. See repo root `README.md` for the full product context.

## Status

Phase 1: project skeleton only. No screens beyond a Command screen placeholder. See root `CHANGELOG.md`.

## Requirements

- Flutter 3.24+
- Dart 3.5+

## Run

```bash
cd apps/mobile
flutter pub get
flutter run
```

## Architecture

Feature-based modules under `lib/features/`:

- `command/` — operational overview (home)
- `agents/` — agent live view
- `decisions/` — decision centre
- `sessions/` — session history + continuation
- `chat/` — direct GLM chat
- `settings/`

Core infrastructure under `lib/core/`:

- `network/` — Dio + WebSocket
- `auth/` — JWT + secure storage
- `storage/` — drift (SQLite) local cache
- `realtime/` — WebSocket event stream manager
- `theme/` — design system

State management: **Riverpod** (see ADR-0005). No mixed state solutions.

## Code generation

After modifying freezed / json_serializable / drift schemas:

```bash
dart run build_runner build --delete-conflicting-outputs
```
