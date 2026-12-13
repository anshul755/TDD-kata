# Handoff: phase 2 / backend / demo catalog

- Date: 2026-12-13
- Branch / worktree: master / D:\\TDD Kata
- Commits present for this slice:
  - `7bbd89b test(events): add demo catalog and broad category filters`
  - `85825fe test(client): disclose demo ticket inventory`
  - `2d7eacf test(events): guard demo seed targets`
  - `017274e feat(events): seed sample Indian listings with published showtimes and skip expired events`
  - `dff5deb feat(events): add a repeatable local seed command and refresh catalog cache`
  - `a5160ce feat(client): label sample bookings and show all demo categories`

## What was done

- Verified the development Event Catalog has 20 active upcoming demo listings spanning 12 categories: Cinema, Comedy, Exhibitions, Experiences, Festivals, Food & Drink, Music, Nightlife, Social, Sports, Theatre and Workshops.
- Confirmed all 20 have corresponding Inventory rows, all initially available, with no negative or over-capacity values.
- Reran the local-only idempotent seed command. It skipped 20 existing event codes and created 0 duplicates.
- Rebuilt the Event Catalog and client Compose images; all app services are healthy.
- Client explicitly labels sample ticket availability as demo-only and exposes quick filters for the additional categories.
- Demo event titles/dates are based on public listing examples; prices and capacities are local sample values and do not represent official ticket inventory.

## Tests (real command output summary)

- `npm test -- --run --maxWorkers=1` (from `client/`): 12 files passed, 64 tests passed.
- `npm test --prefix services/event-catalog`: 14 suites passed, 94 tests passed.
- `npm run lint`: passed.
- `npm run build --prefix client`: passed.
- Compose database verification: 20 future active events across 12 categories; 20 matching Inventory rows; 0 seat invariants violated.
- Playwright was not rerun in this slice; the previous attempt could not launch Chromium (`spawn UNKNOWN`).

## Contracts changed (OpenAPI, event schemas, migrations)

None.

## Open questions / risks

These listings are demo content only. Their sample capacities and prices must not be presented as official or bookable entry for the named third-party events. Real ticket sales still require authorized organizer inventory.

## What the next agent must do

For local demo setup, rebuild the Event Catalog image and run `npm run seed:demo` with `NODE_ENV=development` and `DEMO_SEED_CONFIRM=LOAD_DEMO_DATA` inside the Event Catalog container. The script refuses non-local databases and production mode.

## Files touched (must be within own ownership)

- `services/event-catalog/scripts/demo-events.js`
- `services/event-catalog/scripts/demo-schedule.js`
- `services/event-catalog/scripts/seed-demo-events.js`
- `services/event-catalog/package.json`
- `services/event-catalog/src/modules/events/__tests__/demo-events.test.js`
- `client/src/features/events/EventsPage.jsx`
- `client/src/features/events/__tests__/immersive-discovery.test.jsx`
- `client/src/styles.css`
- `docs/handoffs/phase-2-backend-demo-catalog.md`
