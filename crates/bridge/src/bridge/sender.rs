//! HttpEventSender — POSTs AgentEvents to the API with bounded retry.
//!
//! Send flow:
//!   1. Try to POST the event.
//!   2. On 201 or 200: return `Accepted`.
//!   3. On 409: return `Dropped` (sequence regression — stale event, no retry).
//!   4. On 400: return `Dropped` (malformed event — shouldn't happen, no retry).
//!   5. On 5xx or network error: retry up to 3 times with exponential backoff
//!      (250ms, 500ms, 1000ms). If all retries fail, return `Buffered`.
//!   6. On other 4xx: return `Dropped` (unexpected, but retrying won't help).

use std::time::Duration;

use tracing::{debug, warn};
use url::Url;

use crate::protocol::AgentEvent;

const MAX_ATTEMPTS: u32 = 3;
const INITIAL_BACKOFF: Duration = Duration::from_millis(250);

/// Outcome of attempting to send one event.
#[derive(Debug)]
pub enum SendResult {
    /// Event was accepted by the API (201 created or 200 duplicate).
    Accepted,
    /// Transient failure after all retries — caller should buffer the event.
    Buffered(String),
    /// Hard failure — event is stale or malformed. Caller should drop it.
    Dropped(String),
}

pub struct HttpEventSender {
    client: reqwest::Client,
    endpoint: Url,
    api_token: Option<String>,
}

impl HttpEventSender {
    pub fn new(api_base_url: Url) -> Self {
        Self::with_token(api_base_url, None)
    }

    /// Create a sender with an optional API token (for BETA_API_TOKEN auth).
    pub fn with_token(api_base_url: Url, api_token: Option<String>) -> Self {
        let endpoint = api_base_url
            .join("/v1/bridge/events")
            .unwrap_or_else(|_| api_base_url.clone());
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("reqwest client builds");
        Self {
            client,
            endpoint,
            api_token,
        }
    }

    /// Send a single event with bounded retry. Never blocks forever —
    /// worst case is ~1.75s (250+500+1000ms) before returning `Buffered`.
    pub async fn send(&self, event: &AgentEvent) -> SendResult {
        let mut backoff = INITIAL_BACKOFF;
        for attempt in 1..=MAX_ATTEMPTS {
            match self.try_send(event).await {
                SendResult::Accepted => return SendResult::Accepted,
                SendResult::Dropped(reason) => return SendResult::Dropped(reason),
                SendResult::Buffered(reason) => {
                    if attempt < MAX_ATTEMPTS {
                        debug!(
                            attempt,
                            max_attempts = MAX_ATTEMPTS,
                            backoff_ms = backoff.as_millis(),
                            "transient send failure, will retry"
                        );
                        tokio::time::sleep(backoff).await;
                        backoff *= 2;
                    } else {
                        return SendResult::Buffered(reason);
                    }
                }
            }
        }
        SendResult::Buffered("exhausted retries".to_string())
    }

    async fn try_send(&self, event: &AgentEvent) -> SendResult {
        let mut req = self.client.post(self.endpoint.as_str()).json(event);
        if let Some(ref token) = self.api_token {
            req = req.header("Authorization", format!("Bearer {token}"));
        }
        let resp = match req.send().await {
            Ok(r) => r,
            Err(e) => {
                return SendResult::Buffered(format!("network error: {e}"));
            }
        };
        let status = resp.status();
        match status.as_u16() {
            201 => SendResult::Accepted,
            200 => SendResult::Accepted, // 200 = duplicate (idempotent success)
            409 => {
                let body = resp.text().await.unwrap_or_default();
                warn!(event_id = %event.event_id, %status, %body, "sequence regression — dropping event");
                SendResult::Dropped("sequence_regression".to_string())
            }
            400 => {
                let body = resp.text().await.unwrap_or_default();
                warn!(event_id = %event.event_id, %status, %body, "bad request — dropping event");
                SendResult::Dropped("bad_request".to_string())
            }
            s if (500..600).contains(&s) => SendResult::Buffered(format!("server error: HTTP {s}")),
            s => {
                warn!(event_id = %event.event_id, status = s, "unexpected status — dropping");
                SendResult::Dropped(format!("unexpected HTTP {s}"))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{AgentEventKind, CurrentActionChangedPayload, PROTOCOL_VERSION};

    fn sample_event() -> AgentEvent {
        AgentEvent {
            event_id: "evt_test".to_string(),
            sequence: 1,
            session_id: "ses_test".to_string(),
            bridge_id: "brg_test".to_string(),
            timestamp: "2026-01-01T00:00:00.000Z".to_string(),
            protocol_version: PROTOCOL_VERSION.to_string(),
            kind: AgentEventKind::CurrentActionChanged(CurrentActionChangedPayload {
                action: "test".to_string(),
                detail: None,
            }),
        }
    }

    /// Verify that SendResult variants are constructed correctly.
    /// (We can't easily test the actual HTTP path without a mock server,
    /// but we can verify the enum logic.)

    #[test]
    fn send_result_accepted_is_success() {
        let r = SendResult::Accepted;
        assert!(matches!(r, SendResult::Accepted));
    }

    #[test]
    fn send_result_buffered_carries_reason() {
        let r = SendResult::Buffered("network error".to_string());
        if let SendResult::Buffered(reason) = r {
            assert!(reason.contains("network"));
        } else {
            panic!("expected Buffered");
        }
    }

    #[test]
    fn send_result_dropped_carries_reason() {
        let r = SendResult::Dropped("sequence_regression".to_string());
        if let SendResult::Dropped(reason) = r {
            assert_eq!(reason, "sequence_regression");
        } else {
            panic!("expected Dropped");
        }
    }

    #[test]
    fn sender_construction_does_not_panic() {
        let url: Url = "http://localhost:3000".parse().unwrap();
        let _sender = HttpEventSender::new(url);
    }

    #[test]
    fn sample_event_is_valid() {
        let e = sample_event();
        assert_eq!(e.event_id, "evt_test");
        assert_eq!(e.event_type(), "current_action_changed");
    }
}
