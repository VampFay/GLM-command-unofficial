//! JsonlBuffer — append-only JSON Lines buffer for unsent events.
//!
//! Stores events that couldn't be sent to the API (network down, server
//! error). Survives process restart. One JSON event per line.
//!
//! Operations:
//!   - `append(event)`: append one event to the file.
//!   - `read_all()`: read all valid events (skips malformed lines with a warning).
//!   - `rewrite(events)`: atomically rewrite the file with only these events.
//!   - `flush_to_sender(sender)`: send all buffered events, remove successful ones.
//!
//! Malformed lines are skipped on read (not destroyed). On rewrite, skipped
//! lines are effectively removed (only the provided events are written back).

use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use tokio::fs;
use tokio::io::AsyncWriteExt;
use tracing::{debug, warn};

use crate::bridge::sender::{HttpEventSender, SendResult};
use crate::protocol::AgentEvent;

const DEFAULT_BUFFER_DIR: &str = ".glm-command";
const DEFAULT_BUFFER_FILE: &str = "bridge-buffer.jsonl";

pub struct JsonlBuffer {
    path: PathBuf,
}

impl JsonlBuffer {
    /// Use the default path: `.glm-command/bridge-buffer.jsonl` in CWD.
    pub fn default_path() -> Self {
        Self::new(PathBuf::from(DEFAULT_BUFFER_DIR).join(DEFAULT_BUFFER_FILE))
    }

    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Append one event to the buffer file. Creates parent dirs if needed.
    pub async fn append(&self, event: &AgentEvent) -> Result<()> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)
                .await
                .context("create buffer dir")?;
        }
        let line = serde_json::to_string(event).context("serialize event")?;
        let mut file = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.path)
            .await
            .context("open buffer for append")?;
        file.write_all(line.as_bytes()).await?;
        file.write_all(b"\n").await?;
        file.flush().await?;
        debug!(event_id = %event.event_id, "event appended to buffer");
        Ok(())
    }

    /// Read all valid events from the buffer. Malformed lines are skipped
    /// with a warning — they do NOT cause an error.
    pub async fn read_all(&self) -> Result<Vec<AgentEvent>> {
        let content = match fs::read_to_string(&self.path).await {
            Ok(c) => c,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                return Ok(Vec::new());
            }
            Err(e) => return Err(e).context("read buffer"),
        };
        let mut events = Vec::new();
        for (line_num, line) in content.lines().enumerate() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            match serde_json::from_str::<AgentEvent>(line) {
                Ok(e) => events.push(e),
                Err(e) => {
                    warn!(
                        line = line_num + 1,
                        error = %e,
                        "skipping malformed buffer line"
                    );
                }
            }
        }
        Ok(events)
    }

    /// Atomically rewrite the buffer with only the given events.
    /// Uses a temp file + rename for atomicity.
    pub async fn rewrite(&self, events: &[AgentEvent]) -> Result<()> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).await?;
        }
        let tmp_path = self.path.with_extension("jsonl.tmp");
        {
            let mut file = fs::File::create(&tmp_path)
                .await
                .context("create temp file")?;
            for event in events {
                let line = serde_json::to_string(event)?;
                file.write_all(line.as_bytes()).await?;
                file.write_all(b"\n").await?;
            }
            file.flush().await?;
        }
        fs::rename(&tmp_path, &self.path)
            .await
            .context("rename temp to buffer")?;
        Ok(())
    }

    /// Send all buffered events to the API via the sender. Removes
    /// successfully-sent events from the buffer. Stops on first transient
    /// failure (to preserve order — later events can't skip ahead of a
    /// failed one without triggering sequence regression on the API side).
    ///
    /// Returns the number of events successfully sent and the number
    /// dropped (stale/malformed).
    pub async fn flush_to_sender(&self, sender: &HttpEventSender) -> Result<FlushStats> {
        let events = self.read_all().await?;
        if events.is_empty() {
            return Ok(FlushStats::default());
        }

        let total = events.len();
        let mut sent = 0u64;
        let mut dropped = 0u64;
        let mut remaining: Vec<AgentEvent> = Vec::new();
        let mut stopped = false;

        for event in events {
            if stopped {
                remaining.push(event);
                continue;
            }
            match sender.send(&event).await {
                SendResult::Accepted => {
                    sent += 1;
                }
                SendResult::Dropped(reason) => {
                    warn!(event_id = %event.event_id, %reason, "dropping buffered event");
                    dropped += 1;
                }
                SendResult::Buffered(reason) => {
                    warn!(
                        event_id = %event.event_id,
                        %reason, "transient failure — keeping event in buffer, stopping flush"
                    );
                    remaining.push(event);
                    stopped = true;
                }
            }
        }

        self.rewrite(&remaining).await?;
        debug!(
            total,
            sent,
            dropped,
            remaining = remaining.len(),
            "buffer flush complete"
        );
        Ok(FlushStats {
            total: total as u64,
            sent,
            dropped,
            remaining: remaining.len() as u64,
        })
    }
}

#[derive(Debug, Default, Clone, Copy)]
pub struct FlushStats {
    pub total: u64,
    pub sent: u64,
    pub dropped: u64,
    pub remaining: u64,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{AgentEventKind, CurrentActionChangedPayload, PROTOCOL_VERSION};

    fn make_event(seq: u64, event_id: &str) -> AgentEvent {
        AgentEvent {
            event_id: event_id.to_string(),
            sequence: seq,
            session_id: "ses_test".to_string(),
            bridge_id: "brg_test".to_string(),
            timestamp: "2026-01-01T00:00:00.000Z".to_string(),
            protocol_version: PROTOCOL_VERSION.to_string(),
            kind: AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
                action: format!("action-{seq}"),
                detail: None,
            }),
        }
    }

    /// Use a temp dir for test buffers.
    fn temp_buffer() -> (JsonlBuffer, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test-buffer.jsonl");
        (JsonlBuffer::new(path), dir)
    }

    #[tokio::test]
    async fn append_and_read_all() {
        let (buf, _dir) = temp_buffer();
        buf.append(&make_event(1, "evt_1")).await.unwrap();
        buf.append(&make_event(2, "evt_2")).await.unwrap();
        let events = buf.read_all().await.unwrap();
        assert_eq!(events.len(), 2);
        assert_eq!(events[0].event_id, "evt_1");
        assert_eq!(events[1].event_id, "evt_2");
    }

    #[tokio::test]
    async fn read_all_returns_empty_when_file_missing() {
        let (buf, _dir) = temp_buffer();
        let events = buf.read_all().await.unwrap();
        assert!(events.is_empty());
    }

    #[tokio::test]
    async fn read_all_preserves_order() {
        let (buf, _dir) = temp_buffer();
        for i in 1..=10 {
            buf.append(&make_event(i, &format!("evt_{i}")))
                .await
                .unwrap();
        }
        let events = buf.read_all().await.unwrap();
        let seqs: Vec<u64> = events.iter().map(|e| e.sequence).collect();
        assert_eq!(seqs, vec![1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }

    #[tokio::test]
    async fn rewrite_removes_specified_events() {
        let (buf, _dir) = temp_buffer();
        buf.append(&make_event(1, "evt_1")).await.unwrap();
        buf.append(&make_event(2, "evt_2")).await.unwrap();
        buf.append(&make_event(3, "evt_3")).await.unwrap();

        // Rewrite with only evt_2 remaining.
        buf.rewrite(&[make_event(2, "evt_2")]).await.unwrap();

        let events = buf.read_all().await.unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].event_id, "evt_2");
    }

    #[tokio::test]
    async fn malformed_line_does_not_destroy_valid_events() {
        let (buf, _dir) = temp_buffer();
        // Manually write a file with a mix of valid and malformed lines.
        let mut content = String::new();
        content.push_str(&serde_json::to_string(&make_event(1, "evt_1")).unwrap());
        content.push('\n');
        content.push_str("{ this is not valid json\n");
        content.push_str(&serde_json::to_string(&make_event(2, "evt_2")).unwrap());
        content.push('\n');
        content.push_str("also not json\n");
        content.push_str(&serde_json::to_string(&make_event(3, "evt_3")).unwrap());
        content.push('\n');
        tokio::fs::write(buf.path(), &content).await.unwrap();

        let events = buf.read_all().await.unwrap();
        assert_eq!(
            events.len(),
            3,
            "valid events should survive malformed lines"
        );
        assert_eq!(events[0].event_id, "evt_1");
        assert_eq!(events[1].event_id, "evt_2");
        assert_eq!(events[2].event_id, "evt_3");
    }

    #[tokio::test]
    async fn rewrite_with_empty_list_clears_file() {
        let (buf, _dir) = temp_buffer();
        buf.append(&make_event(1, "evt_1")).await.unwrap();
        buf.rewrite(&[]).await.unwrap();
        let events = buf.read_all().await.unwrap();
        assert!(events.is_empty());
    }

    #[tokio::test]
    async fn append_creates_parent_directory() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested").join("deep").join("buf.jsonl");
        let buf = JsonlBuffer::new(path);
        buf.append(&make_event(1, "evt_1")).await.unwrap();
        let events = buf.read_all().await.unwrap();
        assert_eq!(events.len(), 1);
    }
}
