# Handoff: Phase 2 / backend / create event

- Date: 2026-12-12
- Branch / worktree: current worktree
- Commits (hashes + messages):
  - `e3cb524 test(events): create event`
  - Pending: `feat(events): create event`

## What was done

Added Event Catalog value objects and event factory, PostgreSQL event persistence, admin-only create route, JWT verification, service composition, and an API Gateway proxy for `POST /api/events`. Added an authenticated versioned Inventory initialization endpoint and its PostgreSQL repository.

Event Catalog and Inventory have separate databases and local transactions. The create flow uses a compensating sequence: initialize Inventory first, then commit the Catalog event and `EventCreated` outbox row together. If Catalog persistence fails, it requests Inventory cleanup. This avoids a cross-service database transaction.

## Tests (real command output summary)

- RED: Event Catalog tests failed on missing event domain, use case, container, and Inventory client modules. Inventory tests failed on the missing repository and application. Gateway tests failed because the route proxy was absent.
- Command: `npm test --prefix services/event-catalog -- --verbose`
- Passed / failed / skipped: 6 suites passed, 24 tests passed.
- Command: `npm test --prefix services/inventory -- --verbose`
- Passed / failed / skipped: 2 suites passed, 9 tests passed.
- Command: `npm test --prefix server -- --runInBand`
- Passed / failed / skipped: 6 suites passed, 24 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: passed.

## Contracts changed (OpenAPI, event schemas, migrations)

No public OpenAPI contract changed. Implemented the existing `POST /api/events` contract at the Gateway and Event Catalog. Added internal Inventory HTTP routes `POST` and `DELETE /internal/v1/inventory/events` for initialization and compensation; these are service-to-service only.

## Open questions / risks

There is no distributed atomic commit across Catalog and Inventory. Cleanup is compensating and best-effort; failed cleanup is logged and attached to the original error. A durable provisioning saga/reconciler may be appropriate if this service flow needs crash recovery guarantees.

## What the next agent must do

Continue Catalog update/list/search features in Event Catalog and availability/reservation features in Inventory. Keep all storage access inside its owning service and route public requests through the Gateway.

## Files touched (must be within own ownership)

- `server/src/routes/`
- `server/src/server.js`
- `services/event-catalog/`
- `services/inventory/`
- `docs/handoffs/phase-2-backend-create-event.md`
