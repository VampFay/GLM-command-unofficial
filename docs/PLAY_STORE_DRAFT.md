# Play Store Draft Copy

> **Draft for review. Verify store metadata and contact links before submitting.**

## App name

GLM Command

## Short description (80 chars max)

Mobile command centre for GLM/Z.ai and local AI agent sessions.

## Full description

GLM Command is an unofficial mobile client for GLM/Z.ai APIs. It lets you supervise long-running AI agent sessions from your phone — monitor local commands, view live event timelines, respond to agent decisions, and start GLM-5.2 chat sessions through your own backend.

**Key features:**

• **Session list** — see all active and completed agent sessions at a glance, with status indicators (running, completed, failed).

• **Agent Live View** — tap any session to see a rich, real-time detail screen: status header, current action, command summary, terminal output stream, event timeline, plan steps, test progress, file changes, and decision cards.

• **Decision Centre** — when an agent needs your input, respond with typed decisions: select an option, reject, or send a free-text instruction. No remote shell execution — all actions are typed protocol operations.

• **GLM-5.2 Chat** — start a new GLM-backed session by entering a prompt. The response appears in the Agent Live View like any other agent session.

• **Durable backend** — your backend can use PostgreSQL for persistent event storage. Sessions survive API restarts.

• **Local Bridge** — the Rust Bridge daemon supervises local commands on your machine, captures stdout/stderr, and streams structured lifecycle events to the backend.

**Important:**

• This is an **unofficial** client. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI.
• A **self-hosted backend** is required. The mobile app connects to your GLM Command API instance.
• The ZAI_API_KEY is configured **server-side only** and is never stored in the mobile app.
• The app does **not** execute arbitrary shell commands. All mobile actions are typed protocol operations.

**Beta warning:** This is a closed beta release. Expect bugs, incomplete features, and breaking changes between versions.

## Disclaimer

GLM Command is an unofficial client for GLM/Z.ai APIs. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI. "GLM" is a trademark of its respective owners.

## Privacy

See our privacy policy for details on data handling. The mobile app does not directly call Z.ai — all GLM requests go through your self-hosted backend. Do not paste secrets into prompts.

## Support

- GitHub: https://github.com/VampFay/glm-command
- Contact: Report bugs via [GitHub Issues](https://github.com/VampFay/glm-command/issues) or security issues privately via [GitHub Security Advisories](https://github.com/VampFay/glm-command/security/advisories/new)

## Category recommendation

**Productivity** or **Developer Tools**

## Content rating

- **No violence, sexual content, or profanity.**
- **No interactive features** that involve user-generated content visible to others (the backend is self-hosted).
- Suggested rating: **Everyone** (pending questionnaire results).

## Suggested screenshots (6 minimum)

1. **Session list** — Command screen with 3-4 session cards showing running, completed, and failed states.
2. **Agent Live View** — detail screen for a completed session with terminal output + timeline visible.
3. **Failed session** — detail screen showing a red failure banner + exit code 7.
4. **Decision card** — a decision_required card with options A/B visible.
5. **GLM Chat** — the chat screen with a prompt entered.
6. **Settings/About** — the settings screen with the disclaimer visible.

## Feature graphic concept

A dark background with the GLM Command icon centered. Tagline: "Supervise AI agents from your phone." Small text at bottom: "Unofficial GLM/Z.ai client."

## Data Safety notes (for Play Console)

Based on current implementation:

- **No data collected directly by the app** (no analytics, no crash reporting, no ads).
- **Data sent to user's backend**: prompts, decision responses, connection metadata.
- **No location, contacts, camera, microphone, or storage access.**
- **No account required** (no auth implemented yet).
- **Data encryption**: HTTPS in release builds (enforced by network security config).
- **Data deletion**: depends on backend operator (self-hosted).

**Verify all answers against the actual implementation before submitting the Data Safety form.**
