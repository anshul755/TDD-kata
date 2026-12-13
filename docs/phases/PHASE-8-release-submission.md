# Phase 8: Release and submission

**Goal:** Reproducible, honest, complete submission. Covers R10 and the Incubyte checklist.

**Agents involved:** docs-release, devops-ci, security-reviewer, orchestrator

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Clean-clone test: follow the README exactly on a fresh machine or container.
- [ ] README with screenshots and **My AI Usage** section (human supplies the facts).
- [ ] Real test and coverage reports in `docs/testing/reports/`.
- [ ] Export all Codex sessions into `prompts/`, unedited except allowed redactions.
- [ ] Final secrets, access-control and dependency review.
- [ ] Optional: deploy and run smoke tests.
- [ ] `git bundle create <your-full-name>.bundle --all` and `git bundle verify <your-full-name>.bundle`, or public repo URL.

## Tests to write first (RED)
- Clean, isolated migration run from empty for every service database.
- Full suite green on a clean clone.

## Exit criteria
Another engineer can reproduce the system, inspect the history and understand the decisions; every checklist item in roadmap section 20 is ticked.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-8-release-submission.md. Verify a clean deployment of each independent microservice and its database, run the docs-release agent, then verify every README claim against real evidence. Do not consolidate services into a monolith.
```
