#!/usr/bin/env bash
# Secret scanner for GLM Command repository.
#
# Scans for high-confidence secret patterns in tracked files.
# Excludes: node_modules, target, dist, .turbo, .git, lock files, .env.example.
#
# Usage: scripts/security/check-secrets.sh
# Exit: 0 = no secrets found, 1 = potential secrets found.
set -euo pipefail

cd "$(dirname "$0")/../.."

echo "→ Scanning for committed secrets…"

# Patterns that indicate high-confidence secrets.
# Each pattern is a grep extended-regex.
PATTERNS=(
  # GitHub PATs (ghp_ followed by 36+ chars)
  'ghp_[A-Za-z0-9]{36}'
  # Generic API keys: key="..." or key='...' with 20+ chars (excluding placeholders)
  '(api[_-]?key|apikey|api[_-]?secret)\s*[:=]\s*["\x27][A-Za-z0-9_\-]{20,}["\x27]'
  # Bearer tokens with actual values (not *** placeholder)
  '[Bb]earer\s+[A-Za-z0-9_\-\.]{20,}(?<!\*\*\*)'
  # Private keys (PEM)
  '-----BEGIN\s+(RSA\s+|EC\s+|OPENSSH\s+|PGP\s+)?PRIVATE\s+KEY-----'
  # Password assignments with real values (not placeholders like "your-password" or "change-me")
  'password\s*[:=]\s*["\x27](?!your-|change-|placeholder-|dev-only-|test-|example-|<)[A-Za-z0-9!@#$%^&*()_\-]{8,}["\x27]'
  # DATABASE_URL with embedded password (not the example template)
  'postgres(ql)?://[^:]+:(?!glm_command|glm|password|your-|change-|<)[A-Za-z0-9!@#$%^&*()_\-]{4,}@'
  # JWT secrets that look real (not the dev default)
  'jwt[_-]?secret\s*[:=]\s*["\x27](?!dev-only-|change-|your-|placeholder-|test-)[A-Za-z0-9!@#$%^&*()_\-]{20,}["\x27]'
)

# Directories/files to exclude.
EXCLUDES=(
  '--exclude-dir=node_modules'
  '--exclude-dir=target'
  '--exclude-dir=dist'
  '--exclude-dir=.turbo'
  '--exclude-dir=.git'
  '--exclude-dir=build'
  '--exclude=*.lock'
  '--exclude=pnpm-lock.yaml'
  '--exclude=Cargo.lock'
  '--exclude=pubspec.lock'
  '--exclude=.env.example'
  '--exclude=**/.env.example'
  '--exclude=check-secrets.sh'
  '--exclude=*key.properties.example'
  '--exclude=*.test.ts'
  '--exclude=THREAT_MODEL.md'
  '--exclude=SECURITY_HARDENING.md'
  '--exclude=PHASE_10_SECURITY_AUDIT.md'
)

FOUND=0
OUTPUT=""

for pattern in "${PATTERNS[@]}"; do
  # Use grep -rP (Perl regex) for lookbehind support.
  # Fall back to grep -rE if -P is not available.
  if grep --version 2>&1 | grep -q GNU; then
    RESULT=$(grep -rPn --color=never "${EXCLUDES[@]}" "$pattern" . 2>/dev/null || true)
  else
    # Simplified pattern without lookbehind for non-GNU grep.
    SIMPLIFIED=$(echo "$pattern" | sed 's/(?<!\*\*\*)//g')
    RESULT=$(grep -rEn --color=never "${EXCLUDES[@]}" "$SIMPLIFIED" . 2>/dev/null || true)
  fi
  if [ -n "$RESULT" ]; then
    OUTPUT+="$RESULT"$'\n'
    FOUND=1
  fi
done

if [ "$FOUND" -eq 1 ]; then
  echo "✗ Potential secrets found:"
  echo "$OUTPUT" | head -20
  echo ""
  echo "Review the matches above. If any are real secrets:"
  echo "  1. Remove the secret from the file."
  echo "  2. Replace with a placeholder (e.g., 'your-api-key-here')."
  echo "  3. Rotate the secret if it was ever pushed to a remote."
  echo "  4. Add a .gitignore pattern if needed."
  exit 1
else
  echo "✓ No high-confidence secrets found."
  exit 0
fi
