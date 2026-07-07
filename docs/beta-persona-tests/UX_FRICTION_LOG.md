# UX Friction Log

## Onboarding Friction

### F-1: README quickstart has too many steps for non-developers

- **Persona**: Older Non-Technical User, Blue-Collar Worker, Young Academy Player
- **Issue**: The quickstart requires pnpm, Rust, Flutter, and understanding of CLI commands. Non-technical users would be lost.
- **Severity**: Medium
- **Recommendation**: The hosted backend flow (BETA_TESTER_GUIDE.md Flow 1) is the right path for non-technical testers. README should more prominently direct non-developers to the tester guide.

### F-2: "Bridge" concept is unclear without reading the docs

- **Persona**: College Student, White-Collar Worker, most sports personas
- **Issue**: The word "Bridge" appears in the UI (session cards show "bridge: local-dev") without explanation. Users don't know what a Bridge is.
- **Severity**: Medium
- **Recommendation**: Add a brief tooltip or help text in the mobile app explaining "Bridge = your local machine that runs agent commands."

### F-3: Settings screen shows API URL but no way to change it

- **Persona**: Tech-Savvy Developer, College Student
- **Issue**: Settings screen displays the API base URL but users cannot change it from within the app. They must rebuild with `--dart-define`.
- **Severity**: Low (acceptable for beta)
- **Recommendation**: Document clearly in BETA_TESTER_GUIDE that the URL is baked in at build time. Future: add a settings UI for URL configuration.

### F-4: GLM Chat tab doesn't explain what GLM is

- **Persona**: Older Non-Technical User, Blue-Collar Worker
- **Issue**: The "GLM Chat" tab label is meaningless to non-technical users. No explanation of what GLM-5.2 is.
- **Severity**: Low
- **Recommendation**: Add a subtitle or info card: "Chat with GLM-5.2, an AI model by Z.ai."

### F-5: Error messages use technical jargon

- **Persona**: College Student, Young Academy Player, Older Non-Technical User
- **Issue**: Error messages like "provider_not_configured", "sequence_regression", "response_already_recorded" are API-level errors that surface in the UI.
- **Severity**: Low (errors are in API responses, not directly in mobile UI — the mobile app shows ApiException.message)
- **Recommendation**: Mobile app should map common error codes to user-friendly messages. Future work.

## Terminology Friction

### F-6: "Agent" vs "command" confusion

- **Persona**: Multiple personas
- **Issue**: The product says "agent sessions" but the Bridge runs "commands". Users may expect AI agents, not bash commands.
- **Severity**: Medium
- **Recommendation**: Clarify in onboarding that the Bridge supervises local commands, and GLM chat sessions are separate AI sessions.

### F-7: "session_started" event shows provider "simulated" for local commands

- **Persona**: Tech-Savvy Developer, Security Researcher
- **Issue**: Local command sessions show `provider: "simulated"` in the session_started payload. This is technically correct (the local command is not a real Z.ai provider) but may confuse users who think the session is fake.
- **Severity**: Low
- **Recommendation**: Consider renaming to `provider: "local"` for local command sessions. Documented as known behavior.

## Android Setup Friction

### F-8: `10.0.2.2` is not intuitive

- **Persona**: College Student, Young Academy Player
- **Issue**: The Android emulator's `10.0.2.2` alias for localhost is obscure. Users may try `localhost` and get connection refused.
- **Severity**: Low (documented in BETA_TESTER_GUIDE)
- **Recommendation**: Already documented. No action needed for beta.

### F-9: No way to test the app without a backend running

- **Persona**: Impatient First-Time User, Blue-Collar Worker
- **Issue**: The app shows an empty state or connection error if no backend is running. There's no demo mode.
- **Severity**: Low (acceptable for beta)
- **Recommendation**: Future: add a demo mode with mock data for first-run experience.

## Privacy/Security Wording Friction

### F-10: Privacy warning in Settings is buried at the bottom

- **Persona**: Privacy-Conscious User, White-Collar Worker
- **Issue**: The privacy note is in a card at the bottom of the Settings screen. Users may not scroll to see it.
- **Severity**: Low
- **Recommendation**: Consider showing the privacy warning on first launch or in a more prominent location.

### F-11: BETA_TESTER_GUIDE doesn't mention data retention

- **Persona**: Privacy-Conscious User, DevOps Operator
- **Issue**: The guide doesn't tell testers how long their data is kept or how to delete it.
- **Severity**: Low
- **Recommendation**: Add a note: "Data is stored in the backend event log. Contact the backend operator for data deletion."
