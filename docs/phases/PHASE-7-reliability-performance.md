# Phase 7: Reliability, security and performance verification

**Goal:** Collect real evidence for invariants and limits; fix measured bottlenecks only.

**Agents involved:** qa-tdd, security-reviewer, database, backend, devops-ci

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Full regression: unit, integration, API, contract, E2E, concurrency.
- [ ] Fault injection: Postgres down, Redis down, Kafka down, relay crash, lost response.
- [ ] Security review of all routes, negative tests, dependency and secret scans.
- [ ] k6 workloads with documented hardware, dataset, mix, concurrency, warm-up, duration, error classification.
- [ ] `EXPLAIN` on search/history queries; add indexes only with evidence.
- [ ] Connection pool budget and timeouts documented.
- [ ] Integrity SQL after load: `available_seats = capacity - SUM(confirmed tickets)` for every event.

## Tests to write first (RED)
- Missing tests from matrix T01..T30 filled.
- Integrity check test run after concurrency scenarios.
- Graceful shutdown drains requests and stops relay.

## Exit criteria
Recorded real results and known limitations; no scale claim beyond measurements.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-7-reliability-performance.md. Tell the qa-tdd agent to run everything and paste real output into docs/testing/reports/. Do not allow invented numbers.
```
