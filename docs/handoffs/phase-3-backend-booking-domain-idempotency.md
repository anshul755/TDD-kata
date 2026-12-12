# Handoff: Phase 3 / Backend / Booking domain and idempotency storage

- Date: 2026-12-12
- Branch / worktree: current worktree
- Commits:
  - `07e6c5f test(bookings): domain rules`
  - feature commit to follow in this task

## What was done

- Added TicketQuantity validation, integer-safe total calculation, booking status and bookable/cancellable rules, stable SHA-256 request fingerprints, and optional IdempotencyKey validation.
- Added Booking-owned migration `006_idempotency_keys` and included the table in `resetDb`.
- Kept `user_id` as an external Identity UUID without a foreign key. The accepted microservice convention prohibits cross-service foreign keys; Identity owns users in a separate database.
- Wrote tests first and confirmed RED: expected missing domain module and missing idempotency table. The Booking test DB was reachable at the documented service URL even though Docker CLI could not connect to its engine.

## Tests (real command output summary)

- Command: `npm test --prefix services/booking` with `BOOKING_TEST_DATABASE_URL` set to the repository's documented local Booking test URL.
- Passed / failed / skipped: 3 suites passed; 30 tests passed. The initial run applied migration `006_idempotency_keys`.
- Command: `npm run lint`
- Passed / failed / skipped: ESLint passed.

## Contracts changed (OpenAPI, event schemas, migrations)

- Added `services/booking/migrations/006_idempotency_keys.sql`; public HTTP contract unchanged because this slice adds no route.

## Open questions / risks

- The requested FK to `users(id)` was intentionally omitted because the Identity users table is in a separate service database; adding the FK would violate the authoritative service-boundary rule.

## What the next agent must do

- Build the Booking application flow and idempotency persistence using Booking-local transactions and Inventory's HTTP contract; do not query Inventory storage directly.

## Files touched (must be within own ownership)

- `services/booking/migrations/006_idempotency_keys.sql`
- `services/booking/src/platform/errors.js`
- `services/booking/src/modules/bookings/domain/booking-rules.js`
- `services/booking/src/modules/bookings/domain/errors.js`
- `services/booking/src/modules/bookings/domain/fingerprint-request.js`
- `services/booking/src/modules/bookings/domain/idempotency-key.js`
- `services/booking/src/modules/bookings/domain/ticket-quantity.js`
- `services/booking/test/domain.test.js`
- `services/booking/test/helpers/db.js`
- `services/booking/test/idempotency-storage.integration.test.js`
- `docs/handoffs/phase-3-backend-booking-domain-idempotency.md`
