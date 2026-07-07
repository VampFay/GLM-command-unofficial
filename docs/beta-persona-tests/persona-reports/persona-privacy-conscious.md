# Persona: Privacy-Conscious User

## Profile

- Technical level: Medium (understands data flows, reads privacy policies)
- Device/context: Android phone
- Goal: Understand what data is collected, stored, and shared
- Patience: High for reading docs
- Likely misunderstandings: May conflate backend operator with app developer

## Test Environment

- Backend mode: N/A (documentation review)
- Token mode: N/A
- Z.ai key: NOT RUN
- Bridge: N/A
- Flutter: NOT RUN on device

## Tasks Performed

1. Read PRIVACY_POLICY_DRAFT.md
2. Read SECURITY_HARDENING.md
3. Read THREAT_MODEL.md
4. Inspected Settings/About screen (code review)
5. Inspected API code for secret handling (code review)
6. Verified ZAI_API_KEY is not in any mobile file
7. Verified event log stores prompts/responses (code review)

## Observations

- Privacy policy is honest: "Event log may store session events, command output, prompts, model responses"
- ZAI_API_KEY is backend-only — verified in code, not in any Dart file
- No E2E encryption — documented honestly
- Event log stores data in plaintext — documented
- Privacy warning in Settings: "Do not paste API keys, passwords, or secrets into prompts"
- BETA_API_TOKEN is optional and never logged
- Secret scan script exists and passes
- No cookies, no Web Chat sync, no private endpoints

## Bugs Found

- F-10: Privacy warning in Settings is buried at the bottom

## UX Friction

- F-10: Privacy note should be more prominent
- F-11: BETA_TESTER_GUIDE doesn't mention data retention

## Security/Privacy Concerns

- Event log stores sensitive data in plaintext (documented)
- Backend operator can read all data (documented)
- No automatic redaction of secrets in event log (documented)
- No data retention policy enforcement (operator responsibility)

## Recommendation

Release with caveat. Make privacy warning more prominent in app.

## Persona Verdict

The privacy documentation is thorough and honest. I appreciate that the policy doesn't claim "zero data collection" — it clearly states what's stored and who can access it. The main concern is that prompts and command output are stored in plaintext, but this is clearly documented and users are warned. The ZAI_API_KEY isolation is excellent. I'd like to see the privacy warning more prominent in the app, but for a closed beta with informed testers, this is acceptable. Ready for beta.
