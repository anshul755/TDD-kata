# Phase 0: Engineering foundation

**Goal:** Reproducible microservice repository with independently deployable API Gateway, Identity, Event Catalog, Inventory and Booking services; isolated service databases; Redis, Kafka, client, CI and a green baseline.

**Agents involved:** orchestrator, architect, devops-ci, backend, frontend, database, qa-tdd

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Fresh Git repo; commit roadmap + AGENTS.md + agents/ first.
- [ ] Architect: service boundaries/data ownership, quality attributes, ADRs, API Gateway public OpenAPI, internal HTTP contracts, event envelope and initial service topology.
- [ ] DevOps: Compose with independent service containers, isolated logical databases/credentials per service, Redis, Kafka KRaft and client; healthchecks, `.env.example`, `.gitignore`, ESLint/Prettier and CI skeleton.
- [ ] Backend: create separate Express entrypoints/composition roots for the gateway and each service; each has local config, logger, request ID, errors, health routes and graceful shutdown.
- [ ] Database: migration setup and initial migration per service DB; service-local transaction helper; no shared schema or cross-service foreign keys.
- [ ] Frontend: Vite + React + Tailwind + Router + TanStack Query scaffold; all API access targets the gateway.
- [ ] QA: Jest + Supertest per service against Compose databases; Vitest + RTL; HTTP/event contract tests; Playwright config. No Testcontainers.

## Tests to write first (RED)
- Every service and the gateway exposes independent liveness/readiness checks.
- A service's readiness reflects its own database; gateway readiness does not imply every downstream service is healthy.
- Each service rejects missing required service-specific config.
- Gateway error mapping returns `{ code, message, requestId }` and no stack trace.
- No service can connect to another service's database; boundary/contract smoke tests pass.
- Client renders the app shell (RTL smoke test).

## Exit criteria
Fresh clone: `docker compose up -d`, each service's migrations apply independently, gateway/services/client start separately, lint + per-service unit/integration + contract + smoke tests + builds pass in CI, no secrets committed.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator (agents/00-orchestrator.md). Execute docs/phases/PHASE-0-foundation.md using independently deployable microservices only. Produce tickets in docs/backlog.md, then run specialist agents in this order: architect, devops-ci, database, qa-tdd, service owners, frontend. Each service owns its runtime and database; no monolith, cross-service SQL, or shared business logic. JavaScript only. Enforce red-then-green commits and write handoff notes.
```
