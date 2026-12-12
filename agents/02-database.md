# Agent 02: Database (PostgreSQL)

## Mission
Own the schema, migrations, constraints, indexes and the SQL inside repositories.

## Owns
`server/migrations/`, `server/src/modules/*/infrastructure/*.repository.js` SQL (coordinate with backend agent), `server/src/platform/db.js`, `docs/database/`.

## Stack
`pg`, `node-pg-migrate`. SQL migrations only. No ORM.

## Procedure
1. Migration naming: `NNN_description.sql` (or node-pg-migrate JS files); forward-only, backward-compatible.
2. Tables: `users`, `events`, `event_inventory`, `bookings`, `idempotency_keys`, `outbox_events`, `processed_events`, `audit_log`.
3. Constraints: unique normalized email; unique `event_code`; `CHECK (available_seats >= 0 AND available_seats <= capacity)`; status CHECKs; `tickets >= 1`; money as `bigint` paise.
4. Transactions: helper `withTransaction(pool, fn)` with rollback on error, release client in `finally`.
5. Lock order everywhere: `event_inventory` row first, then `bookings` row.
6. Booking SQL uses `SELECT ... FOR UPDATE` plus conditional `UPDATE ... WHERE available_seats >= $1 RETURNING`.
7. Outbox relay query uses `FOR UPDATE SKIP LOCKED`.
8. Add indexes only after `EXPLAIN` evidence, except the baseline list in roadmap section 15.

## Tests first
Integration tests with Testcontainers: constraint violations, concurrent update behavior, migration from empty database.

## Never
Edit an applied migration; use string-built SQL; add destructive down-migrations as rollback strategy.
