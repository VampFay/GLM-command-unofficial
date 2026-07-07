//! Decision polling — read-only fetch of decision responses from the API.
//!
//! The Bridge calls `GET /v1/bridge/sessions/:sessionId/decision-responses`
//! to learn what the user decided. This is a safe, read-only operation.
//! No commands are executed. No state is mutated.

use anyhow::{Context, Result};
use serde::Deserialize;
use tracing::info;
use url::Url;

pub struct PollDecisionsArgs {
    pub api_url: Url,
    pub bridge_id: String,
    pub session_id: String,
    pub api_token: Option<String>,
}

/// A decision response as returned by the API.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecisionResponse {
    pub response_id: String,
    pub session_id: String,
    pub decision_id: String,
    pub bridge_id: String,
    pub response_type: String,
    pub selected_option_id: Option<String>,
    pub free_text: Option<String>,
    pub created_by_device: Option<String>,
    pub status: String,
    pub created_at: String,
}

/// The API response envelope for the poll endpoint.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PollResponse {
    pub session_id: String,
    pub count: usize,
    pub responses: Vec<DecisionResponse>,
}

pub async fn poll_decisions(args: PollDecisionsArgs) -> Result<()> {
    let endpoint = args
        .api_url
        .join(&format!(
            "/v1/bridge/sessions/{}/decision-responses",
            args.session_id
        ))
        .with_context(|| format!("failed to construct poll URL from {}", args.api_url))?;

    info!(target: "glm-bridge", endpoint = %endpoint, "polling decision responses");
    println!("→ GET {}", endpoint);
    println!("  bridge_id: {}", args.bridge_id);
    println!("  session_id: {}", args.session_id);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()?;

    let mut req = client.get(endpoint.as_str());
    if let Some(ref token) = args.api_token {
        req = req.header("Authorization", format!("Bearer {token}"));
    }
    let resp = req
        .send()
        .await
        .with_context(|| format!("failed to GET {endpoint}"))?;

    let status = resp.status();
    let body = resp
        .text()
        .await
        .unwrap_or_else(|e| format!("<no body: {e}>"));
    println!("← {} {}", status.as_u16(), status.as_str());

    if !status.is_success() {
        anyhow::bail!("API returned non-success status {status}");
    }

    let parsed: PollResponse = serde_json::from_str(&body)
        .with_context(|| format!("failed to parse response body as PollResponse: {body}"))?;

    println!();
    println!("  {} response(s):", parsed.count);
    for r in &parsed.responses {
        println!("    ───────────────────────────────────────");
        println!("    decisionId   : {}", r.decision_id);
        println!("    responseId   : {}", r.response_id);
        println!("    responseType : {}", r.response_type);
        if let Some(opt) = &r.selected_option_id {
            println!("    selectedOpt  : {opt}");
        }
        if let Some(text) = &r.free_text {
            println!("    freeText     : {text}");
        }
        println!("    status       : {}", r.status);
        println!("    createdAt    : {}", r.created_at);
    }
    if parsed.responses.is_empty() {
        println!("    (no responses yet)");
    }
    println!();
    println!("✓ Poll complete. No commands were executed.");

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decision_response_deserializes_camel_case() {
        let json = r#"{
            "responseId": "resp_123",
            "sessionId": "ses_1",
            "decisionId": "dec_1",
            "bridgeId": "brg_1",
            "responseType": "option_selected",
            "selectedOptionId": "A",
            "freeText": null,
            "createdByDevice": null,
            "status": "recorded",
            "createdAt": "2026-01-01T00:00:00.000Z"
        }"#;
        let r: DecisionResponse = serde_json::from_str(json).unwrap();
        assert_eq!(r.response_id, "resp_123");
        assert_eq!(r.session_id, "ses_1");
        assert_eq!(r.decision_id, "dec_1");
        assert_eq!(r.response_type, "option_selected");
        assert_eq!(r.selected_option_id, Some("A".to_string()));
        assert!(r.free_text.is_none());
    }

    #[test]
    fn poll_response_deserializes_with_empty_list() {
        let json = r#"{
            "sessionId": "ses_1",
            "count": 0,
            "responses": []
        }"#;
        let p: PollResponse = serde_json::from_str(json).unwrap();
        assert_eq!(p.count, 0);
        assert!(p.responses.is_empty());
    }

    #[test]
    fn poll_response_deserializes_with_multiple_responses() {
        let json = r#"{
            "sessionId": "ses_1",
            "count": 2,
            "responses": [
                {
                    "responseId": "resp_1",
                    "sessionId": "ses_1",
                    "decisionId": "dec_1",
                    "bridgeId": "brg_1",
                    "responseType": "option_selected",
                    "selectedOptionId": "A",
                    "freeText": null,
                    "createdByDevice": null,
                    "status": "recorded",
                    "createdAt": "2026-01-01T00:00:00.000Z"
                },
                {
                    "responseId": "resp_2",
                    "sessionId": "ses_1",
                    "decisionId": "dec_2",
                    "bridgeId": "brg_1",
                    "responseType": "rejected",
                    "selectedOptionId": null,
                    "freeText": "No.",
                    "createdByDevice": null,
                    "status": "recorded",
                    "createdAt": "2026-01-01T00:00:01.000Z"
                }
            ]
        }"#;
        let p: PollResponse = serde_json::from_str(json).unwrap();
        assert_eq!(p.count, 2);
        assert_eq!(p.responses.len(), 2);
        assert_eq!(p.responses[0].decision_id, "dec_1");
        assert_eq!(p.responses[1].decision_id, "dec_2");
        assert_eq!(p.responses[1].free_text, Some("No.".to_string()));
    }
}
