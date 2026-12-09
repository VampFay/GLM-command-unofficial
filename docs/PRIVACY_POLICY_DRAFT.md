# Privacy Policy (Draft)

> **This is a draft for review. Verify deployment-specific operator details before publishing.**

Last updated: 2026-07-07

## About GLM Command

GLM Command is an **unofficial** mobile client for GLM/Z.ai APIs and local AI agent sessions. It is not affiliated with, endorsed by, or sponsored by Z.ai or Zhipu AI.

GLM Command lets you monitor local agent sessions, view live event timelines, respond to agent decisions, and start GLM-5.2 chat sessions through your own backend.

## What data is processed

### Mobile app

The mobile app connects to your configured GLM Command backend. It does NOT directly call Z.ai. The following data is sent to your backend:

- **Session prompts**: text you enter when starting a GLM chat session.
- **Decision responses**: option selections, rejections, or free-text responses you submit for agent decisions.
- **Connection metadata**: API base URL (configured by you).

The mobile app does **NOT** store or transmit:

- ZAI_API_KEY (configured server-side only).
- Location data.
- Contacts.
- SMS or call logs.
- Camera or microphone data.
- Advertising identifiers.

### Backend (self-hosted)

Your GLM Command backend may store the following in its event log:

- **Session events**: lifecycle events (session_started, command_started, agent_message, etc.).
- **Command output**: stdout/stderr from locally-supervised commands (via the Bridge).
- **User prompts**: text sent to GLM chat sessions.
- **Model responses**: GLM-5.2 responses received from Z.ai.
- **Decision responses**: typed responses submitted via the mobile app.
- **Metadata**: timestamps, session IDs, bridge IDs, event sequences.

### Z.ai API

When you start a GLM chat session, your backend sends your prompt to Z.ai's API. Z.ai's data handling is governed by [Z.ai's privacy policy](https://z.ai/privacy). GLM Command does not control Z.ai's data processing.

## Data retention

Data retention depends on your backend configuration:

- **Memory mode** (`EVENT_STORE=memory`): data is lost when the API restarts.
- **PostgreSQL mode** (`EVENT_STORE=postgres`): data persists until you delete it from the database.

**You (the backend operator) are responsible for data deletion.**

## Data security

- The ZAI_API_KEY is configured server-side and is **never** stored in or transmitted by the mobile app.
- API key is never logged in error messages or API responses.
- HTTPS is required for release builds (enforced by Android network security config).
- Debug builds may use cleartext HTTP to `10.0.2.2` (Android emulator) for local development.

**End-to-end encryption is NOT implemented.** Data in transit is protected by HTTPS (if configured) but is readable by the backend operator.

## User responsibilities

- **Do not paste API keys, passwords, or secrets** into prompts or command output. The backend event log stores these.
- **Use HTTPS** for your backend in production.
- **Review your backend's data retention** policy and delete old data as needed.
- **Do not share your backend URL** publicly if it is not secured.

## Local Bridge commands

The GLM Command Bridge runs commands **typed locally by you** on your own machine. The Bridge does not accept remote commands from the mobile app or the API. Mobile decision responses are typed protocol operations (option selection, rejection, free-text) — they are **never** executed as shell commands.

## Children's privacy

GLM Command is not directed at children under 13. We do not knowingly collect data from children.

## Changes to this policy

We may update this privacy policy from time to time. Changes will be posted in this document with an updated date.

## Contact

For privacy questions, open an issue on [GitHub Issues](https://github.com/VampFay/glm-command/issues), or for sensitive disclosures use [GitHub Security Advisories](https://github.com/VampFay/glm-command/security/advisories/new).

## Open source

GLM Command is open source under the MIT License. Source code: https://github.com/VampFay/glm-command
