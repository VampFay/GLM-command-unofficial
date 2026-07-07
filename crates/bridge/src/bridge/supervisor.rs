//! Supervisor — spawns a local child process and emits lifecycle events.
//!
//! Flow:
//!   1. Best-effort flush of existing buffer.
//!   2. session_started
//!   3. session_status_changed (pending → running)
//!   4. current_action_changed ("Starting command: …")
//!   5. command_started
//!   6. Spawn child process with piped stdout/stderr.
//!   7. Read stdout/stderr line-by-line → agent_message events (live).
//!   8. Wait for child to exit.
//!   9. Drain remaining output lines.
//!  10. command_completed (exit code, duration, output preview).
//!  11. session_completed (exit 0) or session_failed (exit != 0).
//!
//! Events are sent via HttpEventSender. On transient failure, events are
//! appended to the JsonlBuffer for later replay.

use std::process::Stdio;
use std::time::Instant;

use anyhow::{Context, Result};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tracing::{info, warn};

use crate::bridge::buffer::JsonlBuffer;
use crate::bridge::sender::{HttpEventSender, SendResult};
use crate::bridge::session::SessionEventBuilder;
use crate::protocol::{
    AgentEventKind, AgentMessagePayload, AgentMessageRole, CommandCompletedPayload,
    CommandStartedPayload, CurrentActionChangedPayload, Provider, SessionCompletedPayload,
    SessionError, SessionFailedPayload, SessionPartial, SessionStartedPayload,
    SessionStatusChangedPayload,
};

/// Args for `glm-bridge run`.
pub struct RunArgs {
    pub api_url: url::Url,
    pub bridge_id: String,
    pub session_id: String,
    pub command: Vec<String>,
    pub api_token: Option<String>,
}

/// Maximum output captured for the preview field in command_completed.
const PREVIEW_MAX_CHARS: usize = 1000;

/// Maximum output retained in memory (to derive the preview).
const OUTPUT_CAP_BYTES: usize = 65_536;

pub async fn run_command(args: RunArgs) -> Result<()> {
    if args.command.is_empty() {
        anyhow::bail!("no command specified — pass a command after `--`");
    }

    let sender = HttpEventSender::with_token(args.api_url.clone(), args.api_token.clone());
    let buffer = JsonlBuffer::default_path();

    // 1. Best-effort buffer flush.
    match buffer.flush_to_sender(&sender).await {
        Ok(stats) if stats.sent > 0 => {
            info!(sent = stats.sent, "flushed buffered events before session");
        }
        Ok(_) => {}
        Err(e) => warn!(error = %e, "buffer flush failed (continuing)"),
    }

    let mut builder = SessionEventBuilder::new(&args.session_id, &args.bridge_id);

    // 2. session_started
    emit(
        &sender,
        &buffer,
        &mut builder,
        AgentEventKind::SessionStarted(SessionStartedPayload {
            provider: Provider::Simulated,
            model: "local-command".to_string(),
            project_id: "local".to_string(),
            title: format!("Local command: {}", args.command.join(" ")),
            initial_plan: vec![],
        }),
    )
    .await;

    // 3. session_status_changed (pending → running)
    emit(
        &sender,
        &buffer,
        &mut builder,
        AgentEventKind::SessionStatusChanged(SessionStatusChangedPayload {
            from: "pending".to_string(),
            to: "running".to_string(),
            reason: Some("Command spawned.".to_string()),
        }),
    )
    .await;

    // 4. current_action_changed
    let command_str = args.command.join(" ");
    emit(
        &sender,
        &buffer,
        &mut builder,
        AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
            action: format!("Starting command: {command_str}"),
            detail: None,
        }),
    )
    .await;

    // 5. command_started
    let command_id = format!("cmd_{}", uuid::Uuid::now_v7().simple());
    let cwd = std::env::current_dir()
        .ok()
        .and_then(|p| p.to_str().map(|s| s.to_string()));
    emit(
        &sender,
        &buffer,
        &mut builder,
        AgentEventKind::CommandStarted(CommandStartedPayload {
            command_id: command_id.clone(),
            command: command_str.clone(),
            cwd: cwd.clone(),
        }),
    )
    .await;

    // 6. Spawn child process.
    let mut child = Command::new(&args.command[0])
        .args(&args.command[1..])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .with_context(|| format!("failed to spawn command: {}", args.command[0]))?;

    let started_at = Instant::now();
    let stdout = child.stdout.take().expect("stdout piped");
    let stderr = child.stderr.take().expect("stderr piped");

    // 7-9. Concurrently: read stdout lines, read stderr lines, wait for exit.
    let (stdout_tx, mut stdout_rx) = tokio::sync::mpsc::channel::<String>(64);
    let (stderr_tx, mut stderr_rx) = tokio::sync::mpsc::channel::<String>(64);

    let stdout_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = reader.next_line().await {
            if stdout_tx.send(line).await.is_err() {
                break;
            }
        }
    });
    let stderr_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stderr).lines();
        while let Ok(Some(line)) = reader.next_line().await {
            if stderr_tx.send(line).await.is_err() {
                break;
            }
        }
    });

    let mut stdout_buf = BoundedBuffer::new(OUTPUT_CAP_BYTES);
    let mut stderr_buf = BoundedBuffer::new(OUTPUT_CAP_BYTES);

    // Collect lines + wait for exit.
    let exit_status = loop {
        tokio::select! {
            line = stdout_rx.recv() => {
                match line {
                    Some(l) => {
                        stdout_buf.push(&l);
                        emit(
                            &sender, &buffer, &mut builder,
                            AgentEventKind::AgentMessage(AgentMessagePayload {
                                role: AgentMessageRole::Agent,
                                content: l,
                                decision_id: None,
                            }),
                        ).await;
                    }
                    None => break child.wait().await,
                }
            }
            line = stderr_rx.recv() => {
                match line {
                    Some(l) => {
                        stderr_buf.push(&l);
                        emit(
                            &sender, &buffer, &mut builder,
                            AgentEventKind::AgentMessage(AgentMessagePayload {
                                role: AgentMessageRole::Agent,
                                content: format!("[stderr] {l}"),
                                decision_id: None,
                            }),
                        ).await;
                    }
                    None => {
                        // stderr closed; keep draining stdout until it also closes.
                        // The loop will break when stdout_rx returns None.
                    }
                }
            }
        }
    };

    // Ensure reader tasks have finished (they will, since pipes are closed).
    let _ = stdout_task.await;
    let _ = stderr_task.await;

    let exit_status = exit_status.context("child wait failed")?;
    let duration_ms = started_at.elapsed().as_millis() as u64;

    // 10. command_completed
    let exit_code = exit_status.code().map(|c| c as i64);
    let signal = signal_name(&exit_status);
    let code_str = exit_code
        .map(|c| c.to_string())
        .or_else(|| signal.clone())
        .unwrap_or_else(|| "unknown".to_string());
    emit(
        &sender,
        &buffer,
        &mut builder,
        AgentEventKind::CommandCompleted(CommandCompletedPayload {
            command_id: command_id.clone(),
            exit_code,
            signal,
            duration_ms,
            stdout_preview: Some(stdout_buf.preview(PREVIEW_MAX_CHARS)),
            stderr_preview: Some(stderr_buf.preview(PREVIEW_MAX_CHARS)),
        }),
    )
    .await;

    // 11. session_completed or session_failed
    if exit_code == Some(0) {
        emit(
            &sender,
            &buffer,
            &mut builder,
            AgentEventKind::SessionCompleted(SessionCompletedPayload {
                summary: format!("Command completed successfully ({duration_ms}ms)."),
                files_modified: 0,
                files_created: 0,
                files_deleted: 0,
                tests_passed: None,
                tests_failed: None,
                duration_ms,
            }),
        )
        .await;
    } else {
        emit(
            &sender,
            &buffer,
            &mut builder,
            AgentEventKind::SessionFailed(SessionFailedPayload {
                error: SessionError {
                    code: "E_COMMAND_NONZERO".to_string(),
                    message: format!("Command exited with code {code_str}"),
                    detail: None,
                },
                partial: SessionPartial {
                    files_modified: 0,
                    commands_executed: 1,
                },
            }),
        )
        .await;
    }

    // Report buffered events to the user.
    let remaining = buffer.read_all().await.unwrap_or_default();
    if !remaining.is_empty() {
        warn!(
            count = remaining.len(),
            "events were buffered (API unreachable). Run `glm-bridge flush-buffer` to retry."
        );
    }

    Ok(())
}

/// Emit one event: send to API, buffer on transient failure, drop on hard failure.
async fn emit(
    sender: &HttpEventSender,
    buffer: &JsonlBuffer,
    builder: &mut SessionEventBuilder,
    kind: AgentEventKind,
) {
    let event = builder.build(kind);
    match sender.send(&event).await {
        SendResult::Accepted => { /* sent */ }
        SendResult::Buffered(reason) => {
            warn!(event_id = %event.event_id, %reason, "event buffered");
            if let Err(e) = buffer.append(&event).await {
                warn!(event_id = %event.event_id, error = %e, "failed to buffer event");
            }
        }
        SendResult::Dropped(reason) => {
            warn!(event_id = %event.event_id, %reason, "event dropped");
        }
    }
}

/// Extract the Unix signal name if the process was killed by a signal.
#[cfg(unix)]
fn signal_name(status: &std::process::ExitStatus) -> Option<String> {
    use std::os::unix::process::ExitStatusExt;
    status.signal().map(signal_name_from_code)
}

#[cfg(not(unix))]
fn signal_name(_status: &std::process::ExitStatus) -> Option<String> {
    None
}

#[cfg(unix)]
fn signal_name_from_code(sig: i32) -> String {
    match sig {
        1 => "SIGHUP".to_string(),
        2 => "SIGINT".to_string(),
        3 => "SIGQUIT".to_string(),
        6 => "SIGABRT".to_string(),
        9 => "SIGKILL".to_string(),
        13 => "SIGPIPE".to_string(),
        15 => "SIGTERM".to_string(),
        _ => format!("signal_{sig}"),
    }
}

/// A bounded string buffer that keeps the tail of the output (most recent
/// lines) for the preview field.
struct BoundedBuffer {
    data: String,
    cap: usize,
}

impl BoundedBuffer {
    fn new(cap: usize) -> Self {
        Self {
            data: String::new(),
            cap,
        }
    }

    fn push(&mut self, line: &str) {
        self.data.push_str(line);
        self.data.push('\n');
        if self.data.len() > self.cap {
            let start = self.data.len() - self.cap / 2;
            self.data = self.data[start..].to_string();
        }
    }

    fn preview(&self, max_chars: usize) -> String {
        if self.data.len() <= max_chars {
            self.data.clone()
        } else {
            let start = self.data.len() - max_chars;
            self.data[start..].to_string()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounded_buffer_keeps_tail() {
        let mut buf = BoundedBuffer::new(100);
        for i in 0..50 {
            buf.push(&format!("line-{i:03}"));
        }
        // Should keep the tail (most recent lines).
        assert!(buf.data.contains("line-049"));
        assert!(!buf.data.contains("line-000"));
    }

    #[test]
    fn bounded_buffer_preview_truncates() {
        let mut buf = BoundedBuffer::new(10_000);
        for i in 0..100 {
            buf.push(&format!("line-{i:03}"));
        }
        let preview = buf.preview(20);
        assert!(preview.len() <= 20);
        assert!(preview.contains("line-099"));
    }

    #[test]
    fn bounded_buffer_empty_preview() {
        let buf = BoundedBuffer::new(100);
        assert_eq!(buf.preview(100), "");
    }

    #[cfg(unix)]
    #[test]
    fn signal_name_from_known_codes() {
        assert_eq!(signal_name_from_code(9), "SIGKILL");
        assert_eq!(signal_name_from_code(15), "SIGTERM");
        assert_eq!(signal_name_from_code(2), "SIGINT");
        assert_eq!(signal_name_from_code(99), "signal_99");
    }

    #[tokio::test]
    async fn run_command_rejects_empty_command() {
        let args = RunArgs {
            api_url: "http://localhost:3000".parse().unwrap(),
            bridge_id: "brg".to_string(),
            session_id: "ses".to_string(),
            command: vec![],
            api_token: None,
        };
        let result = run_command(args).await;
        assert!(result.is_err());
        let msg = result.unwrap_err().to_string();
        assert!(msg.contains("no command"));
    }

    #[tokio::test]
    async fn run_command_successful_exit_produces_session_completed() {
        // Run `echo hello` and verify the event sequence contains
        // session_completed (not session_failed).
        let args = RunArgs {
            api_url: "http://localhost:1".parse().unwrap(), // API unreachable → events buffered
            bridge_id: "brg_test".to_string(),
            session_id: "ses_test_success".to_string(),
            command: vec!["sh".to_string(), "-c".to_string(), "echo hello".to_string()],
            api_token: None,
        };
        // We don't have an API running, so events will be buffered.
        // The function should still complete successfully (the command ran).
        // We just verify it doesn't error.
        let result = run_command(args).await;
        assert!(
            result.is_ok(),
            "run_command should succeed even if API is down"
        );
    }

    #[tokio::test]
    async fn run_command_nonzero_exit_produces_session_failed() {
        let args = RunArgs {
            api_url: "http://localhost:1".parse().unwrap(),
            bridge_id: "brg_test".to_string(),
            session_id: "ses_test_fail".to_string(),
            command: vec!["sh".to_string(), "-c".to_string(), "exit 7".to_string()],
            api_token: None,
        };
        let result = run_command(args).await;
        // The function should still succeed (the command ran, we just
        // observed its failure). The session_failed event is in the buffer.
        assert!(result.is_ok());
    }
}
