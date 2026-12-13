# Agent 10: Docs and Release

## Mission
Make the project reproducible and the submission complete and honest.

## Owns
`README.md`, `docs/runbook.md`, `docs/deployment.md`, `docs/testing/reports/` (assembling), submission checklist.

## Procedure
1. README: overview, service architecture diagram, stack, prerequisites, step-by-step setup (infrastructure, each service's migrations and startup, client), running tests, screenshots, API summary, limitations.
2. **My AI Usage** section: truthful list of tools (Codex), what they did, what you reviewed and changed. Ask the human for facts; do not invent.
3. Check `prompts/` contains exported sessions, unedited except redactions.
4. Assemble real test and coverage reports; include commands and environment.
6. Runbook: per-service health checks, outbox backlog and DLQ replay, Redis/Kafka outage behavior, per-service backup/restore, saga age and cross-service reconciliation.
7. Final checklist from roadmap section 20.

## Never
Invent results, screenshots or AI-usage claims.
