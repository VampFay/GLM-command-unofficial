//! Bridge runtime.
//!
//! - `run`: Phase 3 daemon stub (waits for Ctrl-C).
//! - `emit_test_event`: Phase 0.5 hello slice — POST a single test event
//!   to the API's ingestion endpoint.

use anyhow::{Context, Result};
use chrono::Utc;
use tracing::{info, warn};
use url::Url;

use crate::protocol::{
    AgentEvent, AgentEventKind, CurrentActionChangedPayload, Provider, PROTOCOL_VERSION,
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
}

#[derive(Debug, Clone, Copy)]
pub enum EmitEventType {
    SessionStarted,
    CurrentActionChanged,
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

// ─── Daemon (Phase 3 stub) ───────────────────────────────────

pub async fn run(args: StartArgs) -> Result<()> {
    info!(target: "glm-bridge", version = env!("CARGO_PKG_VERSION"), "starting");
    info!(target: "glm-bridge", api = %args.api_base_url, device = %args.device_name, dev = args.dev_mode, "config");
    if args.token.is_none() {
        info!(target: "glm-bridge", "no bridge token provided — Phase 3 will implement interactive registration");
    } else {
        info!(target: "glm-bridge", "bridge token present (len={})", args.token.as_ref().map(|t| t.len()).unwrap_or(0));
    }
    info!(target: "glm-bridge", "Phase 3 stub — daemon would now connect to /ws/bridge and supervise agent processes");
    tokio::signal::ctrl_c().await?;
    info!(target: "glm-bridge", "received Ctrl-C, exiting");
    Ok(())
}

pub fn print_status() -> Result<()> {
    println!("Bridge status: not implemented (Phase 3)");
    println!("See docs/ARCHITECTURE.md for the runtime design.");
    Ok(())
}

pub fn print_sessions() -> Result<()> {
    println!("No active sessions (Phase 3).");
    Ok(())
}

// ─── Emit test event (Phase 0.5) ─────────────────────────────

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

    let resp = client
        .post(endpoint.as_str())
        .json(&event)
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

/// Construct a test event for the hello slice.
fn build_test_event(
    session_id: &str,
    bridge_id: &str,
    sequence: u64,
    event_type: EmitEventType,
) -> AgentEvent {
    let event_id = format!("evt_{}", uuid::Uuid::now_v7().simple());
    let timestamp = Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

    let kind = match event_type {
        EmitEventType::SessionStarted => {
            AgentEventKind::SessionStarted(crate::protocol::SessionStartedPayload {
                provider: Provider::Simulated,
                model: "glm-4.6".to_string(),
                project_id: "proj_demo".to_string(),
                title: "Phase 0.5 hello slice".to_string(),
                initial_plan: vec![
                    "emit test event".to_string(),
                    "ingest on API".to_string(),
                    "stream to mobile".to_string(),
                ],
            })
        }
        EmitEventType::CurrentActionChanged => {
            AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
                action: "Running cargo test".to_string(),
                detail: Some("Phase 0.5 slice verification".to_string()),
            })
        }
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
    fn build_test_event_session_started_has_expected_shape() {
        let event = build_test_event("ses_demo", "brg_demo", 1, EmitEventType::SessionStarted);
        assert_eq!(event.session_id, "ses_demo");
        assert_eq!(event.bridge_id, "brg_demo");
        assert_eq!(event.sequence, 1);
        assert_eq!(event.protocol_version, PROTOCOL_VERSION);
        assert!(event.event_id.starts_with("evt_"));
        assert!(!event.timestamp.is_empty());
        assert!(matches!(event.kind, AgentEventKind::SessionStarted(_)));
    }

    #[test]
    fn build_test_event_current_action_changed_has_expected_shape() {
        let event = build_test_event(
            "ses_demo",
            "brg_demo",
            2,
            EmitEventType::CurrentActionChanged,
        );
        assert_eq!(event.event_type(), "current_action_changed");
        assert!(matches!(
            event.kind,
            AgentEventKind::CurrentActionChanged(_)
        ));
    }

    #[test]
    fn build_test_event_serializes_through_json() {
        let event = build_test_event("ses_demo", "brg_demo", 1, EmitEventType::SessionStarted);
        let json = serde_json::to_string(&event).unwrap();
        let parsed: AgentEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.session_id, "ses_demo");
        assert_eq!(parsed.event_type(), "session_started");
    }
}
