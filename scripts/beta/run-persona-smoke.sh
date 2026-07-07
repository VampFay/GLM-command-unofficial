#!/usr/bin/env bash
# Beta persona smoke test — runs a standard local beta smoke suite.
#
# Usage: scripts/beta/run-persona-smoke.sh [API_URL] [API_TOKEN]
#
# Creates success/failure/many-lines/decision sessions and verifies them.
# Does NOT require a real Z.ai key.
set -euo pipefail

API_URL="${1:-http://localhost:3000}"
API_TOKEN="${2:-}"
BRIDGE_BIN="$(dirname "$0")/../../target/release/glm-bridge"

if [ ! -f "$BRIDGE_BIN" ]; then
  BRIDGE_BIN="$(dirname "$0")/../../target/debug/glm-bridge"
fi

AUTH_HEADER=""
if [ -n "$API_TOKEN" ]; then
  AUTH_HEADER="-H Authorization:Bearer\ $API_TOKEN"
fi

cd "$(dirname "$0")/../.."
rm -rf .glm-command

echo "╔══════════════════════════════════════════════╗"
echo "║  GLM Command — Beta Persona Smoke Test       ║"
echo "╚══════════════════════════════════════════════╝"
echo "API: $API_URL"
echo ""

# 1. Health
echo "── 1. Health ──"
curl -sf "$API_URL/health" | python3 -c "import json,sys;d=json.load(sys.stdin);print(f'  status={d[\"status\"]}')" 2>/dev/null && echo "  ✓ PASS" || echo "  ✗ FAIL"

# 2. Readiness
echo "── 2. Readiness ──"
curl -sf "$API_URL/health/ready" | python3 -c "import json,sys;d=json.load(sys.stdin);print(f'  status={d[\"status\"]}')" 2>/dev/null && echo "  ✓ PASS" || echo "  ✗ FAIL"

# 3. Success command
echo "── 3. Success command ──"
TOKEN_FLAG=""
if [ -n "$API_TOKEN" ]; then TOKEN_FLAG="--api-token $API_TOKEN"; fi
"$BRIDGE_BIN" run --api-url "$API_URL" --bridge-id smoke --session-id smoke-success -- $TOKEN_FLAG bash -lc "echo hello" 2>/dev/null
STATUS=$(curl -sf "$API_URL/v1/sessions/smoke-success" ${AUTH_HEADER} 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin)['status'])" 2>/dev/null || echo "ERR")
[ "$STATUS" = "completed" ] && echo "  ✓ PASS (completed)" || echo "  ✗ FAIL ($STATUS)"

# 4. Fail command
echo "── 4. Fail command ──"
"$BRIDGE_BIN" run --api-url "$API_URL" --bridge-id smoke --session-id smoke-fail -- $TOKEN_FLAG bash -lc "echo fail >&2 && exit 7" 2>/dev/null
STATUS=$(curl -sf "$API_URL/v1/sessions/smoke-fail" ${AUTH_HEADER} 2>/dev/null | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['status'])" 2>/dev/null || echo "ERR")
[ "$STATUS" = "failed" ] && echo "  ✓ PASS (failed)" || echo "  ✗ FAIL ($STATUS)"

# 5. Many lines
echo "── 5. Many lines (150) ──"
"$BRIDGE_BIN" run --api-url "$API_URL" --bridge-id smoke --session-id smoke-many -- $TOKEN_FLAG bash -lc 'for i in $(seq 1 150); do echo line-$i; done' 2>/dev/null
COUNT=$(curl -sf "$API_URL/v1/sessions/smoke-many/events?limit=50" ${AUTH_HEADER} 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin)['totalCount'])" 2>/dev/null || echo "0")
[ "$COUNT" -gt 100 ] && echo "  ✓ PASS ($COUNT events)" || echo "  ✗ FAIL ($COUNT events)"

# 6. Decision
echo "── 6. Decision ──"
"$BRIDGE_BIN" emit-test-event --api-url "$API_URL" --bridge-id smoke --session-id smoke-decision --event-type decision_required --sequence 1 $TOKEN_FLAG 2>/dev/null
DID=$(curl -sf "$API_URL/v1/sessions/smoke-decision/events" ${AUTH_HEADER} 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin)['events'][0]['payload']['decisionId'])" 2>/dev/null || echo "")
if [ -n "$DID" ]; then
  RESP=$(curl -sf -X POST "$API_URL/v1/sessions/smoke-decision/decisions/$DID/responses" -H "Content-Type: application/json" ${AUTH_HEADER} -d '{"responseType":"option_selected","selectedOptionId":"A"}' 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin).get('responseId','ERR'))" 2>/dev/null || echo "ERR")
  [ "$RESP" != "ERR" ] && echo "  ✓ PASS (response recorded)" || echo "  ✗ FAIL"
else
  echo "  ✗ FAIL (no decision emitted)"
fi

# 7. Z.ai without key
echo "── 7. Z.ai without key ──"
CODE=$(curl -sf -o /dev/null -w "%{http_code}" -X POST "$API_URL/v1/providers/zai/chat" -H "Content-Type: application/json" ${AUTH_HEADER} -d '{"messages":[{"role":"user","content":"hi"}]}' 2>/dev/null || echo "000")
[ "$CODE" = "503" ] && echo "  ✓ PASS (503 — not configured)" || echo "  ⚠ SKIP (HTTP $CODE — key may be configured)"

echo ""
echo "╔══════════════════════════════════════════════╗"
echo "  Smoke test complete."
echo "  Inspect sessions in the mobile app:"
echo "    API URL: $API_URL"
echo "    Sessions: smoke-success, smoke-fail, smoke-many, smoke-decision"
echo "╚══════════════════════════════════════════════╝"
