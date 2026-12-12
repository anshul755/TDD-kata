# Handoff: Phase 2 / backend / event-search

- Date: 2026-12-12
- Branch / worktree: current branch / `D:\TDD Kata`
- Commits:
  - `8654f62 test(events): list and search`
  - `feat(events): list and search upcoming events` (this handoff is included in the feature commit)

## What was done
Added authenticated Catalog listing and search with active/upcoming filtering, validated filters, inclusive date/price boundaries, wildcard escaping, stable sorting, and pagination totals. Catalog queries only its own event database. Because Inventory owns availability and has its own database, Catalog fetches the current page's availability through an authenticated batch endpoint in Inventory; Inventory reads those values directly from PostgreSQL on each call, with no cache. The Gateway now forwards GET list/search requests and their query strings.

## Tests (real command output summary)
- Command: `npm test --prefix services/event-catalog`
- Passed / failed / skipped: 8 suites, 74 tests passed.
- Command: `npm test --prefix services/inventory`
- Passed / failed / skipped: 2 suites, 10 tests passed.
- Command: `npm test --prefix server`
- Passed / failed / skipped: 6 suites, 27 tests passed.
- Command: `npm run lint`
- Passed / failed / skipped: passed.

## Contracts changed (OpenAPI, event schemas, migrations)
Clarified that search dates accept ISO dates or datetimes, date-only `dateTo` covers the full UTC day, and list pagination errors return `VALIDATION_ERROR`. Added internal batch read `GET /internal/v1/inventory/events?eventIds=...`, returning `{ items: [{ eventId, capacity, availableSeats }] }`.

## Open questions / risks
The batch availability read requires the Inventory service. Catalog returns `SERVICE_UNAVAILABLE` if it cannot retrieve a complete availability page.

## What the next agent must do
Keep availability reads on the Inventory service contract; do not query Inventory's database from Event Catalog. If gateway tests evolve, preserve the query string and bearer/request-id headers when proxying discovery requests.

## Files touched (must be within own ownership)
`docs/api/openapi.yaml`; `server/src/routes/events.js`; `server/test/events-gateway.test.js`; `services/event-catalog/src/modules/events/**`; `services/event-catalog/src/app.js`; `services/event-catalog/src/container.js`; `services/event-catalog/test/search-events.api.integration.test.js`; `services/inventory/src/app.js`; `services/inventory/src/modules/inventory/infrastructure/postgres-inventory.repository.js`; `services/inventory/test/inventory-api.integration.test.js`.
