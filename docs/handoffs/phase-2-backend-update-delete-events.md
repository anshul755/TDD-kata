# Handoff: Phase 2 / backend / update-delete-events

- Date: 2026-12-12
- Branch / worktree: current branch / `D:\TDD Kata`
- Commits:
  - `8021305 test(events): update and delete rules`
  - `feat(events): update and soft delete` (this handoff is included in the feature commit)

## What was done
Implemented authenticated admin event updates and soft deletes. Catalog locks its event row first, validates partial changes, checks confirmed bookings through Booking's internal API before changing a start time, and writes update/delete events into its own outbox transaction. Capacity remains Inventory-owned and is rejected in PUT. Booking now owns its bookings table and confirmed-count query endpoint, with no cross-service foreign keys. Gateway forwards PUT and DELETE, including 204 responses.

## Tests (real command output summary)
- Command: `npm test --prefix services/event-catalog`
- Passed / failed / skipped: 6 suites, 35 tests passed.
- Command: `npm test --prefix services/booking`
- Passed / failed / skipped: 1 suite, 2 tests passed; migration ran against the Booking test database.
- Command: `npm test --prefix server -- --runTestsByPath test/events-gateway.test.js`
- Passed / failed / skipped: 1 suite, 5 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: passed.

## Contracts changed (OpenAPI, event schemas, migrations)
OpenAPI `UpdateEventRequest` no longer accepts `capacity`; Event Catalog emits `EventUpdated`/`EventDeleted` locally. Booking migration `001_bookings.sql` owns booking records and indexes in its own database. Booking's internal confirmed-count endpoint is authenticated with the service token.

## Open questions / risks
The internal Booking endpoint is a synchronous query and must be available for start-time changes. The Catalog test injects a Booking client double; Booking integration tests separately verify confirmed versus cancelled rows from the Booking database.

## What the next agent must do
Continue Booking service commands and saga work inside `services/booking`; keep Catalog isolated from Booking persistence. Ensure deployment config supplies the same dedicated internal service token to Booking and Event Catalog.

## Files touched (must be within own ownership)
`docs/api/openapi.yaml`; `server/src/routes/events.js`; `server/test/events-gateway.test.js`; `services/event-catalog/**`; `services/inventory/src/app.js`; `services/inventory/src/modules/inventory/infrastructure/postgres-inventory.repository.js`; `services/booking/**`; `services/event-catalog/test/create-event.api.integration.test.js`.
