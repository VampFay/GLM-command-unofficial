//! Round-trip tests for the Rust protocol mirror.

use glm_command_bridge::protocol::{AgentEvent, AgentEventBase, PROTOCOL_VERSION};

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
fn event_base_serializes_with_snake_case_fields() {
    let base = AgentEventBase {
        event_id: "evt_0001".to_string(),
        sequence: 1,
        session_id: "ses_1".to_string(),
        bridge_id: "brg_1".to_string(),
        timestamp: "2026-01-01T00:00:00.000Z".to_string(),
        protocol_version: PROTOCOL_VERSION.to_string(),
    };
    let json = serde_json::to_value(&base).unwrap();
    assert_eq!(json["event_id"], "evt_0001");
    assert_eq!(json["session_id"], "ses_1");
    assert_eq!(json["bridge_id"], "brg_1");
    assert_eq!(json["protocol_version"], PROTOCOL_VERSION);
}

#[test]
fn event_variant_tag_matches_snake_case() {
    let event = AgentEvent::SessionStarted;
    let json = serde_json::to_value(&event).unwrap();
    let obj = json.as_object().unwrap();
    // Unit variant with tag+content serde: produces just { "eventType": "..." }
    // (no payload key, since there's no content to put under it).
    assert_eq!(
        obj.len(),
        1,
        "expected only eventType field for unit variant, got: {obj:?}"
    );
    assert_eq!(obj["eventType"], "session_started");
}
