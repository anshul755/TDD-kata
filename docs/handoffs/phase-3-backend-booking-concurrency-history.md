# Handoff: Phase 3 / Backend / Booking concurrency and history

- Date: 2026-12-12
- Branch / worktree: current worktree
- Commits:
  - `7d9afb6 test(bookings): concurrency and history` (amended with final integration fixtures)
  - feature commit to follow in this task

## What was done

- Added the Booking public create-booking and authenticated booking-history routes, idempotency replay, Booking-local saga/confirmation/outbox persistence, and API Gateway forwarding for booking and history routes.
- Added an Inventory-owned reservation API and persistence so concurrency tests exercise real Inventory HTTP handling and its separate PostgreSQL test database. Inventory row updates are conditional and serialized in Inventory's local transaction; Inventory maintains its own reservation/outbox rows.
- Added the Catalog internal booking quote endpoint. Booking persists event name/code/start-time and price snapshots locally; GET `/api/bookings/me` returns those snapshots, including cancelled bookings, ordered newest first. There is no cross-service SQL join.
- Test-first RED was observed before implementation: the Booking test could not resolve `create-booking.use-case`, and the Gateway booking route returned 404.
- The 100-customer, 10-seat test asserts 10 successes, 90 insufficient-seat conflicts, inventory availability 0, 10 confirmed Booking rows, 10 booked tickets, 10 `BookingConfirmed` outbox rows, and after-test inventory/bookings integrity. Idempotency is tested with 20 parallel requests and real HS256 tokens.

## Tests (real command output summary)

- Command: `npm test --prefix services/booking` with `BOOKING_TEST_DATABASE_URL` and `INVENTORY_TEST_DATABASE_URL` set to their Compose test databases.
- Passed / failed / skipped: 5 suites passed; 53 tests passed.
- Command: `npm test --prefix services/inventory`
- Passed / failed / skipped: 4 suites passed; 23 tests passed.
- Command: `npm test --prefix server`
- Passed / failed / skipped: 6 suites passed; 29 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: ESLint passed.

## Contracts changed (OpenAPI, event schemas, migrations)

- Public paths and payloads continue to follow `docs/api/openapi.yaml`.
- Added Inventory migration `004_reservations.sql` for Inventory-owned reservation state.
- Booking migration `007_booking_saga_outbox.sql` adds durable saga state, Booking outbox, and event quote snapshot fields needed for booking history.
- Internal service contracts added for Catalog booking quotes and Inventory reserve/release.

## Open questions / risks

- A user UUID in Booking is an external Identity identifier with no cross-database FK. Tests issue valid customer JWT claims; they do not create user rows in Identity's separate database.
- Reconciliation compares Booking confirmed totals with Inventory reserved totals through separately issued queries, not a cross-service join.
- Service-to-service tokens and JWT settings must be populated in the local environment before launching all service processes.

## What the next agent must do

- Continue booking cancellation and saga recovery using idempotent Inventory release; ensure a durable retry path for pending sagas after process failure.

## Files touched (must be within own ownership)

- `server/src/routes/bookings.js`
- `server/src/routes/events.js`
- `server/src/routes/gateway.js`
- `services/booking/**`
- `services/event-catalog/src/app.js`
- `services/event-catalog/src/modules/events/infrastructure/postgres-event.repository.js`
- `services/inventory/**`
- `.env.example`
- `docs/handoffs/phase-3-backend-booking-concurrency-history.md`
