//! Bridge runtime modules.
//!
//! - `session`: SessionEventBuilder — owns sequence numbers + eventIds.
//! - `sender`: HttpEventSender — POSTs events to the API with bounded retry.
//! - `buffer`: JsonlBuffer — local JSONL buffer for unsent events.
//! - `supervisor`: run_command — spawns + supervises a local child process.
//! - `daemon`: run_daemon — simple long-running daemon (Phase 3 placeholder).
//! - `decisions`: poll_decisions — read-only fetch of decision responses.

pub mod buffer;
pub mod daemon;
pub mod decisions;
pub mod sender;
pub mod session;
pub mod supervisor;

// Re-export the existing emit_test_event + EmitEventType for the CLI.
pub use sender::HttpEventSender;
pub use session::SessionEventBuilder;

use anyhow::{Context, Result};
use chrono::Utc;
use tracing::{info, warn};
use url::Url;

use crate::protocol::{
    AgentEvent, AgentEventKind, AgentMessagePayload, AgentMessageRole, CommandCompletedPayload,
    CommandStartedPayload, CurrentActionChangedPayload, DecisionAttachment, DecisionAttachmentKind,
    DecisionKind, DecisionOption, DecisionPriority, DecisionRequiredPayload, FileChangeKind,
    FileChangedPayload, PlanStep, PlanStepStatus, PlanUpdatedPayload, Provider,
    SessionCompletedPayload, SessionFailedPayload, SessionPartial, SessionStartedPayload,
    SessionStatusChangedPayload, TestProgressPayload, PROTOCOL_VERSION,
};

pub struct StartArgs {
    pub api_base_url: Url,
    pub device_name: String,
    pub token: Option<String>,
    pub dev_mode: bool,
}

pub struct EmitTestEventArgs {
    pub api_url: Url,
    pub session_id: String,
    pub bridge_id: String,
    pub event_type: EmitEventType,
    pub sequence: u64,
    pub api_token: Option<String>,
}

/// All 12 AgentEvent types the bridge can emit for testing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EmitEventType {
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

impl EmitEventType {
    pub fn tag(&self) -> &'static str {
        match self {
            Self::SessionStarted => "session_started",
            Self::SessionStatusChanged => "session_status_changed",
            Self::CurrentActionChanged => "current_action_changed",
            Self::PlanUpdated => "plan_updated",
            Self::CommandStarted => "command_started",
            Self::CommandCompleted => "command_completed",
            Self::FileChanged => "file_changed",
            Self::DecisionRequired => "decision_required",
            Self::AgentMessage => "agent_message",
            Self::SessionCompleted => "session_completed",
            Self::SessionFailed => "session_failed",
            Self::TestProgress => "test_progress",
        }
    }

    pub fn from_tag(tag: &str) -> Option<Self> {
        Some(match tag {
            "session_started" => Self::SessionStarted,
            "session_status_changed" => Self::SessionStatusChanged,
            "current_action_changed" => Self::CurrentActionChanged,
            "plan_updated" => Self::PlanUpdated,
            "command_started" => Self::CommandStarted,
            "command_completed" => Self::CommandCompleted,
            "file_changed" => Self::FileChanged,
            "decision_required" => Self::DecisionRequired,
            "agent_message" => Self::AgentMessage,
            "session_completed" => Self::SessionCompleted,
            "session_failed" => Self::SessionFailed,
            "test_progress" => Self::TestProgress,
            _ => return None,
        })
    }
}

// ─── Tracing ─────────────────────────────────────────────────

fn build_tracing(log_level: &str) -> tracing_subscriber::EnvFilter {
    tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new(format!("info,{log_level}")))
}

pub fn init_tracing(log_level: &str) {
    let filter = build_tracing(log_level);
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .with_thread_ids(false)
        .with_file(false)
        .with_line_number(false)
        .init();
}

// ─── Legacy stubs (kept for backward compat) ─────────────────

pub async fn run(args: StartArgs) -> Result<()> {
    info!(target: "glm-bridge", version = env!("CARGO_PKG_VERSION"), "starting");
    info!(target: "glm-bridge", api = %args.api_base_url, device = %args.device_name, dev = args.dev_mode, "config");
    if args.token.is_none() {
        info!(target: "glm-bridge", "no bridge token provided — Phase 3 will implement interactive registration");
    } else {
        info!(target: "glm-bridge", "bridge token present (len={})", args.token.as_ref().map(|t| t.len()).unwrap_or(0));
    }
    info!(target: "glm-bridge", "Phase 3 stub — use `glm-bridge daemon` for the new daemon, or `glm-bridge run` to supervise a command");
    tokio::signal::ctrl_c().await?;
    info!(target: "glm-bridge", "received Ctrl-C, exiting");
    Ok(())
}

pub fn print_status() -> Result<()> {
    println!("Bridge status: use `glm-bridge daemon` for the daemon, `glm-bridge run` to supervise a command.");
    Ok(())
}

pub fn print_sessions() -> Result<()> {
    println!("No active sessions. Use `glm-bridge run` to start one.");
    Ok(())
}

// ─── Emit test event ─────────────────────────────────────────

pub async fn emit_test_event(args: EmitTestEventArgs) -> Result<()> {
    let event = build_test_event(
        &args.session_id,
        &args.bridge_id,
        args.sequence,
        args.event_type,
    );
    let endpoint = args
        .api_url
        .join("/v1/bridge/events")
        .with_context(|| format!("failed to construct ingestion URL from {}", args.api_url))?;

    info!(target: "glm-bridge", endpoint = %endpoint, event_id = %event.event_id, "emitting test event");
    println!(
        "→ POST {}  (eventType={}, sequence={}, eventId={})",
        endpoint,
        event.event_type(),
        event.sequence,
        event.event_id
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()?;

    let mut req = client.post(endpoint.as_str()).json(&event);
    if let Some(ref token) = args.api_token {
        req = req.header("Authorization", format!("Bearer {token}"));
    }
    let resp = req
        .send()
        .await
        .with_context(|| format!("failed to POST event to {endpoint}"))?;

    let status = resp.status();
    let body = resp
        .text()
        .await
        .unwrap_or_else(|e| format!("<no body: {e}>"));
    println!("← {} {}", status.as_u16(), status.as_str());

    if !status.is_success() {
        if status.as_u16() == 409 {
            println!("  (event already ingested — idempotent)");
        }
        warn!(target: "glm-bridge", status = %status, body = %body, "non-2xx response");
        anyhow::bail!("API returned non-success status {status}");
    }
    println!("  body: {body}");
    Ok(())
}

fn build_test_event(
    session_id: &str,
    bridge_id: &str,
    sequence: u64,
    event_type: EmitEventType,
) -> AgentEvent {
    let event_id = format!("evt_{}", uuid::Uuid::now_v7().simple());
    let timestamp = Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

    let kind = match event_type {
        EmitEventType::SessionStarted => AgentEventKind::SessionStarted(SessionStartedPayload {
            provider: Provider::Simulated,
            model: "glm-4.6".to_string(),
            project_id: "proj_demo".to_string(),
            title: "Phase 2 protocol lockdown".to_string(),
            initial_plan: vec![
                "emit test event".to_string(),
                "ingest on API".to_string(),
                "stream to mobile".to_string(),
            ],
        }),
        EmitEventType::SessionStatusChanged => {
            AgentEventKind::SessionStatusChanged(SessionStatusChangedPayload {
                from: "pending".to_string(),
                to: "running".to_string(),
                reason: Some("Agent began processing.".to_string()),
            })
        }
        EmitEventType::CurrentActionChanged => {
            AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
                action: "Reading src/auth/guard.rs".to_string(),
                detail: Some("Inspecting token validation.".to_string()),
            })
        }
        EmitEventType::PlanUpdated => AgentEventKind::PlanUpdated(PlanUpdatedPayload {
            steps: vec![
                PlanStep {
                    label: "Inspect repository".to_string(),
                    status: PlanStepStatus::Completed,
                },
                PlanStep {
                    label: "Apply fix".to_string(),
                    status: PlanStepStatus::Active,
                },
                PlanStep {
                    label: "Run tests".to_string(),
                    status: PlanStepStatus::Pending,
                },
            ],
        }),
        EmitEventType::CommandStarted => AgentEventKind::CommandStarted(CommandStartedPayload {
            command_id: "cmd_demo".to_string(),
            command: "cargo test --workspace".to_string(),
            cwd: Some("projects/lazarus".to_string()),
        }),
        EmitEventType::CommandCompleted => {
            AgentEventKind::CommandCompleted(CommandCompletedPayload {
                command_id: "cmd_demo".to_string(),
                exit_code: Some(0),
                signal: None,
                duration_ms: 15234,
                stdout_preview: Some("test result: ok. 428 passed.".to_string()),
                stderr_preview: None,
            })
        }
        EmitEventType::FileChanged => AgentEventKind::FileChanged(FileChangedPayload {
            file_path: "src/auth/guard.rs".to_string(),
            change_kind: FileChangeKind::Modified,
            lines_added: Some(47),
            lines_removed: Some(21),
            diff_id: Some("diff_demo".to_string()),
        }),
        EmitEventType::DecisionRequired => {
            AgentEventKind::DecisionRequired(DecisionRequiredPayload {
                decision_id: "dec_demo".to_string(),
                kind: DecisionKind::ArchitectureDecision,
                priority: DecisionPriority::High,
                title: "Breaking API change required".to_string(),
                summary: "Refactor requires changing validate_token signature.".to_string(),
                options: vec![
                    DecisionOption {
                        id: "A".to_string(),
                        label: "Approve API change".to_string(),
                        description: Some("Modify all 17 call sites.".to_string()),
                        recommended: true,
                    },
                    DecisionOption {
                        id: "B".to_string(),
                        label: "Preserve current API".to_string(),
                        description: Some("Add compatibility layer.".to_string()),
                        recommended: false,
                    },
                ],
                attachments: vec![DecisionAttachment {
                    kind: DecisionAttachmentKind::Diff,
                    id: "diff_demo".to_string(),
                }],
                deadline: None,
            })
        }
        EmitEventType::AgentMessage => AgentEventKind::AgentMessage(AgentMessagePayload {
            role: AgentMessageRole::Agent,
            content: "Refactoring AuthGuard. Will run tests next.".to_string(),
            decision_id: None,
        }),
        EmitEventType::SessionCompleted => {
            AgentEventKind::SessionCompleted(SessionCompletedPayload {
                summary: "Authentication architecture refactored.".to_string(),
                files_modified: 37,
                files_created: 3,
                files_deleted: 0,
                tests_passed: Some(428),
                tests_failed: Some(0),
                duration_ms: 60000,
            })
        }
        EmitEventType::SessionFailed => AgentEventKind::SessionFailed(SessionFailedPayload {
            error: crate::protocol::SessionError {
                code: "E_KERNEL_COMPAT".to_string(),
                message: "Agent encountered a kernel compatibility issue.".to_string(),
                detail: Some("eBPF loader requires kernel >= 5.10.".to_string()),
            },
            partial: SessionPartial {
                files_modified: 2,
                commands_executed: 14,
            },
        }),
        EmitEventType::TestProgress => AgentEventKind::TestProgress(TestProgressPayload {
            runner: "cargo".to_string(),
            passed: 320,
            failed: 2,
            skipped: 4,
            total: 326,
            current: Some("verify_merkle_commitment".to_string()),
        }),
    };

    AgentEvent {
        event_id,
        sequence,
        session_id: session_id.to_string(),
        bridge_id: bridge_id.to_string(),
        timestamp,
        protocol_version: PROTOCOL_VERSION.to_string(),
        kind,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_event_type_round_trips_through_json() {
        let all = [
            EmitEventType::SessionStarted,
            EmitEventType::SessionStatusChanged,
            EmitEventType::CurrentActionChanged,
            EmitEventType::PlanUpdated,
            EmitEventType::CommandStarted,
            EmitEventType::CommandCompleted,
            EmitEventType::FileChanged,
            EmitEventType::DecisionRequired,
            EmitEventType::AgentMessage,
            EmitEventType::SessionCompleted,
            EmitEventType::SessionFailed,
            EmitEventType::TestProgress,
        ];

        for et in all {
            let event = build_test_event("ses_test", "brg_test", 1, et);
            assert_eq!(event.event_type(), et.tag(), "tag mismatch for {et:?}");
            let json = serde_json::to_string(&event).unwrap();
            let reparsed: AgentEvent = serde_json::from_str(&json).unwrap();
            assert_eq!(reparsed.event_type(), et.tag());
        }
    }

    #[test]
    fn from_tag_round_trip() {
        for et in [
            EmitEventType::SessionStarted,
            EmitEventType::SessionStatusChanged,
            EmitEventType::CurrentActionChanged,
            EmitEventType::PlanUpdated,
            EmitEventType::CommandStarted,
            EmitEventType::CommandCompleted,
            EmitEventType::FileChanged,
            EmitEventType::DecisionRequired,
            EmitEventType::AgentMessage,
            EmitEventType::SessionCompleted,
            EmitEventType::SessionFailed,
            EmitEventType::TestProgress,
        ] {
            assert_eq!(EmitEventType::from_tag(et.tag()), Some(et));
        }
        assert_eq!(EmitEventType::from_tag("nonsense"), None);
    }
}
