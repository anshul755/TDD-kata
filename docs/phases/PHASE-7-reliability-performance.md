# Phase 7: Reliability, security and performance verification

**Goal:** Collect real evidence for invariants and limits; fix measured bottlenecks only.

**Agents involved:** qa-tdd, security-reviewer, database, backend, devops-ci

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Full regression: unit, integration, API, contract, E2E, concurrency.
- [ ] Fault injection per service: owning Postgres DB down, Redis down, Kafka down, service timeout, relay crash, lost response, and saga recovery.
- [ ] Security review of all routes, negative tests, dependency and secret scans.
- [ ] k6 workloads with documented hardware, dataset, mix, concurrency, warm-up, duration, error classification.
- [ ] `EXPLAIN` on queries in the owning service DB; add indexes only with evidence.
- [ ] Connection pool budgets/timeouts documented per service.
- [ ] Check Inventory's local availability/reservation invariants and reconcile against Booking events/projections without cross-database SQL.

## Tests to write first (RED)
- Missing tests from matrix T01..T30 filled.
- Inventory invariant and cross-service reconciliation checks run after concurrency scenarios.
- Graceful shutdown drains each service and its service-owned relay/consumers.

## Exit criteria
Recorded real results and known limitations; no scale claim beyond measurements.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-7-reliability-performance.md across independently deployable microservices and their isolated databases. Tell qa-tdd to run everything and paste real output into docs/testing/reports/. Verify saga recovery and service boundaries; do not allow invented numbers.
```
