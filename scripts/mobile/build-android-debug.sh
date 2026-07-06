#!/usr/bin/env bash
# Build a debug APK for local testing (Android emulator).
# Usage: scripts/mobile/build-android-debug.sh [API_BASE_URL]
# Default API_BASE_URL: http://10.0.2.2:3000
set -euo pipefail

API_URL="${1:-http://10.0.2.2:3000}"

cd "$(dirname "$0")/../apps/mobile"

if ! command -v flutter >/dev/null 2>&1; then
  echo "ERROR: Flutter SDK is not installed. Install it from https://flutter.dev"
  exit 1
fi

echo "→ flutter pub get"
flutter pub get

echo "→ flutter analyze"
flutter analyze || echo "WARNING: analyze reported issues (continuing)"

echo "→ flutter build apk --debug --dart-define=API_BASE_URL=$API_URL"
flutter build apk --debug --dart-define="API_BASE_URL=$API_URL"

echo ""
echo "✓ Debug APK built:"
echo "  $(pwd)/build/app/outputs/flutter-apk/app-debug.apk"
echo "  API_BASE_URL: $API_URL"
