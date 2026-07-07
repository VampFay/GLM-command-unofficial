# Tester Onboarding Feedback

## Summary

The beta tester onboarding documentation is comprehensive but has a few gaps that would cause confusion for non-developer testers.

## What Works Well

1. **BETA_TESTER_GUIDE.md** has clear setup flows for both hosted and local testers.
2. **The feedback template** is well-structured with all necessary fields.
3. **Test cases** are concrete with exact commands.
4. **DEMO_SCRIPT.md** provides a clear 5-minute walkthrough.
5. **Settings/About screen** clearly shows the unofficial disclaimer.
6. **Issue templates** on GitHub are professional and guide users to provide useful information.

## What Needs Improvement

### 1. Quickstart is too developer-focused

- **Issue**: README quickstart assumes pnpm, Rust, Flutter knowledge.
- **Fix**: Add a "For Testers" section at the top of README that links directly to BETA_TESTER_GUIDE.md Flow 1 (hosted backend). Move the developer quickstart below.

### 2. No visual onboarding in the app

- **Issue**: First-time app users see an empty Command screen with no guidance.
- **Fix**: Add a first-run overlay or empty-state CTA: "No sessions yet. Ask your backend operator to start a session, or try the GLM Chat tab."

### 3. "Bridge" term is unexplained

- **Issue**: Session cards show "bridge: local-dev" but testers don't know what a Bridge is.
- **Fix**: Add a one-line explanation in BETA_TESTER_GUIDE: "Bridge = the program running on a local machine that supervises commands and sends events to the backend."

### 4. API URL configuration is unclear for hosted testers

- **Issue**: Hosted testers need to know their API URL but the guide doesn't explain how they'll get it.
- **Fix**: Add: "Your backend operator will provide you with an API URL (e.g., https://your-backend.example.com). The app is pre-configured with this URL."

### 5. No troubleshooting section

- **Issue**: Testers who get connection errors have no troubleshooting steps.
- **Fix**: Add a troubleshooting section to BETA_TESTER_GUIDE:
  - "Connection error" → check if backend URL is correct, check network
  - "401 Unauthorized" → API token may be required, contact operator
  - "Empty session list" → this is normal if no sessions have been created
  - "GLM Chat returns 503" → ZAI_API_KEY not configured on backend

### 6. Privacy policy link is missing from the app

- **Issue**: The Settings screen mentions privacy but doesn't link to the privacy policy.
- **Fix**: Add a link or reference to the privacy policy URL in the app.
