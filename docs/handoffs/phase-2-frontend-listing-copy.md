# Phase 2 frontend handoff for listing copy

- Date 2026-12-13
- Branch main
- Test-first commit `3a78d5b`

## What changed

The client removes legacy listing and screening suffixes, boilerplate prefixes and the seed code prefix from visible event information. The same display rules cover event cards, the featured event, previews, checkout and confirmation, booking history and cancellation, and admin screens. The admin form restores the internal code prefix in its submitted payload so a metadata edit keeps the same code. The catalog and checkout show a short admission notice for simulated inventory.

The running local client was rebuilt. This change requires no database migration or seed reload. It leaves existing bookings and artwork lookups on the original identifiers.

## Verification

The discovery test initially failed against the previous catalog banner. After the update, `npm.cmd test --prefix client -- --maxWorkers=2` reported 14 files and 74 tests passed. ESLint passed. Docker built the client and reported it healthy.

A Chrome check with the 20 seed fixtures and stubbed API responses verified the listing titles, previews, checkout, booking history and admin form fields. It also checked the admission notice in the preview. It did not submit a booking or save an admin change.

## Contracts

No API, event or database contract changes.

## Files

Client event copy utility, discovery, bookings and admin components, styles, the discovery regression test and this handoff.
