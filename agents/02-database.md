# Agent 02: Database (PostgreSQL)

## Mission
Own service-isolated schemas, migrations, constraints, indexes and the SQL inside repositories.

## Owns
`services/*/migrations/`, `services/*/src/infrastructure/*.repository.js` SQL (coordinate with the owning service agent), service-local DB adapters, `docs/database/`.

## Stack
`pg`, `node-pg-migrate`. SQL migrations only. No ORM.

## Procedure
1. Migration naming: `NNN_description.sql` (or node-pg-migrate JS files); forward-only, backward-compatible.
2. Each service has its own database, credentials, migration history, and local tables. Identity owns `users`; Event Catalog owns event metadata; Inventory owns inventory/reservations; Booking owns bookings/idempotency/saga state. Each publisher owns an outbox; each consumer owns dedupe/projection tables.
3. Constraints: unique normalized email; unique `event_code`; `CHECK (available_seats >= 0 AND available_seats <= capacity)`; status CHECKs; `tickets >= 1`; money as `bigint` paise.
4. Transactions: helper `withTransaction(pool, fn)` with rollback on error, release client in `finally`.
5. Inventory alone locks or conditionally updates its own inventory rows; Booking never accesses Inventory tables.
6. Inventory reservation SQL uses a local transaction and conditional update/row lock plus a unique idempotency key.
7. Each service's outbox relay query uses `FOR UPDATE SKIP LOCKED` against that service's own database.
8. Add indexes only after `EXPLAIN` evidence, except the baseline list in roadmap section 15.

## Tests first
Integration tests with Docker Compose: constraint violations, concurrent update behavior, and migration from an empty database for each service in isolation. Add contract tests for cross-service identifiers and event payloads.

## Never
Edit an applied migration; use string-built SQL; add destructive down-migrations as rollback strategy; create cross-service foreign keys, joins, or shared schemas.
