# Phase 7 — Decision Centre

Phase 7 turns GLM Command from a monitoring tool into an agent supervision tool. Mobile users can now respond to `decision_required` events with safe, typed decision responses. The Bridge can poll these responses read-only to learn what the user decided.

## Safety boundary

**Mobile decisions are typed protocol operations only.**

Allowed:

- Select an option from a `decision_required` event
- Reject a decision
- Send a free-text instruction as a decision response
- Mark a decision resolved

NOT allowed:

- Mobile sends arbitrary shell command
- API executes arbitrary command
- Bridge executes arbitrary command from API
- Decision response becomes a remote command tunnel

The API validates:

- `responseType` is one of `option_selected | rejected | free_text`
- `selectedOptionId` matches an option from the original decision
- `freeText` is ≤ 4000 characters
- The decision exists in the session's event log

## What's new

| Component                                                      | Change                                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `services/api/src/store/decision-response.ts`                  | **New**: `DecisionResponse` model, `DecisionResponseStore` interface, validation helpers |
| `services/api/src/store/in-memory-decision-response-store.ts`  | **New**: in-memory store (default)                                                       |
| `services/api/src/store/postgres-decision-response-store.ts`   | **New**: durable Postgres store                                                          |
| `services/api/src/db/schema/decision-responses.ts`             | **New**: Drizzle schema                                                                  |
| `services/api/db/migrations/0002_decision_responses.sql`       | **New**: SQL migration                                                                   |
| `services/api/src/routes/decisions.ts`                         | **New**: POST/GET decision responses + bridge poll endpoint                              |
| `services/api/src/store/index.ts`                              | Updated: factory creates both event + decision stores                                    |
| `services/api/src/ws/realtime.ts`                              | Updated: broadcasts `decision_response` frames to WS subscribers                         |
| `crates/bridge/src/bridge/decisions.rs`                        | **New**: `poll_decisions` (read-only fetch)                                              |
| `crates/bridge/src/main.rs`                                    | **New**: `poll-decisions` CLI command                                                    |
| `apps/mobile/lib/core/network/api_client.dart`                 | **New**: `getDecisionResponses`, `submitDecisionResponse`, `DecisionResponse` model      |
| `apps/mobile/lib/features/sessions/widgets/decision_card.dart` | **Refactored**: actionable StatefulWidget with option selection, free-text, reject       |
| `apps/mobile/lib/features/sessions/session_detail_screen.dart` | Updated: passes apiClient + initial responses to DecisionCard                            |

## API endpoints

### `POST /v1/sessions/:sessionId/decisions/:decisionId/responses`

Record a user's response to a decision.

**Request body** (option selection):

```json
{
  "responseType": "option_selected",
  "selectedOptionId": "A"
}
```

**Request body** (rejection):

```json
{
  "responseType": "rejected",
  "freeText": "Do not proceed with this change."
}
```

**Request body** (free text):

```json
{
  "responseType": "free_text",
  "freeText": "Preserve backwards compatibility and continue."
}
```

**Validation:**

- `responseType` required (one of: `option_selected`, `rejected`, `free_text`)
- `selectedOptionId` required for `option_selected` (must match an option from the original decision)
- `freeText` required for `free_text` (non-empty, ≤ 4000 chars)
- `freeText` optional for `rejected`
- The decision must exist in the session's event log (else 404)
- One response per decision per session (else 409)

**Responses:**

- `201 Created` — response recorded, returns the `DecisionResponse`
- `400 Bad Request` — validation error (`invalid_body`, `invalid_response_type`, `missing_selected_option_id`, `missing_free_text`, `free_text_too_long`, `invalid_option_id`)
- `404 Not Found` — `decision_not_found` (no matching `decision_required` event in the session)
- `409 Conflict` — `response_already_recorded` (one-response-per-decision)

### `GET /v1/sessions/:sessionId/decisions/:decisionId/responses`

List all responses for a decision. Returns `{ sessionId, decisionId, count, responses: DecisionResponse[] }`.

### `GET /v1/bridge/sessions/:sessionId/decision-responses`

Bridge poll endpoint — read-only. Returns all decision responses for a session. Used by `glm-bridge poll-decisions`.

## Decision response schema

```typescript
interface DecisionResponse {
  responseId: string; // resp_<uuid>
  sessionId: string;
  decisionId: string;
  bridgeId: string;
  responseType: 'option_selected' | 'rejected' | 'free_text';
  selectedOptionId: string | null;
  freeText: string | null;
  createdByDevice: string | null;
  status: 'recorded';
  createdAt: string; // ISO 8601
}
```

**Safety:** This model never carries raw shell commands. Only `selectedOptionId` (must match an option) or `freeText` (bounded text).

## Database migration

```sql
CREATE TABLE decision_responses (
  id                 BIGSERIAL    PRIMARY KEY,
  response_id        TEXT         NOT NULL,
  session_id         TEXT         NOT NULL,
  decision_id        TEXT         NOT NULL,
  bridge_id          TEXT         NOT NULL,
  response_type      TEXT         NOT NULL,
  selected_option_id TEXT,
  free_text          TEXT,
  created_by_device  TEXT,
  status             TEXT         NOT NULL,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- response_id globally unique
CREATE UNIQUE INDEX decision_responses_response_id_unique
  ON decision_responses (response_id);

-- One response per decision per session
CREATE UNIQUE INDEX decision_responses_session_decision_unique
  ON decision_responses (session_id, decision_id);

-- Query indexes
CREATE INDEX decision_responses_session_id_idx ON decision_responses (session_id);
CREATE INDEX decision_responses_decision_id_idx ON decision_responses (decision_id);
CREATE INDEX decision_responses_bridge_id_idx ON decision_responses (bridge_id);
CREATE INDEX decision_responses_created_at_idx ON decision_responses (created_at);
```

## Mobile behavior

The `DecisionCard` is now a `StatefulWidget` that:

1. Displays the decision title, priority, and options.
2. Allows tapping an option to select it (radio-style).
3. Provides a free-text field for `free_text` or `rejected` responses.
4. Has three action buttons: "Submit Option", "Send Text", "Reject".
5. After submission, shows the recorded response and disables further input.
6. Loads existing responses on screen open (via `getDecisionResponses`).
7. Updates optimistically after successful POST (not waiting for WS).
8. Shows loading + error states per decision.

## Bridge poll command

```bash
glm-bridge poll-decisions \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id demo-session
```

**Output:**

```
→ GET http://localhost:3000/v1/bridge/sessions/demo-session/decision-responses
  bridge_id: local-dev
  session_id: demo-session
← 200 200

  1 response(s):
    ───────────────────────────────────────
    decisionId   : dec_demo
    responseId   : resp_724fb49e-...
    responseType : option_selected
    selectedOpt  : A
    status       : recorded
    createdAt    : 2026-07-06T17:55:28.691Z

✓ Poll complete. No commands were executed.
```

**Safety:** This command is read-only. It does NOT execute anything. It does NOT mutate local state. The Bridge would map responses to typed protocol operations on its side (Phase 8+).

## WebSocket updates

When a decision response is recorded, the API broadcasts a `decision_response` frame to all WS subscribers of that session:

```json
{
  "type": "decision_response",
  "sessionId": "...",
  "decisionId": "...",
  "response": {/* DecisionResponse */}
}
```

This is NOT an `AgentEvent` — decision responses are user actions, not agent events. The frame type is `decision_response`, separate from the `event` frame type used for AgentEvents.

## Smoke test

### A. Create a decision

```bash
# Start API
pnpm api:dev

# Emit a decision_required event
./target/release/glm-bridge emit-test-event \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id decision-demo \
  --event-type decision_required \
  --sequence 1

# Get the decisionId
curl http://localhost:3000/v1/sessions/decision-demo/events | jq '.events[0].payload.decisionId'
# → "dec_demo"
```

### B. Submit option response

```bash
curl -X POST http://localhost:3000/v1/sessions/decision-demo/decisions/dec_demo/responses \
  -H "Content-Type: application/json" \
  -d '{"responseType":"option_selected","selectedOptionId":"A"}'
# → 201 Created, returns the DecisionResponse

# Duplicate → 409
curl -X POST http://localhost:3000/v1/sessions/decision-demo/decisions/dec_demo/responses \
  -H "Content-Type: application/json" \
  -d '{"responseType":"option_selected","selectedOptionId":"B"}'
# → 409 response_already_recorded
```

### C. Bridge polls responses

```bash
./target/release/glm-bridge poll-decisions \
  --api-url http://localhost:3000 \
  --bridge-id local-dev \
  --session-id decision-demo
# → Prints the response. "✓ Poll complete. No commands were executed."
```

### D. Mobile flow

```bash
cd apps/mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

1. Open `decision-demo` session.
2. DecisionCard shows the decision with options A and B.
3. Tap option A → "Submit Option" button enables.
4. Tap "Submit Option" → card transitions to "DECISION RESOLVED" state.
5. The recorded response is shown with a green check.

## Known limitations

1. **One response per decision.** Once recorded, the response cannot be changed. A future phase may allow revocation + re-response.
2. **No automatic Bridge action.** The Bridge can poll responses but does not yet act on them automatically. Phase 8+ will wire the Bridge to translate responses into agent operations.
3. **No push notifications.** The user must have the app open to see decisions. Phase 7+ (future) adds FCM/APNs.
4. **In-process EventEmitter for realtime.** Single-instance only. Multi-instance API needs Redis Pub/Sub.
5. **`createdByDevice` is null.** Device identity (mobile device ID) is not yet tracked. Phase 10+ adds audit.
6. **No Flutter tests in CI.** Flutter SDK is not in the dev container. Run locally: `flutter analyze && flutter test`.

## What is intentionally NOT implemented

- **Decision revocation** — responses are immutable once recorded
- **Bridge auto-action** — the Bridge polls but does not act (Phase 8+)
- **Push notifications** — Phase 7+ future
- **Decision expiry / deadlines** — the `deadline` field exists in the protocol but is not enforced
- **Multi-response per decision** — one response per decision per session
- **Audit log** — `createdByDevice` is captured but not yet surfaced in an audit trail
