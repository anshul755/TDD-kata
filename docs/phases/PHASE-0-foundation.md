# Phase 0: Engineering foundation

**Goal:** Reproducible repo with Postgres, Redis, Kafka, API, worker and client scaffolds, CI and a green baseline.

**Agents involved:** orchestrator, architect, devops-ci, backend, frontend, database, qa-tdd

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Fresh Git repo; commit roadmap + AGENTS.md + agents/ first.
- [ ] Architect: domain analysis, quality attributes, first ADRs (ADR-001..018), OpenAPI skeleton, event envelope schema.
- [ ] DevOps: `docker-compose.yml` (postgres, redis, kafka KRaft, server, worker, client), healthchecks, `.env.example`, `.gitignore`, ESLint/Prettier, CI skeleton.
- [ ] Backend: Express app factory (`app.js`), `server.js`, `worker.js` stub, Zod config, pino logger, request-id middleware, error handler, `/health/live`, `/health/ready`, graceful shutdown.
- [ ] Database: `node-pg-migrate` setup, migration 001 (extensions, `users`), `withTransaction` helper.
- [ ] Frontend: Vite + React + Tailwind + Router + TanStack Query scaffold, layout shell.
- [ ] QA: Jest + Supertest + Testcontainers helpers, Vitest + RTL setup, Playwright config.

## Tests to write first (RED)
- `GET /health/live` returns 200 (Supertest).
- `GET /health/ready` returns 503 when Postgres unreachable and 200 when up.
- Config rejects missing `JWT_SECRET` and `DATABASE_URL`.
- Error handler returns `{ code, message, requestId }` and no stack trace.
- Client renders the app shell (RTL smoke test).

## Exit criteria
Fresh clone: `docker compose up -d`, migrations apply, API/worker/client start, lint + unit + smoke tests + build pass in CI, no secrets committed.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator (agents/00-orchestrator.md). Execute docs/phases/PHASE-0-foundation.md. Produce tickets in docs/backlog.md, then run the specialist agents in this order: architect, devops-ci, database, backend, frontend, qa-tdd. JavaScript only. Enforce red-then-green commits and write handoff notes.
```
