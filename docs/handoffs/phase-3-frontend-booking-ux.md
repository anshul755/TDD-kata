# Handoff: Phase 3 / Frontend / Booking UX

- Date: 2026-12-12
- Branch / worktree: current shared worktree
- Commits:
  - `e421280 test(client): booking ux`
  - `feat(client): booking dialog and my bookings` (this handoff is included in that commit)

## What was done

Added the client booking API adapter, an accessible booking dialog, and a responsive booking history page. The dialog creates a UUID idempotency key per attempt, reuses it on retry, rotates it when quantity changes, and invalidates event and booking queries after success. The events route opens this dialog from EventCard; the bookings route now renders the real query-backed history page.

## Tests (real command output summary)

- Command: `npm test --prefix client`
- Passed: 11 files, 49 tests.
- Command: `npm run build --prefix client`
- Passed: Vite production build.
- Command: `npm run lint`
- Passed: ESLint.

## Contracts changed (OpenAPI, event schemas, migrations)

None. Client calls the existing gateway endpoints documented in OpenAPI.

## Open questions / risks

The booking dialog expects the browser's `crypto.randomUUID()` support. Availability is refreshed after `INSUFFICIENT_SEATS`; the authoritative decision remains in Booking/Inventory services.

## What the next agent must do

Continue with the next planned booking lifecycle slice and keep the SPA calling only the API Gateway contract.

## Files touched (must be within own ownership)

- `client/src/api/bookings.js`
- `client/src/api/bookings.test.js`
- `client/src/features/bookings/BookingDialog.jsx`
- `client/src/features/bookings/MyBookingsPage.jsx`
- `client/src/features/bookings/__tests__/booking-ux.test.jsx`
- `client/src/features/events/EventsPage.jsx`
- `client/src/routes/AppRoutes.jsx`
- `client/src/features/auth/__tests__/auth-flows.test.jsx`

