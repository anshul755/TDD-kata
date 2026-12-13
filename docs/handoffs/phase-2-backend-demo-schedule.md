# Handoff for phase 2, Event Catalog demo schedule

- Date 2026-12-13
- Branch `master` in the shared worktree
- Commits
  - `017274e test(events): cover published showtimes and skipping expired demo entries`
  - `320608c feat(events): seed sample Indian listings with published showtimes and skip expired events`
  - `de4113a test(events): verify local targets, inventory reuse and demo cache refresh`
  - `dff5deb feat(events): add a repeatable local seed command and refresh catalog cache`
  - `a5160ce feat(client): label sample bookings and show all demo categories`

## What was done

Codex extended a 12-listing seed and discovery changes already in progress in the workspace. The earlier tests were in `7bbd89b`, `85825fe` and `2d7eacf`. The user confirmed that the localhost Compose stack is for development. The seed used a process-local development setting and left the shared environment file unchanged.

Event Catalog checks for existing codes in its own database, skips started events and creates the remaining entries through its use case. Inventory receives capacity via its versioned HTTP endpoint. Catalog records each creation in its transactional outbox. The command waits for the optional Redis connection before refreshing the catalog version. The client shows a demo notice and offers all 12 category filters.

## Schedule sources

Eight shows use dates, venues and times checked on December 13, 2026. The times below are in India Standard Time. The seed stores UTC. Prices and seat counts are sample data throughout.

- [NCPA, Love, Death & Ketchup](https://www.ncpamumbai.com/event/love-death-ketchup) on December 26 at 6 pm.
- [Jaipur Music Stage](https://jaipurmusicstage.com/schedule) on January 14, 15 and 16, 2027 at 7:30 pm each evening.
- [NCPA, Mahakaal](https://www.ncpamumbai.com/event/mahakaal-the-play/) on January 17, 2027 at 3 pm.
- [India Art Fair public entry](https://indiaartfair.in/visit/faqs) on February 6, 2027 at 11 am.
- [NCPA, Raavanleela](https://www.ncpamumbai.com/event/raavanleela-4/) on February 16, 2027 at 7 pm.
- [NCPA, Darakht](https://www.ncpamumbai.com/event/darakht/) on March 16, 2027 at 7:30 pm.

## Tests and local verification

The schedule test failed for eight missing codes and three create calls instead of one. The command tests failed because nonlocal targets reached the pool, existing entries reached creation and the cache refresh ran without connecting. The first local load created 20 events and warned that the cache version did not increment. After the fix, repeat runs skipped all 20 with no Redis warning.

```text
npm.cmd run test:unit --prefix services/event-catalog -- demo-schedule.test.js
Tests:       2 failed, 2 total

npm.cmd run test:unit --prefix services/event-catalog -- demo-command.test.js
Tests:       5 failed, 5 total

npm.cmd test --prefix services/event-catalog
Test Suites: 14 passed, 14 total
Tests:       94 passed, 94 total

npm.cmd test --prefix client
 Test Files  12 passed (12)
      Tests  64 passed (64)

npm.cmd run lint
> event-ticket-booking-platform@1.0.0 lint
> eslint .

docker compose up -d --build --no-deps client
 Container tddkata-client-1 Started
```

ESLint exited 0. Prettier passed for the changed JavaScript, JSX and CSS. Vitest required a retry outside the sandbox after esbuild failed to spawn. A local check through the Catalog search use case and live Inventory API compared all fixture fields, including prices and seats, and queried Jaipur concerts. The check also fetched the built client and gateway health endpoint.

```text
upcoming 20 demo 20 categories 12
Matching catalog and inventory 20 Jaipur music shows 3
Client demo notice true filters true
Gateway ready 200
```

## Contracts changed

No API, event schema or database migration changes.

## Open questions and risks

This is a fixed snapshot. The other 12 listings are illustrative. No organizer inventory is connected, and no real admissions are issued. Browser checkout was not exercised.

## What the next agent must do

Refresh the sample schedule with new event codes as dates pass. Follow the README for local setup.

## Files touched

- `services/event-catalog/package.json` and scripts `demo-events.js`, `demo-schedule.js`, `seed-demo-events.js`
- Event Catalog tests `demo-events.test.js`, `demo-schedule.test.js`, `demo-command.test.js`
- `client/src/features/events/EventsPage.jsx` and `client/src/styles.css`
- `README.md` and this handoff
