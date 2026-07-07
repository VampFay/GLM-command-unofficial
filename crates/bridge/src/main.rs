//! GLM Command Bridge — CLI entry point.
//!
//! Commands:
//!   daemon          — start the long-running daemon (Phase 3 placeholder).
//!   run             — supervise a local command, emit lifecycle events.
//!   flush-buffer    — send buffered events to the API.
//!   poll-decisions  — read-only fetch of decision responses for a session.
//!   emit-test-event — emit a single test event (all 12 types).
//!   version         — print version + protocol version.
//!   status          — print bridge status.
//!   sessions        — list active sessions.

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

    /// API token for BETA_API_TOKEN authentication. Sent as
    /// `Authorization: Bearer <token>`. Optional — only needed when
    /// the API has BETA_API_TOKEN configured.
    /// Also readable via GLM_COMMAND_API_TOKEN env var.
    #[arg(long, global = true, env = "GLM_COMMAND_API_TOKEN")]
    api_token: Option<String>,

    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// Start the long-running Bridge daemon (Phase 3 placeholder).
    Daemon {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        #[arg(long, env = "GLM_BRIDGE_ID", default_value = "local-dev")]
        bridge_id: String,
    },

    /// Supervise a local command: spawn it, capture stdout/stderr, emit
    /// lifecycle events to the API.
    ///
    /// Everything after `--` is the command to run.
    ///
    /// Example:
    ///   glm-bridge run --api-url http://localhost:3000 --bridge-id local-dev \
    ///     --session-id demo -- npm test
    Run {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        #[arg(long, env = "GLM_BRIDGE_ID", default_value = "local-dev")]
        bridge_id: String,

        #[arg(long)]
        session_id: String,

        /// The command to supervise (everything after `--`).
        #[arg(trailing_var_arg = true, allow_hyphen_values = true, num_args = 1..)]
        command: Vec<String>,
    },

    /// Send all buffered events to the API. Use after `run` was executed
    /// while the API was offline.
    FlushBuffer {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        #[arg(long, env = "GLM_BRIDGE_ID", default_value = "local-dev")]
        bridge_id: String,
    },

    /// Read-only fetch of decision responses for a session. The Bridge
    /// uses this to learn what the user decided. Does NOT execute anything.
    PollDecisions {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        #[arg(long, env = "GLM_BRIDGE_ID", default_value = "local-dev")]
        bridge_id: String,

        #[arg(long)]
        session_id: String,
    },

    /// Emit a single test event to the API. Supports all 12 AgentEvent types.
    EmitTestEvent {
        #[arg(
            long,
            env = "GLM_BRIDGE_API_BASE_URL",
            default_value = "http://localhost:3000"
        )]
        api_url: url::Url,

        #[arg(long, default_value = "demo-session")]
        session_id: String,

        #[arg(long, default_value = "brg_demo")]
        bridge_id: String,

        #[arg(long, default_value = "session_started")]
        event_type: EmitEventTypeCli,

        #[arg(long, default_value_t = 1)]
        sequence: u64,
    },

    /// Show bridge status.
    Status,

    /// List active sessions on this Bridge.
    Sessions,

    /// Print the Bridge version and protocol version, then exit.
    Version,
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
        Command::Daemon { api_url, bridge_id } => {
            bridge::daemon::run_daemon(bridge::daemon::DaemonArgs { api_url, bridge_id }).await
        }
        Command::Run {
            api_url,
            bridge_id,
            session_id,
            command,
        } => {
            bridge::supervisor::run_command(bridge::supervisor::RunArgs {
                api_url,
                bridge_id,
                session_id,
                command,
                api_token: cli.api_token,
            })
            .await
        }
        Command::FlushBuffer { api_url, bridge_id } => {
            let sender = bridge::HttpEventSender::with_token(api_url, cli.api_token.clone());
            let buffer = bridge::buffer::JsonlBuffer::default_path();
            println!("Flushing buffered events for bridge_id={bridge_id}…");
            let stats = buffer.flush_to_sender(&sender).await?;
            println!(
                "  total: {}, sent: {}, dropped: {}, remaining: {}",
                stats.total, stats.sent, stats.dropped, stats.remaining
            );
            if stats.remaining > 0 {
                println!("Some events could not be sent. They remain in the buffer.");
            } else if stats.total > 0 {
                println!("All buffered events sent successfully.");
            } else {
                println!("Buffer is empty.");
            }
            Ok(())
        }
        Command::PollDecisions {
            api_url,
            bridge_id,
            session_id,
        } => {
            bridge::decisions::poll_decisions(bridge::decisions::PollDecisionsArgs {
                api_url,
                bridge_id,
                session_id,
                api_token: cli.api_token,
            })
            .await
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
                api_token: cli.api_token,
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
