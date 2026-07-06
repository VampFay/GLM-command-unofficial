//! SessionEventBuilder — owns sequence numbers and eventIds for one session.
//!
//! Centralises event-envelope construction so that sequence numbers are
//! incremented exactly once per event and eventIds are guaranteed unique.
//! The rest of the bridge code calls `builder.build(kind)` and gets back a
//! fully-formed `AgentEvent`.

use chrono::Utc;
use uuid::Uuid;

use crate::protocol::{AgentEvent, AgentEventKind, PROTOCOL_VERSION};

pub struct SessionEventBuilder {
    session_id: String,
    bridge_id: String,
    next_sequence: u64,
}

impl SessionEventBuilder {
    pub fn new(session_id: impl Into<String>, bridge_id: impl Into<String>) -> Self {
        Self {
            session_id: session_id.into(),
            bridge_id: bridge_id.into(),
            next_sequence: 1,
        }
    }

    /// Build the next event for this session. Increments the internal
    /// sequence counter exactly once.
    pub fn build(&mut self, kind: AgentEventKind) -> AgentEvent {
        let event_id = format!("evt_{}", Uuid::now_v7().simple());
        let timestamp = Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();
        let sequence = self.next_sequence;
        self.next_sequence += 1;
        AgentEvent {
            event_id,
            sequence,
            session_id: self.session_id.clone(),
            bridge_id: self.bridge_id.clone(),
            timestamp,
            protocol_version: PROTOCOL_VERSION.to_string(),
            kind,
        }
    }

    /// The sequence number that will be assigned to the *next* event.
    pub fn next_sequence(&self) -> u64 {
        self.next_sequence
    }

    pub fn session_id(&self) -> &str {
        &self.session_id
    }

    pub fn bridge_id(&self) -> &str {
        &self.bridge_id
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{CurrentActionChangedPayload, Provider, SessionStartedPayload};

    fn session_started_kind() -> AgentEventKind {
        AgentEventKind::SessionStarted(SessionStartedPayload {
            provider: Provider::Simulated,
            model: "glm-4.6".to_string(),
            project_id: "proj_test".to_string(),
            title: "Test".to_string(),
            initial_plan: vec![],
        })
    }

    fn action_kind() -> AgentEventKind {
        AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
            action: "testing".to_string(),
            detail: None,
        })
    }

    #[test]
    fn sequence_starts_at_1_and_increments() {
        let mut b = SessionEventBuilder::new("ses", "brg");
        assert_eq!(b.next_sequence(), 1);
        let e1 = b.build(session_started_kind());
        assert_eq!(e1.sequence, 1);
        assert_eq!(b.next_sequence(), 2);
        let e2 = b.build(action_kind());
        assert_eq!(e2.sequence, 2);
        assert_eq!(b.next_sequence(), 3);
    }

    #[test]
    fn event_ids_are_unique() {
        let mut b = SessionEventBuilder::new("ses", "brg");
        let mut ids = std::collections::HashSet::new();
        for _ in 0..100 {
            let e = b.build(action_kind());
            assert!(ids.insert(e.event_id.clone()), "duplicate eventId");
        }
    }

    #[test]
    fn envelope_fields_are_set_correctly() {
        let mut b = SessionEventBuilder::new("ses_abc", "brg_xyz");
        let e = b.build(session_started_kind());
        assert_eq!(e.session_id, "ses_abc");
        assert_eq!(e.bridge_id, "brg_xyz");
        assert_eq!(e.protocol_version, PROTOCOL_VERSION);
        assert!(e.event_id.starts_with("evt_"));
        assert!(!e.timestamp.is_empty());
        assert_eq!(e.event_type(), "session_started");
    }

    #[test]
    fn sequence_is_exactly_once_per_event() {
        // Build 50 events, verify no gaps and no duplicates in sequence.
        let mut b = SessionEventBuilder::new("ses", "brg");
        let mut seqs: Vec<u64> = Vec::new();
        for _ in 0..50 {
            let e = b.build(action_kind());
            seqs.push(e.sequence);
        }
        let expected: Vec<u64> = (1..=50).collect();
        assert_eq!(seqs, expected);
    }
}
