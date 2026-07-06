//! GLM Command Bridge — local daemon.
//!
//! Runs on a developer's machine, captures events from a local GLM-powered
//! agent process, and forwards them to the GLM Command backend over a
//! WebSocket. Receives control operations (pause/resume/cancel/message) from
//! the backend and applies them to the agent process.
//!
//! Phase 3 status: stub. CLI parses args and prints a banner. Real process
//! lifecycle, event capture, and reconnect logic land in Phase 3.
//!
//! See docs/ARCHITECTURE.md and docs/DECISIONS.md (ADR-0004).

use anyhow::Result;
use clap::{Parser, Subcommand};

use glm_command_bridge::bridge;

/// GLM Command Bridge.
#[derive(Parser, Debug)]
#[command(
    name = "glm-bridge",
    version,
    about = "GLM Command Bridge — connect local GLM agents to your phone",
    long_about = "Runs in the background on your machine. Captures events from\na registered agent process and forwards them to the GLM Command backend\nso you can supervise from your phone."
)]
struct Cli {
    /// Enable verbose tracing.
    #[arg(short, long, global = true)]
    verbose: bool,

    /// Run in dev mode with a simulated provider (no real agent process).
    #[arg(long, global = true, env = "GLM_BRIDGE_DEV")]
    dev: bool,

    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// Start the Bridge daemon.
    Start {
        /// GLM Command API base URL.
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:8080"
        )]
        api_base_url: url::Url,

        /// Friendly device name (shown in the mobile app).
        #[arg(long, env = "GLM_BRIDGE_DEVICE_NAME", default_value = "dev-machine")]
        device_name: String,

        /// Bridge token. If omitted, the Bridge will prompt for registration on first run.
        #[arg(long, env = "GLM_BRIDGE_TOKEN")]
        token: Option<String>,
    },
    /// Show bridge status (running sessions, connection state, buffer usage).
    Status,
    /// List registered agent sessions on this Bridge.
    Sessions,
    /// Print the Bridge version and protocol version, then exit.
    Version,
}

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();

    bridge::init_tracing(if cli.verbose { "debug" } else { "info" });

    match cli.command {
        Command::Start {
            api_base_url,
            device_name,
            token,
        } => {
            bridge::run(bridge::StartArgs {
                api_base_url,
                device_name,
                token,
                dev_mode: cli.dev,
            })
            .await
        }
        Command::Status => bridge::print_status(),
        Command::Sessions => bridge::print_sessions(),
        Command::Version => {
            println!("glm-bridge {}", env!("CARGO_PKG_VERSION"));
            println!(
                "protocol {}",
                glm_command_bridge::protocol::PROTOCOL_VERSION
            );
            Ok(())
        }
    }
}
