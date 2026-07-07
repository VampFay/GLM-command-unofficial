# GitHub Release Checklist

## Before Creating the Release

- [ ] All preflight checks pass (`scripts/release/preflight.sh`)
- [ ] Git tag created (`git tag v0.1.0-beta.1`)
- [ ] Tag pushed (`git push origin v0.1.0-beta.1`)
- [ ] Release notes drafted (`docs/RELEASE_NOTES_v0.1.0.md`)

## Creating the GitHub Release

1. Go to https://github.com/VampFay/GLM-command-unofficial/releases/new
2. Select the tag: `v0.1.0-beta.1`
3. Release title: `GLM Command v0.1.0-beta.1 — Closed Beta`
4. Description: paste from `docs/RELEASE_NOTES_v0.1.0.md`
5. **Mark as pre-release** (checkbox)
6. Attachments:
   - [ ] Do NOT attach keystores (`*.jks`, `*.keystore`)
   - [ ] Do NOT attach `.env` files
   - [ ] Do NOT attach `key.properties`
   - [ ] Optionally attach the debug APK (if useful for testers without Play Console access)
7. Links to include:
   - [ ] Link to `docs/BETA_TESTER_GUIDE.md`
   - [ ] Link to `docs/BETA_BACKEND_DEPLOYMENT.md`
   - [ ] Link to `docs/PRIVACY_POLICY_DRAFT.md`
8. Known limitations section (from release notes)
9. Click "Publish release"

## After Release

- [ ] Notify testers with the opt-in URL
- [ ] Monitor for crash reports in Play Console
- [ ] Monitor GitHub Issues for feedback
- [ ] Update CHANGELOG with the release date
