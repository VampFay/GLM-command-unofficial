//! Bridge runtime — Phase 3. STUB.

use anyhow::Result;
use tracing::info;
use url::Url;

pub struct StartArgs {
    pub api_base_url: Url,
    pub device_name: String,
    pub token: Option<String>,
    pub dev_mode: bool,
}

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
