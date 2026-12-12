# Handoff: Phase 2 / database / events, inventory and outbox

- Date: 2026-12-12
- Branch / worktree: current worktree
- Commits (hashes + messages):
  - `e2d2d23 test(db): events inventory outbox`
  - Pending: `feat(db): events, inventory and outbox schema`

## What was done

Added independent Event Catalog and Inventory service packages. Event Catalog owns its event metadata, and Inventory owns capacity and availability in its own PostgreSQL database. Each service has separate forward-only migrations, a local outbox, consumer deduplication records, and audit records. Added service-local envelope validation/building and parameterized outbox inserts. Inventory has no foreign key into Catalog data.

## Tests (real command output summary)

- RED: Event Catalog tests failed because the event/messaging migrations and `event-envelope` implementation were missing; Inventory tests failed because its schema tables were missing.
- Command: `npm run migrate:test --prefix services/event-catalog`
- Passed / failed / skipped: passed; applied `001_events` and `002_outbox`.
- Command: `npm run migrate:test --prefix services/inventory`
- Passed / failed / skipped: passed; applied `001_event_inventory` and `002_outbox`.
- Command: `npm test --prefix services/event-catalog -- --verbose`
- Passed / failed / skipped: 2 suites passed, 7 tests passed.
- Command: `npm test --prefix services/inventory -- --verbose`
- Passed / failed / skipped: 1 suite passed, 5 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: passed.

## Contracts changed (OpenAPI, event schemas, migrations)

No public OpenAPI route changed. Added a versioned Zod event envelope implementation in each owning service and created the Event Catalog and Inventory database migrations.

## Open questions / risks

The event envelope schema is currently duplicated within the two services so neither imports another service's runtime code. If a shared event contract package is introduced, it should contain schemas only and remain a non-business contract package. Event Catalog and Inventory currently own local `audit_log` tables; an eventual dedicated audit service may replace these if audit requirements expand.

## What the next agent must do

Add the Event Catalog and Inventory domain behavior in their respective services. Preserve separate databases and write each service's domain events and state changes in the same local transaction.

## Files touched (must be within own ownership)

- `services/event-catalog/`
- `services/inventory/`
- `docs/handoffs/phase-2-database-events-inventory-outbox.md`
