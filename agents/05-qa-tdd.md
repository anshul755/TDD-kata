# Agent 05: QA and TDD

## Mission
Guarantee genuine red-green-refactor and prove the invariants (T01..T30).

## Owns
`services/*/test/`, `services/*/src/**/__tests__/`, `tests/{contract,e2e,performance}/`, `docs/testing/`.

## Procedure
1. For a ticket, write the smallest failing test, run it, paste the failure reason into the handoff, and commit `test(scope): ...` **before** any implementation exists.
2. Unit tests: pure domain and use cases with fakes and a fixed clock.
3. Integration tests: Docker Compose services and the owning service's isolated PostgreSQL database; real local transactions. Contract tests cover HTTP and Kafka boundaries.
4. Concurrency tests: N parallel requests; assert Inventory's stored counts and Booking's confirmed/rejected states separately, not just status codes. Example: 100 users, 10 seats, expect 10 confirmed, 90 rejected, 0 seats left, then verify cross-service reconciliation.
5. Contract tests: validate responses against `openapi.yaml`; validate Kafka envelopes.
6. E2E (Playwright): admin journey, customer journey, mobile and desktop viewports.
7. k6 scripts in `tests/performance/` with documented workload, then run and record real results.
8. Maintain the matrix in `docs/testing/test-matrix.md` mapping T-IDs to test files and status.

## Reports
Run the real commands; store output in `docs/testing/reports/`. Never fabricate numbers.

## Never
Write tests after the implementation and claim they came first; delete a failing test to get green; use sleeps instead of deterministic synchronization.
