# Contributing to GLM Command

> "Build one experience extremely well." — product brief

## Workflow

1. **Trunk-based.** Short-lived branches off `main`. Open a PR. Squash-merge.
2. **Conventional Commits.** `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`.
3. **Vertical slices.** Each PR should land a complete vertical slice where possible:
   - Bridge event emitted → Backend receives → DB stores → Realtime publishes → Mobile displays.
   - Don't open "add type for X" PRs without the surrounding context.
4. **Buildable at every milestone.** `pnpm build && pnpm typecheck && pnpm test && cargo check --all` must pass before merge.
5. **No dead code.** No unused imports. No placeholder implementations presented as complete. No fake integrations. If something is a stub, mark it `// STUB:` and link an issue.
6. **No simulated provider code in production paths.** Simulated providers are allowed in `dev/` mode only, declared via `ProviderAdapter.kind === "simulated"`.

## Phase discipline

The product brief defines 13 phases (0–12). Don't skip ahead. Each phase has a measurable exit criterion. The success metric for the MVP is:

> **Human-wait idle time prevented.**

If a change doesn't reduce agent idle time or improve operational confidence, it doesn't belong in the MVP.

## Code review checklist

- [ ] Conventional commit message
- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass
- [ ] `cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test --all` pass (if touching Rust)
- [ ] `flutter analyze && flutter test` pass (if touching Dart)
- [ ] No secrets in diff
- [ ] No new dependency without a documented reason in the PR description
- [ ] No new table without a documented query path
- [ ] If touching the protocol: event schema is versioned, backwards-compatible, and tested

## ADRs

Architecture decisions live in `docs/DECISIONS.md`. Add a new entry (numbered) for any non-trivial choice: tech stack, library, schema design, security tradeoff.

## Code of conduct

Be professional. Be kind. The product is hard enough.
