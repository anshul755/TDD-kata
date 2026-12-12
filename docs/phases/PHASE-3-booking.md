# Phase 3: Booking and inventory

**Goal:** Atomic booking with idempotency and no overselling. Covers R04, R05, BR-002..004, BR-008, BR-010, BR-011, T05..T13, T20, T24.

**Agents involved:** architect, qa-tdd, database, backend, frontend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for `POST /api/events/:id/book` + `Idempotency-Key`, `GET /api/bookings/me`; error codes `INVALID_QUANTITY`, `INSUFFICIENT_SEATS`, `EVENT_STARTED`, `EVENT_NOT_FOUND`, `IDEMPOTENCY_CONFLICT`.
- [ ] Database: `bookings`, `idempotency_keys` with unique (user_id, operation, key), fingerprint, stored response; indexes.
- [ ] Backend: `TicketQuantity`, `Money`, `CreateBookingUseCase` + `BookingTransaction` (BEGIN, idempotency acquire, lock inventory, check status/time/quantity with fresh clock, decrement, insert booking, insert outbox `BookingConfirmed`, store replay response, COMMIT), `ListMyBookingsUseCase`.
- [ ] Frontend: quantity picker, booking result messages, disabled sold-out/started state, My Bookings page.

## Tests to write first (RED)
- Quantity: zero, negative, fractional, string, huge value rejected; inventory unchanged (T05).
- More than available rejected (T06); at/after start rejected (T07).
- Valid booking stores required fields and snapshot price; seats deducted (T08).
- **100 parallel requests for 10 seats: exactly 10 confirmed, 90 rejected, 0 seats left** (T09).
- Forced insert failure rolls back seat decrement (T10).
- Same key + payload returns original booking, no duplicate (T11); same key + changed payload returns 409 (T12).
- Price change after booking leaves historical total unchanged (T13).
- Price/start-time update racing a booking is serialized (T20).
- Commit creates exactly one outbox row; rollback creates none (T24).

## Exit criteria
Valid bookings succeed; invalid ones mutate nothing; concurrency test proves no oversell using stored counts.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-3-booking.md. This is the core of the assessment: qa-tdd writes unit tests, then the Postgres integration and concurrency tests, before backend implements the transaction. Reject any implementation that does read-check-write outside a transaction.
```
