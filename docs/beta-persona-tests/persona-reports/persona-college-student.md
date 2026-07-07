# Persona: College Student

## Profile

- Technical level: Intermediate (knows some CLI, has used APIs)
- Device/context: Android emulator on laptop
- Goal: Use GLM Command for project supervision
- Patience: Medium — will follow docs but gets confused by jargon
- Likely misunderstandings: "Bridge" concept, "provider" vs "model"

## Test Environment

- Backend mode: memory (local dev)
- Token mode: disabled
- Z.ai key: NOT RUN
- Bridge: local command
- Flutter: NOT RUN on device (code inspected)

## Tasks Performed

1. Read README quickstart
2. Read BETA_TESTER_GUIDE.md
3. Inspected mobile UI structure (code review)
4. Ran successful command via Bridge
5. Ran failed command via Bridge
6. Inspected session list + detail via curl
7. Inspected Settings/About screen (code review)

## Observations

- README quickstart is clear for developers but intimidating for students
- BETA_TESTER_GUIDE Flow 2 (local tester) is the right path for students
- "Bridge" term is confusing — student might think it's a network bridge, not a local daemon
- Session cards are clear and visual
- Settings/About screen has a good disclaimer
- Error messages from the API are technical ("provider_not_configured")

## Bugs Found

- M-2: BETA_TESTER_GUIDE uses `seq` which may not work on all shells

## UX Friction

- F-1: Quickstart is too developer-focused
- F-2: "Bridge" concept is unclear without reading docs
- F-4: GLM Chat tab doesn't explain what GLM is
- F-6: "Agent" vs "command" confusion

## Security/Privacy Concerns

- Privacy warning in Settings is at the bottom — student might not see it

## Recommendation

Release with caveat. Add a "For Students/Testers" section to README.

## Persona Verdict

As a student, I can follow the local tester guide if I read it carefully. The app UI looks clean and professional. The main confusion is the "Bridge" concept — I expected an AI agent, not a command supervisor. Once I understand that Bridge = local command runner, it makes sense. The GLM Chat tab is the feature I'm most excited about. Ready for beta if I have a hosted backend.
