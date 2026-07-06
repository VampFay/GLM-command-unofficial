//! Round-trip tests for the Rust protocol mirror.
//!
//! These verify that the JSON shape produced by Rust matches what the TS
//! `parseAgentEvent` schema expects: camelCase base fields, `eventType`
//! discriminator, typed `payload`.

use glm_command_bridge::protocol::{
    AgentEvent, AgentEventKind, CurrentActionChangedPayload, Provider, SessionStartedPayload,
    PROTOCOL_VERSION,
};

fn sample_session_started() -> AgentEvent {
    AgentEvent {
        event_id: "evt_0001".to_string(),
        sequence: 1,
        session_id: "ses_1".to_string(),
        bridge_id: "brg_1".to_string(),
        timestamp: "2026-01-01T00:00:00.000Z".to_string(),
        protocol_version: PROTOCOL_VERSION.to_string(),
        kind: AgentEventKind::SessionStarted(SessionStartedPayload {
            provider: Provider::Simulated,
            model: "glm-4.6".to_string(),
            project_id: "proj_1".to_string(),
            title: "Test session".to_string(),
            initial_plan: vec!["Step 1".to_string(), "Step 2".to_string()],
        }),
    }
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
fn session_started_event_serializes_with_camel_case_base_fields() {
    let event = sample_session_started();
    let json = serde_json::to_value(&event).unwrap();
    let obj = json.as_object().unwrap();

    // Base fields use camelCase.
    assert_eq!(obj["eventId"], "evt_0001");
    assert_eq!(obj["sequence"], 1);
    assert_eq!(obj["sessionId"], "ses_1");
    assert_eq!(obj["bridgeId"], "brg_1");
    assert_eq!(obj["timestamp"], "2026-01-01T00:00:00.000Z");
    assert_eq!(obj["protocolVersion"], PROTOCOL_VERSION);

    // Discriminator + payload.
    assert_eq!(obj["eventType"], "session_started");
    let payload = obj["payload"].as_object().unwrap();
    assert_eq!(payload["provider"], "simulated");
    assert_eq!(payload["model"], "glm-4.6");
    assert_eq!(payload["projectId"], "proj_1");
    assert_eq!(payload["title"], "Test session");
    assert_eq!(payload["initialPlan"].as_array().unwrap().len(), 2);
}

#[test]
fn session_started_event_round_trips_through_json() {
    let original = AgentEvent {
        event_id: "evt_0002".to_string(),
        sequence: 7,
        session_id: "ses_demo".to_string(),
        bridge_id: "brg_dev".to_string(),
        timestamp: "2026-07-06T12:00:00.000Z".to_string(),
        protocol_version: PROTOCOL_VERSION.to_string(),
        kind: AgentEventKind::SessionStarted(SessionStartedPayload {
            provider: Provider::Simulated,
            model: "glm-4.6".to_string(),
            project_id: "proj_demo".to_string(),
            title: "Phase 0.5 hello slice".to_string(),
            initial_plan: vec!["emit event".to_string(), "verify round-trip".to_string()],
        }),
    };
    let json = serde_json::to_string(&original).unwrap();
    let parsed: AgentEvent = serde_json::from_str(&json).unwrap();

    assert_eq!(parsed.event_id, "evt_0002");
    assert_eq!(parsed.sequence, 7);
    assert_eq!(parsed.session_id, "ses_demo");
    assert_eq!(parsed.bridge_id, "brg_dev");
    assert_eq!(parsed.timestamp, "2026-07-06T12:00:00.000Z");
    assert_eq!(parsed.protocol_version, PROTOCOL_VERSION);
    match parsed.kind {
        AgentEventKind::SessionStarted(p) => {
            assert_eq!(p.provider, Provider::Simulated);
            assert_eq!(p.model, "glm-4.6");
            assert_eq!(p.project_id, "proj_demo");
            assert_eq!(p.title, "Phase 0.5 hello slice");
            assert_eq!(p.initial_plan.len(), 2);
        }
        other => panic!("expected SessionStarted, got {other:?}"),
    }
}

#[test]
fn current_action_changed_event_serializes_correctly() {
    let event = AgentEvent {
        event_id: "evt_0010".to_string(),
        sequence: 10,
        session_id: "ses_1".to_string(),
        bridge_id: "brg_1".to_string(),
        timestamp: "2026-01-01T00:10:00.000Z".to_string(),
        protocol_version: PROTOCOL_VERSION.to_string(),
        kind: AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
            action: "Running cargo test".to_string(),
            detail: None,
        }),
    };
    let json = serde_json::to_value(&event).unwrap();
    let obj = json.as_object().unwrap();
    assert_eq!(obj["eventType"], "current_action_changed");
    assert_eq!(obj["payload"]["action"], "Running cargo test");
    assert!(obj["payload"]["detail"].is_null());
}

#[test]
fn event_type_helper_returns_snake_case_tag() {
    let session_started = sample_session_started();
    assert_eq!(session_started.event_type(), "session_started");

    let action_changed = AgentEvent {
        event_id: "evt_y".to_string(),
        sequence: 2,
        session_id: "ses_x".to_string(),
        bridge_id: "brg_x".to_string(),
        timestamp: "2026-01-01T00:01:00.000Z".to_string(),
        protocol_version: PROTOCOL_VERSION.to_string(),
        kind: AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
            action: "x".to_string(),
            detail: None,
        }),
    };
    assert_eq!(action_changed.event_type(), "current_action_changed");
}
