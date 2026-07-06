//! Daemon mode — a simple long-running process.
//!
//! Phase 3 daemon does NOT manage remote commands or device registration.
//! It prints bridge identity, API target, and waits for Ctrl+C.
//! Full daemon functionality (device registration, heartbeat, remote
//! control) lands in later phases.

use anyhow::Result;
use tracing::info;

pub struct DaemonArgs {
    pub api_url: url::Url,
    pub bridge_id: String,
}

pub async fn run_daemon(args: DaemonArgs) -> Result<()> {
    println!("╔══════════════════════════════════════════════╗");
    println!("║         GLM Command Bridge — Daemon          ║");
    println!("╠══════════════════════════════════════════════╣");
    println!("║  Bridge ID : {:<31}║", truncate(&args.bridge_id, 31));
    println!(
        "║  API URL   : {:<31}║",
        truncate(args.api_url.as_str(), 31)
    );
    println!("║  Version   : {:<31}║", env!("CARGO_PKG_VERSION"));
    println!("║  Status    : idle (no sessions)             ║");
    println!("╚══════════════════════════════════════════════╝");
    println!();
    println!("This daemon is a placeholder. Full device registration,");
    println!("heartbeat, and remote control land in a later phase.");
    println!();
    println!("Press Ctrl+C to stop.");
    println!();

    info!(target: "glm-bridge", bridge_id = %args.bridge_id, api = %args.api_url, "daemon started");

    tokio::signal::ctrl_c().await?;
    info!(target: "glm-bridge", "received Ctrl+C, shutting down");
    println!("\nShutting down.");
    Ok(())
}

fn truncate(s: &str, max: usize) -> String {
    if s.len() <= max {
        s.to_string()
    } else {
        format!("{}…", &s[..max - 1])
    }
}
