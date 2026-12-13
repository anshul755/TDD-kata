# Phase 2 frontend handoff for category navigation

- Date 2026-12-13
- Branch main
- Failing test commit `92aa322`

## What changed

The event category row now has left and right scroll buttons that update when the row scrolls or resizes. Native swipe and trackpad scrolling remain available. Arrow keys move focus within the chips, Home and End reach either edge, and Enter or Space applies the existing URL-based category filter. The selected chip is revealed when restoring a category from the URL. The button scroll animation respects reduced motion.

## Verification

The Chrome test was red because the left scroll control did not exist. After the change it passed at a 390px viewport with stubbed auth and catalog data. It exercised both scroll buttons, the disabled edge states, End and Enter, the resulting category API request, the selected chip and the URL.

`npm.cmd test --prefix client -- --maxWorkers=2` reported 14 files and 74 tests passed. The first run during the parallel Docker build timed out waiting for the Book button in one test. `npm.cmd run lint` exited 0. Prettier passed for the changed source and test. Docker built the frontend and reported the local client healthy.

## Contracts

No API, event or database contract changes.

## Files

Client CategoryRail, EventsPage and appearance stylesheet, the Playwright category rail test and this handoff.
