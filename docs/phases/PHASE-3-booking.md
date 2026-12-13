# Phase 3: Booking and inventory

**Goal:** Booking saga with idempotency and no overselling across independent Booking and Inventory services. Covers R04, R05, BR-002..004, BR-008, BR-010, BR-011, T05..T13, T20, T24.

**Agents involved:** architect, qa-tdd, database, backend, frontend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for `POST /api/events/:id/book` + `Idempotency-Key`, `GET /api/bookings/me`; error codes `INVALID_QUANTITY`, `INSUFFICIENT_SEATS`, `EVENT_STARTED`, `EVENT_NOT_FOUND`, `IDEMPOTENCY_CONFLICT`.
- [ ] Database: Booking DB owns `bookings`, `idempotency_keys`, and durable `saga_state`; Inventory DB owns `reservations` and availability. Separate migrations and credentials.
- [ ] Booking service: create pending saga/idempotency locally, request immutable Catalog quote, call Inventory's idempotent reservation API, then confirm/reject in a Booking-local transaction. Add retry/recovery and compensation for partial failure. Never access Inventory SQL.
- [ ] Inventory service: lock/update its own inventory atomically, deduplicate by reservation ID, and write its own outbox.
- [ ] API Gateway routes fixed booking routes to Booking; preserve the public response contract.
- [ ] Frontend: quantity picker, booking result messages, disabled sold-out/started state, My Bookings page.

## Tests to write first (RED)
- Quantity: zero, negative, fractional, string, huge value rejected; inventory unchanged (T05).
- More than available rejected (T06); at/after start rejected (T07).
- Valid booking stores required fields and snapshot price; Inventory reservation reduces availability (T08).
- **100 parallel requests for 10 seats: exactly 10 confirmed, 90 rejected, 0 seats left** (T09).
- Inventory failure after decrement rolls back its local transaction; Booking confirmation failure recovers or compensates the reservation (T10).
- Same key + payload returns original booking, no duplicate (T11); same key + changed payload returns 409 (T12).
- Price change after booking leaves the immutable Catalog quote snapshot unchanged (T13).
- Price/start-time update racing a booking follows quote version and Inventory eligibility contracts (T20).
- Each service commits exactly one local outbox row for its state transition; rollback creates none (T24).

## Exit criteria
Valid bookings succeed; invalid ones mutate nothing; concurrency test proves no oversell using stored counts.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-3-booking.md as separate Booking and Inventory microservices. qa-tdd writes unit, per-service Postgres integration, HTTP/event contract, concurrency, and saga recovery tests before implementation. Reject any shared DB transaction or cross-service SQL; Inventory must do atomic read-check-write only in its own local transaction.
```
