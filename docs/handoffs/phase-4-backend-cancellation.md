# Handoff: Phase 4 / Backend / Booking Cancellation

- Date: 2026-12-12
- Branch / worktree: current shared worktree
- Commits:
  - `33c5ded test(bookings): cancellation`
  - `feat(bookings): cancel booking` (this handoff is included in that commit)

## What was done

Added authenticated owner-only Booking cancellation and API Gateway forwarding. Booking records a durable local cancellation saga, calls Inventory's idempotent release API, then updates its own booking row and outbox in a local transaction. Inventory conditionally restores seats and rejects any update that would exceed capacity. Cancellation attempts retain the injected-clock request time to allow safe saga retries after a delayed Inventory response. Admins can cancel their own bookings but cannot cancel another user's booking.

The prompt's cross-table single transaction and event-row lock cannot be used across independently owned databases. This implementation keeps transactions local to Booking and Inventory and uses the documented Phase 4 saga. When Booking finalization fails after Inventory commits a release, the Booking row remains confirmed with a pending saga; retry completes the transition while Inventory deduplicates the same reservation release. This is the durable consistency path in the documented architecture.

## Tests (real command output summary)

- Command: `npm test --prefix services/booking`
- Passed: 6 suites, 64 tests.
- Command: `npm test --prefix services/inventory`
- Passed: 4 suites, 23 tests.
- Command: `npm test --prefix server`
- Passed: 7 suites, 31 tests.
- Command: `npm run lint`
- Passed: ESLint.

## Contracts changed (OpenAPI, event schemas, migrations)

No OpenAPI changes; `POST /api/bookings/{id}/cancel` already exists. Added Booking migration `008_booking_cancellations.sql` for durable saga progress.

## Open questions / risks

Cancellation saga recovery is retry-driven; a background worker for stale pending cancellations remains a follow-up from the Phase 4 plan. A partially completed cancellation can temporarily show a confirmed Booking while Inventory has released the seats; the pending saga is the durable signal for recovery.

## What the next agent must do

Add a Booking-owned recovery worker for stale pending cancellation sagas and continue with the next planned lifecycle slice.

## Files touched (must be within own ownership)

- `services/booking/migrations/008_booking_cancellations.sql`
- `services/booking/src/modules/bookings/application/cancel-booking.use-case.js`
- `services/booking/src/modules/bookings/infrastructure/postgres-booking.repository.js`
- `services/booking/src/container.js`
- `services/booking/src/app.js`
- `services/booking/test/cancellation.integration.test.js`
- `services/booking/test/helpers/db.js`
- `services/inventory/src/modules/inventory/infrastructure/postgres-inventory.repository.js`
- `server/src/routes/bookings.js`
- `server/test/bookings-gateway.test.js`
