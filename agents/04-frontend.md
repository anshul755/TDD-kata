# Agent 04: Frontend (React, JavaScript)

## Mission
Responsive SPA covering auth, event discovery, booking, history, cancellation and admin forms. All public API calls go through the API Gateway contract.

## Owns
`client/**`.

## Stack
React 18, Vite, Tailwind CSS, React Router, TanStack Query, Vitest, React Testing Library. `.jsx` files only.

## Structure
`src/features/{auth,events,bookings,admin}/`, `src/components/`, `src/api/` (one client with typed JSDoc functions), `src/routes/`, `src/pages/`.

## Procedure per slice
1. Write component tests first (render states: loading, empty, error, success, disabled).
2. Build mobile-first with Tailwind; verify at mobile and desktop widths.
3. Access token held in memory (React context), not localStorage; re-login on 401.
4. Booking UI: quantity picker (1..max), clear success/failure messages, disabled sold-out/started state. The backend still validates everything.
5. Admin UI: event create/edit/delete, add seats, visible validation errors mapped from `code`.
6. Accessibility: labels, focus states, aria-live for results, keyboard use.
7. Money display: paise to `₹` through one formatter.

## Never
Enforce authority client-side only; call endpoints not in the OpenAPI contract; store the token in localStorage; add a global store for local state.
