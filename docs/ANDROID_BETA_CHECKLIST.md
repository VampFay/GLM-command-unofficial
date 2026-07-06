# Android Beta Testing Checklist

> Use this checklist to prepare and execute Android internal/closed beta testing via Google Play Console.

## Prerequisites

- [ ] Google Play Developer account ($25 one-time fee)
- [ ] GLM Command backend deployed (self-hosted, HTTPS URL)
- [ ] Android signing key created (see `docs/ANDROID_SIGNING.md`)
- [ ] Release AAB built (see `scripts/mobile/build-android-release-aab.sh`)
- [ ] Privacy policy hosted at a public URL (see `docs/PRIVACY_POLICY_DRAFT.md`)

## Step 1: Create the app in Play Console

- [ ] Go to [Play Console](https://play.google.com/console)
- [ ] Click "Create app"
- [ ] App name: **GLM Command**
- [ ] Default language: English (United States)
- [ ] App type: **App**
- [ ] Pricing: **Free**
- [ ] Accept declarations

## Step 2: Complete app content

- [ ] **Privacy policy URL**: Enter the URL where your privacy policy is hosted
- [ ] **Data safety form**: Fill in per `docs/GOOGLE_PLAY_DATA_SAFETY_NOTES.md`
- [ ] **Content rating questionnaire**: Complete at [IARC rating tool](https://play.google.com/console/u/0/developers/[your-account]/app/[your-app]/policy-content/rating)
  - No violence, sexual content, profanity, or controlled substances → expect "Everyone"
- [ ] **Target audience**: Select "13 and older" (developer tool)
- [ ] **News app**: No
- [ ] **Tracking declarations**: No (no SDKs that track across apps)
- [ ] **Government apps**: No
- [ ] **Financial features**: No
- [ ] **Ads**: No

## Step 3: App store listing

- [ ] Upload app icon (512x512 PNG)
- [ ] Upload feature graphic (1024x500 PNG)
- [ ] Upload 3-8 screenshots (see `docs/PLAY_STORE_DRAFT.md` for suggestions)
- [ ] Short description (80 chars max)
- [ ] Full description (see `docs/PLAY_STORE_DRAFT.md`)
- [ ] App category: Productivity or Developer Tools
- [ ] Tags: AI, developer tools, productivity

## Step 4: Upload signed AAB

- [ ] Build: `scripts/mobile/build-android-release-aab.sh https://your-backend.example.com`
- [ ] Go to Play Console → Production → Create new release
- [ ] Upload `app-release.aab`
- [ ] Release name: `0.1.0 (beta)`
- [ ] Release notes: See below

### Release notes template

```
GLM Command v0.1.0 — Closed Beta

This is the first closed beta release of GLM Command.

Features:
- Session list with live status cards
- Agent Live View with terminal output, event timeline, plan, decisions
- Decision Centre (option selection, reject, free-text)
- GLM-5.2 chat via Z.ai (requires backend with ZAI_API_KEY)
- Durable PostgreSQL backend support

Requirements:
- Self-hosted GLM Command backend (HTTPS)
- Backend must be running and accessible from the device

Known limitations:
- Server-side streaming buffering (not token-by-token)
- No push notifications
- No auth (backend must be secured by the operator)
- Flutter mobile only (no iOS yet)

This is an unofficial GLM/Z.ai client. Not affiliated with Z.ai.
```

## Step 5: Internal testing track

- [ ] Go to Testing → Internal testing
- [ ] Create a new release with the AAB
- [ ] Add testers by email (up to 100 internal testers)
- [ ] Share the opt-in URL with testers

## Step 6: Closed testing track (if required)

> **Important for new personal developer accounts**: Google may require 12+ opted-in testers in a closed testing track for 14 continuous days before allowing production access.

- [ ] Go to Testing → Closed testing
- [ ] Create a closed testing track (e.g., "Beta")
- [ ] Add 12+ testers (email list or Google Group)
- [ ] Testers must opt in via the Play Store URL
- [ ] Wait 14 continuous days with 12+ active testers
- [ ] After 14 days, production access may be granted

## Step 7: Tester instructions

Provide testers with:

1. **Backend URL**: `https://your-backend.example.com`
2. **Opt-in URL**: `https://play.google.com/apps/testing/com.vampfay.glmcommand`
3. **Instructions**:
   - Install the app from the opt-in link
   - The app is pre-configured with the backend URL (baked in via `--dart-define`)
   - Open the app → Command tab should show sessions
   - Try the GLM Chat tab to start a new GLM session
   - Settings tab shows the disclaimer + config info

4. **Known issues** to report:
   - UI freezes with very large outputs (>100 lines truncated)
   - WebSocket reconnect may lose events during brief disconnects
   - No offline support (requires constant backend connection)

## Step 8: Monitor + iterate

- [ ] Monitor crash reports in Play Console (Vitals → ANRs & crashes)
- [ ] Collect feedback via GitHub issues or email
- [ ] Iterate: fix bugs → bump version → upload new AAB → release to testing track

## Rollback plan

If a beta release has critical issues:

1. Go to Play Console → Testing → Internal/Closed testing
2. Select the problematic release
3. Click "Rollback" to the previous release
4. Testers will receive the previous version on their next app update

## Known beta limitations

- No push notifications (Phase 10+)
- No authentication (backend operator must secure the API)
- No offline cache (requires constant backend connection)
- No iOS support (Phase 11+)
- Terminal output capped at 100 lines
- Server-side streaming buffering (not token-by-token)
- Decision responses are one-per-decision (no revocation)
- No diff viewer for file changes
