# Phase 4: Cancellation

**Goal:** Owner-only cancellation with exactly-once seat restoration. Covers R06, BR-005..007, T14..T17.

**Agents involved:** architect, qa-tdd, backend, frontend, database

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for `POST /api/bookings/:id/cancel`; codes `BOOKING_NOT_FOUND`, `NOT_BOOKING_OWNER`, `ALREADY_CANCELLED`, `EVENT_STARTED`.
- [ ] Booking service: verify owner/status/time in Booking DB, start durable cancellation saga, call Inventory's idempotent release API, then mark cancelled and write Booking's outbox locally. Add recovery for timeouts/crashes.
- [ ] Inventory service: restore seats exactly once in its own transaction and write its own outbox; never let Booking update Inventory tables.
- [ ] Frontend: cancel button only for eligible bookings, confirm step, refresh availability and history.

## Tests to write first (RED)
- Non-owner rejected, no state change (T14).
- Cancel before start: status cancelled, seats restored by booked quantity (T15).
- Cancel at/after start or second cancel: rejected, no extra seats (T16).
- Concurrent cancels: one transition, one restoration (T17).
- Failure between services is retried or compensated; no distributed transaction is used and no duplicate seat restoration occurs.
- Historical price and booking time unchanged.

## Exit criteria
Eligible cancellation restores the exact seat count once; history remains visible.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-4-cancellation.md across separate Booking and Inventory services. Write failing service-local, contract, idempotency, and concurrent-cancel saga tests first. No shared database transaction or cross-service SQL.
```
