# Google Play Data Safety Notes

> **Preparation worksheet.** Not a final legal answer. Verify all answers against the actual implementation before submitting the Data Safety form in Play Console.

Last updated: 2026-07-07

## Current implementation (Phase 9)

### Data collected/processed by the mobile app

| Data category                 | Collected?            | Details                                                                           |
| ----------------------------- | --------------------- | --------------------------------------------------------------------------------- |
| App activity / session events | No (directly)         | Events are fetched from the backend for display; not collected by the app itself. |
| User prompts                  | Sent to backend       | Text entered in the GLM Chat screen is sent to the user's backend API.            |
| Model responses               | Received from backend | Displayed in the Agent Live View; not stored locally.                             |
| Command output                | Received from backend | Displayed in the terminal output card; not stored locally.                        |
| Decision responses            | Sent to backend       | Option selections, rejections, free-text responses sent to the backend.           |
| Crash/log diagnostics         | No                    | No crash reporting SDK is implemented.                                            |
| Device identifiers            | No                    | No device ID, advertising ID, or IMEI is collected.                               |
| Account info                  | No                    | No authentication is implemented yet.                                             |
| Location                      | No                    | No location permissions requested.                                                |
| Contacts                      | No                    | No contacts permissions requested.                                                |
| SMS/Call logs                 | No                    | No SMS or call log permissions.                                                   |
| Camera/Microphone             | No                    | No camera or microphone permissions.                                              |
| Storage                       | No                    | No storage permissions (Flutter uses app-private storage only).                   |
| Ads                           | No                    | No advertising SDKs.                                                              |

### Data stored by the backend (self-hosted, not in the app)

| Data category      | Stored?                | Details                                                    |
| ------------------ | ---------------------- | ---------------------------------------------------------- |
| Session events     | Yes                    | In the event log (memory or PostgreSQL).                   |
| User prompts       | Yes                    | Stored as agent_message events.                            |
| Model responses    | Yes                    | Stored as agent_message events.                            |
| Command output     | Yes                    | Stored as agent_message events (stdout/stderr).            |
| Decision responses | Yes                    | In the decision_responses table (PostgreSQL) or in-memory. |
| ZAI_API_KEY        | Yes (server-side only) | Never sent to mobile. Never logged.                        |
| Audit trail        | Partial                | createdByDevice is null in Phase 7-9.                      |

### Data encryption

- **In transit**: Release builds enforce HTTPS via `network_security_config.xml`. Debug builds allow cleartext to `10.0.2.2` (emulator) for local development.
- **At rest**: No local encryption implemented (no local data storage beyond Flutter's app-private storage).
- **End-to-end encryption**: NOT implemented.

### Data deletion

- **Mobile app**: No local data to delete (no local database in Phase 9).
- **Backend**: Data deletion is the responsibility of the backend operator.
  - Memory mode: restart the API to clear all data.
  - PostgreSQL mode: `DELETE FROM agent_events; DELETE FROM decision_responses;`

## Future phases (may add data categories)

| Phase                          | What may change             | Data safety impact                       |
| ------------------------------ | --------------------------- | ---------------------------------------- |
| Push notifications (Phase 10+) | FCM/APNs token              | Device token sent to push service.       |
| Auth (Phase 10+)               | User accounts               | Email, password hash stored on backend.  |
| Local cache (Phase 11+)        | Drift/Isar database         | Session events cached locally on device. |
| Crash reporting (Phase 11+)    | Sentry/Firebase Crashlytics | Crash logs, device model, OS version.    |

**If any of these are implemented, update this document and the Play Console Data Safety form before releasing.**

## Play Console Data Safety form — suggested answers

### Data collected

- **App activity**: App interactions (no — the app does not collect analytics)
- **App info and performance**: Crash logs (no — no crash reporting), Diagnostics (no)
- **Device or other IDs**: Device ID (no)
- **Location**: Approximate (no), Precise (no)
- **Personal info**: Email (no — no auth yet), User IDs (no)
- **Financial info**: (no)
- **Health and fitness**: (no)
- **Messages**: (no — the app displays messages from the backend but does not collect SMS/email)
- **Photos and videos**: (no)
- **Audio files**: (no)
- **Files and docs**: (no)
- **Calendar**: (no)
- **Contacts**: (no)

### Data usage

If user prompts or decision responses are considered "data collected":

- **Purpose**: App functionality
- **Type**: Personal communications (if prompts contain personal data)
- **Processing**: Sent to user's self-hosted backend (not to Google or third parties)

### Data sharing

- **Shared with third parties?** No (the app sends data to the user's own backend, not to third parties).
  - Exception: when the user starts a GLM chat session, the backend sends the prompt to Z.ai. This is initiated by the user and governed by Z.ai's privacy policy.

### Data security

- **Encryption in transit**: Yes (HTTPS in release builds).
- **Encryption at rest**: No (backend storage is the operator's responsibility).
- **Data deletion**: Yes (backend operator can delete data; no local data to delete).

## Warning

**Play Console answers must match real behavior.** Before submitting:

1. Run the app with `flutter analyze` to verify no unexpected SDKs are included.
2. Review `pubspec.yaml` dependencies for any analytics/tracking packages.
3. Inspect `AndroidManifest.xml` for permissions.
4. Test with a network proxy (e.g., Charles, mitmproxy) to verify the app only connects to the configured backend URL.
