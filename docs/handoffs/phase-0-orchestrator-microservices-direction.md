# Handoff: Phase 0 / Orchestrator / Microservices direction

- Date: 2026-12-12
- Branch / worktree: current checkout
- Commits (hashes + messages): not committed

## What was done
Made microservices the accepted architecture direction. Updated the root instructions so future user prompts and delegated agent prompts preserve independent service runtimes/databases, versioned boundaries, and no cross-service SQL. Revised the roadmap around API Gateway, Identity, Event Catalog, Inventory, and Booking services; updated service ownership, local outboxes, database-per-service, and booking/cancellation sagas. Updated role guidance, phase kickoff prompts, service-specific environment URLs, and local DB initialization for separate logical databases/credentials.

## Tests (real command output summary)
- Command: consistency search for monolith/shared-database references; `git diff --check`.
- Passed / failed / skipped: passed; remaining mentions prohibit monolith/shared database. No application tests were run because this task changed architecture guidance and infrastructure configuration only.

## Contracts changed (OpenAPI, event schemas, migrations)
No OpenAPI file was present to update. Architecture guidance now requires a versioned Inventory event topic and service-specific internal HTTP/event contracts. Added local PostgreSQL initialization SQL for separate service databases and roles; no application migrations were changed.

## Open questions / risks
The application services and gateway are not implemented yet. Local Compose database initialization scripts execute only when PostgreSQL data directories are empty; existing volumes need the service databases/roles provisioned separately.

## What the next agent must do
Implement Phase 0 as independently deployable services, provision isolated service/test databases, and make each service's runtime and CI independently operable. Do not consolidate service boundaries.

## Files touched (must be within own ownership)
- `AGENTS.md`, `README-FIRST.md`, `.env.example`, `docker-compose.yml`
- `docker/postgres/init-prod.sql`, `docker/postgres/init-test.sql`
- `agents/00-orchestrator.md` through `agents/10-docs-release.md`
- `docs/agent-workflow.md`, `docs/engineering-roadmap.md`, `docs/phases/PHASE-0-foundation.md` through `PHASE-8-release-submission.md`
