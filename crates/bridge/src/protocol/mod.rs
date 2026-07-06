//! Protocol mirror — keeps Rust types in sync with `packages/protocol`.
//!
//! The serialized JSON uses camelCase field names and the same envelope shape
//! as the TS package: `{ eventId, sequence, sessionId, bridgeId, timestamp,
//! protocolVersion, eventType, payload }`. The payload is discriminated by
//! `eventType`.
//!
//! Cross-language round-trip fixtures live in tests/protocol.rs.

use serde::{Deserialize, Serialize};

/// Schema version of the event payload. Mirrors `PROTOCOL_VERSION` in TS.
pub const PROTOCOL_VERSION: &str = "0.1.0";

/// Provider discriminator. Mirrors `Provider` in TS.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    Zai,
    Simulated,
}

// ─── Payloads ────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStartedPayload {
    pub provider: Provider,
    pub model: String,
    pub project_id: String,
    pub title: String,
    pub initial_plan: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrentActionChangedPayload {
    pub action: String,
    pub detail: Option<String>,
}

/// The typed, payload-bearing variant of an event. Combined with
/// `AgentEventBase` via `#[serde(flatten)]` to produce the full envelope.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "eventType", content = "payload", rename_all = "snake_case")]
pub enum AgentEventKind {
    #[serde(rename = "session_started")]
    SessionStarted(SessionStartedPayload),
    #[serde(rename = "current_action_changed")]
    CurrentActionChanged(CurrentActionChangedPayload),
}

// ─── Envelope ────────────────────────────────────────────────

/// Full event envelope. Serializes to the same JSON shape as the TS
/// `AgentEvent` type.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentEvent {
    pub event_id: String,
    pub sequence: u64,
    pub session_id: String,
    pub bridge_id: String,
    pub timestamp: String,
    pub protocol_version: String,
    /// Flattened `eventType` + `payload` from the kind enum.
    #[serde(flatten)]
    pub kind: AgentEventKind,
}

impl AgentEvent {
    /// Returns the eventType tag (e.g. `"session_started"`).
    pub fn event_type(&self) -> &'static str {
        match self.kind {
            AgentEventKind::SessionStarted(_) => "session_started",
            AgentEventKind::CurrentActionChanged(_) => "current_action_changed",
        }
    }
}
