# Handoff: Phase 2 / backend / inventory-add-seats

- Date: 2026-12-12
- Branch / worktree: current branch / `D:\TDD Kata`
- Commits:
  - `4b76903 test(inventory): add seats`
  - `feat(inventory): add seats` (this handoff is included in the feature commit)

## What was done
Added the authenticated admin add-seats route, strict integer validation, started/deleted event errors, and one Inventory transaction that locks the local Catalog event projection before updating Inventory and adding `SeatsAdded` to its outbox. Added JWT verification to Inventory and Gateway routing to Inventory. Catalog now seeds and refreshes Inventory's local metadata projection through an authenticated internal contract; there are no cross-service database reads or foreign keys.

## Tests (real command output summary)
- Command: `npm test --prefix services/inventory`
- Passed / failed / skipped: 4 suites, 23 tests passed; migrations applied to the test database.
- Command: `npm test --prefix services/event-catalog`
- Passed / failed / skipped: 8 suites, 74 tests passed.
- Command: `npm test --prefix server`
- Passed / failed / skipped: 6 suites, 28 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: passed.

## Contracts changed (OpenAPI, event schemas, migrations)
OpenAPI now documents `EVENT_STARTED` for add-seats. Inventory migration `003_event_catalog_projection.sql` adds Inventory-owned Catalog metadata for local locking and validation. Internal routes initialize and update that projection under the service token. `SeatsAdded` contains `eventId`, `seatsAdded`, `capacity`, and `availableSeats`.

## Open questions / risks
Catalog and Inventory have separate databases, so their local transactions cannot be atomic. Catalog synchronizes projection changes after its own commit; transient Inventory unavailability may leave the projection stale until a retry or future outbox consumer reconciles it. Add-seats correctly avoids cross-service SQL and serializes concurrent writers in Inventory.

## What the next agent must do
Keep the Catalog projection synchronized as Catalog event operations evolve. Add an idempotent outbox consumer/reconciliation path for `EventCreated`, `EventUpdated`, and `EventDeleted` when the messaging slice is implemented.

## Files touched (must be within own ownership)
`docs/api/openapi.yaml`; `server/src/routes/events.js`; `server/src/routes/gateway.js`; `services/event-catalog/src/container.js`; `services/event-catalog/src/modules/events/application/{create-event,update-event,delete-event}.use-case.js`; `services/event-catalog/src/modules/events/infrastructure/inventory-service.client.js`; `services/inventory/**`.
