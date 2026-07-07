#!/usr/bin/env bash
# Pre-release check script for GLM Command.
#
# Runs all quality checks before a release tag is created.
# If any check fails, the script exits non-zero.
#
# Usage: scripts/release/preflight.sh
# Set STRICT_FLUTTER=1 to fail if Flutter SDK is missing.
set -euo pipefail

cd "$(dirname "$0")/../.."

PASS=0
FAIL=0

check() {
  local label="$1"
  local cmd="$2"
  echo ""
  echo "── $label ──────────────────────────────"
  if eval "$cmd"; then
    echo "  ✓ PASS"
    PASS=$((PASS + 1))
  else
    echo "  ✗ FAIL"
    FAIL=$((FAIL + 1))
  fi
}

echo "╔══════════════════════════════════════════════╗"
echo "║  GLM Command — Pre-Release Preflight Check   ║"
echo "╚══════════════════════════════════════════════╝"

# ── Secret scan ──────────────────────────────────
check "Secret scan" "./scripts/security/check-secrets.sh"

# ── TypeScript ───────────────────────────────────
check "TS typecheck" "pnpm typecheck"
check "TS lint" "pnpm lint"
check "TS format" "pnpm format:check"
check "TS test" "pnpm test"
check "TS build" "pnpm build"

# ── Rust ─────────────────────────────────────────
check "Rust fmt" "cargo fmt --all -- --check"
check "Rust clippy" "cargo clippy --all-targets -- -D warnings"
check "Rust test" "cargo test --all"
check "Rust build release" "cargo build --release --all"

# ── Flutter ──────────────────────────────────────
if command -v flutter >/dev/null 2>&1; then
  cd apps/mobile
  check "Flutter analyze" "flutter analyze"
  # flutter test may have no tests; don't fail on "no tests"
  if [ -d test ]; then
    check "Flutter test" "flutter test"
  else
    echo ""
    echo "── Flutter test ──────────────────────────────"
    echo "  ⚠ SKIP (no test/ directory)"
    PASS=$((PASS + 1))
  fi
  cd ../..
else
  echo ""
  echo "── Flutter ────────────────────────────────────"
  if [ "${STRICT_FLUTTER:-0}" = "1" ]; then
    echo "  ✗ FAIL (Flutter SDK not found, STRICT_FLUTTER=1)"
    FAIL=$((FAIL + 1))
  else
    echo "  ⚠ SKIP (Flutter SDK not installed. Set STRICT_FLUTTER=1 to fail.)"
    PASS=$((PASS + 1))
  fi
fi

# ── Summary ──────────────────────────────────────
echo ""
echo "╔══════════════════════════════════════════════╗"
echo "  Results: $PASS passed, $FAIL failed"
if [ "$FAIL" -eq 0 ]; then
  echo "  ✅ All checks passed. Ready to tag."
  exit 0
else
  echo "  ❌ $FAIL check(s) failed. Fix before releasing."
  exit 1
fi
