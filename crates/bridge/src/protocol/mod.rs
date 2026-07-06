//! Protocol mirror — keeps Rust types in sync with `packages/protocol`.
//!
//! The serialized JSON uses camelCase field names and the same envelope shape
//! as the TS package: `{ eventId, sequence, sessionId, bridgeId, timestamp,
//! protocolVersion, eventType, payload }`. The payload is discriminated by
//! `eventType`.
//!
//! All 12 event types from the TS protocol are mirrored here. Cross-language
//! round-trip fixtures live in tests/protocol.rs.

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
pub struct SessionStatusChangedPayload {
    pub from: String,
    pub to: String,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrentActionChangedPayload {
    pub action: String,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlanStepStatus {
    Pending,
    Active,
    Completed,
    Skipped,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanStep {
    pub label: String,
    pub status: PlanStepStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanUpdatedPayload {
    pub steps: Vec<PlanStep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandStartedPayload {
    pub command_id: String,
    pub command: String,
    pub cwd: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandCompletedPayload {
    pub command_id: String,
    pub exit_code: Option<i64>,
    pub signal: Option<String>,
    pub duration_ms: u64,
    pub stdout_preview: Option<String>,
    pub stderr_preview: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FileChangeKind {
    Read,
    Modified,
    Created,
    Deleted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChangedPayload {
    pub file_path: String,
    pub change_kind: FileChangeKind,
    pub lines_added: Option<u64>,
    pub lines_removed: Option<u64>,
    pub diff_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DecisionKind {
    BinaryApproval,
    MultipleChoice,
    FreeText,
    FileReview,
    DiffReview,
    CommandApproval,
    ArchitectureDecision,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DecisionPriority {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionOption {
    pub id: String,
    pub label: String,
    pub description: Option<String>,
    pub recommended: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DecisionAttachmentKind {
    File,
    Diff,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionAttachment {
    pub kind: DecisionAttachmentKind,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecisionRequiredPayload {
    pub decision_id: String,
    pub kind: DecisionKind,
    pub priority: DecisionPriority,
    pub title: String,
    pub summary: String,
    pub options: Vec<DecisionOption>,
    pub attachments: Vec<DecisionAttachment>,
    pub deadline: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentMessageRole {
    Agent,
    User,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentMessagePayload {
    pub role: AgentMessageRole,
    pub content: String,
    pub decision_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionCompletedPayload {
    pub summary: String,
    pub files_modified: u64,
    pub files_created: u64,
    pub files_deleted: u64,
    pub tests_passed: Option<u64>,
    pub tests_failed: Option<u64>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionError {
    pub code: String,
    pub message: String,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPartial {
    pub files_modified: u64,
    pub commands_executed: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionFailedPayload {
    pub error: SessionError,
    pub partial: SessionPartial,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestProgressPayload {
    pub runner: String,
    pub passed: u64,
    pub failed: u64,
    pub skipped: u64,
    pub total: u64,
    pub current: Option<String>,
}

// ─── Event kind (discriminated by eventType) ────────────────

/// The typed, payload-bearing variant of an event. Combined with
/// `AgentEventBase` via `#[serde(flatten)]` to produce the full envelope.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "eventType", content = "payload", rename_all = "snake_case")]
pub enum AgentEventKind {
    #[serde(rename = "session_started")]
    SessionStarted(SessionStartedPayload),
    #[serde(rename = "session_status_changed")]
    SessionStatusChanged(SessionStatusChangedPayload),
    #[serde(rename = "current_action_changed")]
    CurrentActionChanged(CurrentActionChangedPayload),
    #[serde(rename = "plan_updated")]
    PlanUpdated(PlanUpdatedPayload),
    #[serde(rename = "command_started")]
    CommandStarted(CommandStartedPayload),
    #[serde(rename = "command_completed")]
    CommandCompleted(CommandCompletedPayload),
    #[serde(rename = "file_changed")]
    FileChanged(FileChangedPayload),
    #[serde(rename = "decision_required")]
    DecisionRequired(DecisionRequiredPayload),
    #[serde(rename = "agent_message")]
    AgentMessage(AgentMessagePayload),
    #[serde(rename = "session_completed")]
    SessionCompleted(SessionCompletedPayload),
    #[serde(rename = "session_failed")]
    SessionFailed(SessionFailedPayload),
    #[serde(rename = "test_progress")]
    TestProgress(TestProgressPayload),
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
            AgentEventKind::SessionStatusChanged(_) => "session_status_changed",
            AgentEventKind::CurrentActionChanged(_) => "current_action_changed",
            AgentEventKind::PlanUpdated(_) => "plan_updated",
            AgentEventKind::CommandStarted(_) => "command_started",
            AgentEventKind::CommandCompleted(_) => "command_completed",
            AgentEventKind::FileChanged(_) => "file_changed",
            AgentEventKind::DecisionRequired(_) => "decision_required",
            AgentEventKind::AgentMessage(_) => "agent_message",
            AgentEventKind::SessionCompleted(_) => "session_completed",
            AgentEventKind::SessionFailed(_) => "session_failed",
            AgentEventKind::TestProgress(_) => "test_progress",
        }
    }
}
