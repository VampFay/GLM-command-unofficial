#!/usr/bin/env bash
# Build a release APK. Requires a signing key (key.properties).
# Usage: scripts/mobile/build-android-release-apk.sh <API_BASE_URL>
# API_BASE_URL must be an https:// URL for release builds.
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "ERROR: API_BASE_URL is required for release builds."
  echo "Usage: $0 https://your-backend.example.com"
  exit 1
fi

API_URL="$1"

if [[ ! "$API_URL" =~ ^https:// ]]; then
  echo "ERROR: Release API_BASE_URL must use HTTPS. Got: $API_URL"
  exit 1
fi

cd "$(dirname "$0")/../apps/mobile"

if ! command -v flutter >/dev/null 2>&1; then
  echo "ERROR: Flutter SDK is not installed. Install it from https://flutter.dev"
  exit 1
fi

KEY_PROPS="android/key.properties"
if [ ! -f "$KEY_PROPS" ]; then
  echo "WARNING: key.properties not found at $KEY_PROPS"
  echo "  The build will use the debug signing key (not suitable for Play Store)."
  echo "  See docs/ANDROID_SIGNING.md for setup instructions."
  echo ""
fi

echo "→ flutter pub get"
flutter pub get

echo "→ flutter build apk --release --dart-define=API_BASE_URL=$API_URL"
flutter build apk --release --dart-define="API_BASE_URL=$API_URL"

echo ""
echo "✓ Release APK built:"
echo "  $(pwd)/build/app/outputs/flutter-apk/app-release.apk"
echo "  API_BASE_URL: $API_URL"
