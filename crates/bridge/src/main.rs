//! GLM Command Bridge — local daemon + test event emitter.
//!
//! Phase 0.5 adds the `emit-test-event` subcommand used by the hello slice.
//! The real daemon (Phase 3+) will run as a long-lived supervisor.
//!
//! See docs/ARCHITECTURE.md, docs/PHASE_0_5_HELLO_SLICE.md, ADR-0004.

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
    /// Start the Bridge daemon (Phase 3 stub).
    Start {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_base_url: url::Url,

        #[arg(long, env = "GLM_BRIDGE_DEVICE_NAME", default_value = "dev-machine")]
        device_name: String,

        #[arg(long, env = "GLM_BRIDGE_TOKEN")]
        token: Option<String>,
    },
    /// Show bridge status (Phase 3 stub).
    Status,
    /// List registered agent sessions (Phase 3 stub).
    Sessions,
    /// Print the Bridge version and protocol version, then exit.
    Version,
    /// Emit a test agent event to the API. Supports all 12 AgentEvent types.
    EmitTestEvent {
        /// API base URL.
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        /// Session ID the test event belongs to.
        #[arg(long, default_value = "demo-session")]
        session_id: String,

        /// Bridge ID to claim on the emitted event.
        #[arg(long, default_value = "brg_demo")]
        bridge_id: String,

        /// Event type to emit. Accepts snake_case (e.g. `session_started`) —
        /// the canonical protocol value. Also accepts kebab-case
        /// (`session-started`) for shell ergonomics.
        #[arg(long, default_value = "session_started")]
        event_type: EmitEventTypeCli,

        /// Event sequence number.
        #[arg(long, default_value_t = 1)]
        sequence: u64,
    },
}

#[derive(clap::ValueEnum, Clone, Copy, Debug)]
#[value(rename_all = "snake_case")]
enum EmitEventTypeCli {
    SessionStarted,
    SessionStatusChanged,
    CurrentActionChanged,
    PlanUpdated,
    CommandStarted,
    CommandCompleted,
    FileChanged,
    DecisionRequired,
    AgentMessage,
    SessionCompleted,
    SessionFailed,
    TestProgress,
}

impl From<EmitEventTypeCli> for bridge::EmitEventType {
    fn from(cli: EmitEventTypeCli) -> Self {
        match cli {
            EmitEventTypeCli::SessionStarted => Self::SessionStarted,
            EmitEventTypeCli::SessionStatusChanged => Self::SessionStatusChanged,
            EmitEventTypeCli::CurrentActionChanged => Self::CurrentActionChanged,
            EmitEventTypeCli::PlanUpdated => Self::PlanUpdated,
            EmitEventTypeCli::CommandStarted => Self::CommandStarted,
            EmitEventTypeCli::CommandCompleted => Self::CommandCompleted,
            EmitEventTypeCli::FileChanged => Self::FileChanged,
            EmitEventTypeCli::DecisionRequired => Self::DecisionRequired,
            EmitEventTypeCli::AgentMessage => Self::AgentMessage,
            EmitEventTypeCli::SessionCompleted => Self::SessionCompleted,
            EmitEventTypeCli::SessionFailed => Self::SessionFailed,
            EmitEventTypeCli::TestProgress => Self::TestProgress,
        }
    }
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
        Command::EmitTestEvent {
            api_url,
            session_id,
            bridge_id,
            event_type,
            sequence,
        } => {
            bridge::emit_test_event(bridge::EmitTestEventArgs {
                api_url,
                session_id,
                bridge_id,
                event_type: event_type.into(),
                sequence,
            })
            .await
        }
    }
}
