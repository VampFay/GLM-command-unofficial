# Persona: Impatient First-Time User

## Profile

- Technical level: Low (wants things to "just work")
- Device/context: Android phone
- Goal: See value within 5 minutes
- Patience: Very low — abandons if confused
- Likely misunderstandings: Everything technical

## Test Environment

- Backend mode: hosted (simulated)
- Token mode: not applicable
- Z.ai key: NOT RUN
- Bridge: NOT RUN
- Flutter: NOT RUN on device

## Tasks Performed

1. Read README.md (first 30 seconds)
2. Read BETA_TESTER_GUIDE.md (first 30 seconds)
3. Inspected mobile app structure (code review)

## Observations

- README starts with "GLM-5.2 (and successors) can work for hours on a codebase" — doesn't explain what the app does in simple terms
- README quickstart immediately jumps to `pnpm install` — lost a non-technical user
- BETA_TESTER_GUIDE Flow 1 (hosted) is better: "Install APK → enter URL → use app"
- But even Flow 1 mentions "API URL" and "API token" without enough context
- The app's empty state says "No sessions yet" — doesn't tell me what to do next
- GLM Chat tab is the most immediately understandable feature: "type prompt → get response"

## Bugs Found

- M-4: README says "GLM-4.6" instead of "GLM-5.2"

## UX Friction

- F-1: Quickstart is too developer-focused — lost me in 10 seconds
- F-3: Settings shows API URL but I can't change it
- F-9: No way to try the app without a backend running
- Empty state doesn't guide me to GLM Chat

## Security/Privacy Concerns

- None observed in 5 minutes

## Recommendation

Fix before public release. Add a "For Testers" section at the top of README.

## Persona Verdict

I opened the README, saw `pnpm install`, and almost left. The BETA_TESTER_GUIDE is better but still technical. If I'm a hosted tester with an APK, I need: 1) install app, 2) it works, 3) I see something useful. The GLM Chat tab is the quickest path to value. For beta with technical testers, it's OK. For public release, the onboarding needs serious simplification.
