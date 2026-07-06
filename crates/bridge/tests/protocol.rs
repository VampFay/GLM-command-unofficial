//! Round-trip tests for the Rust protocol mirror.
//!
//! These tests:
//!   1. Load every JSON fixture from `packages/protocol/fixtures/events/`
//!      (the canonical TS-side fixtures).
//!   2. Deserialize each into Rust `AgentEvent`.
//!   3. Re-serialize to JSON.
//!   4. Deserialize again.
//!   5. Assert that the envelope fields remain identical across the round trip.
//!
//! They also verify that the Rust `event_type()` helper returns the correct
//! snake_case tag for every variant.

use std::fs;
use std::path::PathBuf;

use glm_command_bridge::protocol::{AgentEvent, AgentEventKind, PROTOCOL_VERSION};

/// Path from `crates/bridge/` to the TS-side fixtures directory.
const FIXTURES_REL: &str = "../../packages/protocol/fixtures/events";

fn fixtures_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(FIXTURES_REL)
}

fn load_fixtures() -> Vec<(String, AgentEvent)> {
    let dir = fixtures_dir();
    let mut out: Vec<(String, AgentEvent)> = Vec::new();
    for entry in fs::read_dir(&dir).expect("fixtures dir must exist") {
        let entry = entry.expect("readable dir entry");
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let filename = path
            .file_name()
            .and_then(|s| s.to_str())
            .expect("filename")
            .to_string();
        let text = fs::read_to_string(&path).expect("read fixture");
        let event: AgentEvent =
            serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {filename}: {e}"));
        out.push((filename, event));
    }
    assert!(!out.is_empty(), "no fixtures found at {:?}", dir);
    out
}

#[test]
fn protocol_version_matches_semver_shape() {
    let parts: Vec<&str> = PROTOCOL_VERSION.split('.').collect();
    assert_eq!(parts.len(), 3, "expected MAJOR.MINOR.PATCH");
    for p in parts {
        assert!(
            p.chars().all(|c| c.is_ascii_digit()),
            "non-numeric version part: {p}"
        );
    }
}

#[test]
fn loads_all_12_fixtures() {
    let fixtures = load_fixtures();
    assert_eq!(
        fixtures.len(),
        12,
        "expected 12 fixtures, got {}",
        fixtures.len()
    );
}

#[test]
fn fixture_filenames_match_event_type() {
    let fixtures = load_fixtures();
    for (filename, event) in &fixtures {
        let expected = format!("{}.json", event.event_type());
        assert_eq!(
            filename,
            &expected,
            "filename {filename} does not match eventType {}",
            event.event_type()
        );
    }
}

#[test]
fn fixture_event_ids_are_unique() {
    let fixtures = load_fixtures();
    let mut ids: Vec<&str> = fixtures.iter().map(|(_, e)| e.event_id.as_str()).collect();
    ids.sort();
    let before = ids.len();
    ids.dedup();
    assert_eq!(before, ids.len(), "duplicate eventIds in fixtures");
}

#[test]
fn all_event_types_covered_exactly_once() {
    let fixtures = load_fixtures();
    let mut types: Vec<&str> = fixtures.iter().map(|(_, e)| e.event_type()).collect();
    types.sort();
    let expected: Vec<&str> = vec![
        "agent_message",
        "command_completed",
        "command_started",
        "current_action_changed",
        "decision_required",
        "file_changed",
        "plan_updated",
        "session_completed",
        "session_failed",
        "session_started",
        "session_status_changed",
        "test_progress",
    ];
    assert_eq!(types, expected, "event type set mismatch");
}

#[test]
fn every_fixture_round_trips_through_json() {
    let fixtures = load_fixtures();
    for (filename, event) in &fixtures {
        // Serialize back to JSON.
        let reserialize =
            serde_json::to_string(event).unwrap_or_else(|e| panic!("serialize {filename}: {e}"));
        // Deserialize again.
        let reparsed: AgentEvent = serde_json::from_str(&reserialize)
            .unwrap_or_else(|e| panic!("re-parse {filename}: {e}"));

        // Envelope invariants.
        assert_eq!(reparsed.event_id, event.event_id, "{filename}: eventId");
        assert_eq!(reparsed.sequence, event.sequence, "{filename}: sequence");
        assert_eq!(
            reparsed.session_id, event.session_id,
            "{filename}: sessionId"
        );
        assert_eq!(reparsed.bridge_id, event.bridge_id, "{filename}: bridgeId");
        assert_eq!(
            reparsed.protocol_version, event.protocol_version,
            "{filename}: protocolVersion"
        );
        assert_eq!(reparsed.timestamp, event.timestamp, "{filename}: timestamp");
        assert_eq!(
            reparsed.event_type(),
            event.event_type(),
            "{filename}: eventType"
        );
    }
}

#[test]
fn every_fixture_uses_current_protocol_version() {
    let fixtures = load_fixtures();
    for (filename, event) in &fixtures {
        assert_eq!(
            event.protocol_version, PROTOCOL_VERSION,
            "{filename}: protocolVersion mismatch"
        );
    }
}

#[test]
fn every_fixture_event_type_helper_returns_canonical_tag() {
    let fixtures = load_fixtures();
    for (filename, event) in &fixtures {
        let tag = event.event_type();
        // All canonical tags are snake_case ASCII identifiers.
        assert!(
            tag.chars()
                .all(|c| c.is_ascii_lowercase() || c == '_' || c.is_ascii_digit()),
            "{filename}: event_type() returned non-canonical tag {tag}"
        );
    }
}

#[test]
fn agent_event_kind_deserializes_for_every_variant() {
    // Smoke-test that every AgentEventKind variant can be constructed from a
    // real fixture (i.e. none of them is dead code).
    let fixtures = load_fixtures();
    let mut seen = std::collections::HashSet::new();
    for (_, event) in &fixtures {
        let tag = event.event_type();
        seen.insert(tag);
        match &event.kind {
            AgentEventKind::SessionStarted(_)
            | AgentEventKind::SessionStatusChanged(_)
            | AgentEventKind::CurrentActionChanged(_)
            | AgentEventKind::PlanUpdated(_)
            | AgentEventKind::CommandStarted(_)
            | AgentEventKind::CommandCompleted(_)
            | AgentEventKind::FileChanged(_)
            | AgentEventKind::DecisionRequired(_)
            | AgentEventKind::AgentMessage(_)
            | AgentEventKind::SessionCompleted(_)
            | AgentEventKind::SessionFailed(_)
            | AgentEventKind::TestProgress(_) => {}
        }
    }
    assert_eq!(seen.len(), 12, "expected all 12 event types, got {seen:?}");
}

#[test]
fn session_started_payload_uses_camel_case_fields() {
    // Spot-check one payload to make sure rename_all = "camelCase" is applied.
    let fixtures = load_fixtures();
    let event = fixtures
        .iter()
        .find(|(_, e)| e.event_type() == "session_started")
        .expect("session_started fixture must exist")
        .1
        .clone();

    let json = serde_json::to_value(&event).unwrap();
    let payload = &json["payload"];
    assert!(
        payload["projectId"].is_string(),
        "projectId must be camelCase"
    );
    assert!(
        payload["initialPlan"].is_array(),
        "initialPlan must be camelCase"
    );
    assert!(
        payload.get("project_id").is_none(),
        "snake_case project_id must NOT appear in JSON"
    );
}

#[test]
fn command_completed_payload_uses_camel_case_fields() {
    let fixtures = load_fixtures();
    let event = fixtures
        .iter()
        .find(|(_, e)| e.event_type() == "command_completed")
        .expect("command_completed fixture must exist")
        .1
        .clone();

    let json = serde_json::to_value(&event).unwrap();
    let payload = &json["payload"];
    assert!(payload["commandId"].is_string());
    assert!(payload["exitCode"].is_i64() || payload["exitCode"].is_null());
    assert!(payload["durationMs"].is_u64());
    assert!(
        payload.get("duration_ms").is_none(),
        "snake_case must not appear"
    );
}

#[test]
fn decision_required_options_serialize_with_correct_field_names() {
    let fixtures = load_fixtures();
    let event = fixtures
        .iter()
        .find(|(_, e)| e.event_type() == "decision_required")
        .expect("decision_required fixture must exist")
        .1
        .clone();

    let json = serde_json::to_value(&event).unwrap();
    let options = json["payload"]["options"].as_array().unwrap();
    let first = &options[0];
    assert!(first["id"].is_string());
    assert!(first["label"].is_string());
    assert!(first["recommended"].is_boolean());
}

#[test]
fn unknown_event_type_fails_to_deserialize() {
    let bad = r#"{
        "eventId": "evt_x",
        "sequence": 1,
        "sessionId": "ses_x",
        "bridgeId": "brg_x",
        "timestamp": "2026-01-01T00:00:00.000Z",
        "protocolVersion": "0.1.0",
        "eventType": "totally_made_up",
        "payload": {}
    }"#;
    let result: Result<AgentEvent, _> = serde_json::from_str(bad);
    assert!(
        result.is_err(),
        "unknown eventType must fail to deserialize"
    );
}
