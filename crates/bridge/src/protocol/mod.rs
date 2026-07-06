//! Protocol mirror — keeps Rust types in sync with `packages/protocol`.
//!
//! Phase 2 status: hand-mirrored. A cross-test (Rust ↔ fixture JSON generated
//! from the TS package) lands in Phase 2.5 to catch drift.
//!
//! These types are not yet consumed by the Bridge runtime (Phase 3 will wire
//! them in). We allow dead_code for now so the type definitions remain
//! available as a reference during Phase 2/3 development.

#![allow(dead_code)]

use serde::{Deserialize, Serialize};

/// Schema version of the event payload. Mirrors `PROTOCOL_VERSION` in TS.
pub const PROTOCOL_VERSION: &str = "0.1.0";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventType {
    SessionStarted,
    SessionStatusChanged,
    CurrentActionChanged,
    PlanUpdated,
    CommandStarted,
    CommandCompleted,
    FileChanged,
    DecisionRequired,
    AgentMessage,
    SessionCompleted,
    SessionFailed,
    TestProgress,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentEventBase {
    pub event_id: String,
    pub sequence: u64,
    pub session_id: String,
    pub bridge_id: String,
    pub timestamp: String,
    pub protocol_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "eventType", content = "payload", rename_all = "snake_case")]
pub enum AgentEvent {
    #[serde(rename = "session_started")]
    SessionStarted,
    #[serde(rename = "session_status_changed")]
    SessionStatusChanged,
    #[serde(rename = "current_action_changed")]
    CurrentActionChanged,
    #[serde(rename = "plan_updated")]
    PlanUpdated,
    #[serde(rename = "command_started")]
    CommandStarted,
    #[serde(rename = "command_completed")]
    CommandCompleted,
    #[serde(rename = "file_changed")]
    FileChanged,
    #[serde(rename = "decision_required")]
    DecisionRequired,
    #[serde(rename = "agent_message")]
    AgentMessage,
    #[serde(rename = "session_completed")]
    SessionCompleted,
    #[serde(rename = "session_failed")]
    SessionFailed,
    #[serde(rename = "test_progress")]
    TestProgress,
}
