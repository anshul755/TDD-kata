# Handoff: phase-8 / frontend / dropdowns-and-banner

- Date: 2026-12-13
- Branch / worktree: main (uncommitted working tree; `.git/index.lock` creation is blocked in the sandbox)
- Commits (hashes + messages): Pending user/host commit (TDD red tests were written and verified failing before implementation)

## What was done

- Removed the yellow `.admission-notice` banner (`"Reservations here do not grant entry."`) from `EventsPage.jsx` and `BookingDialog.jsx`, along with unused exports (`admissionNotice`, `hasSimulatedInventory`) in `event-copy.js` and unused `.admission-notice` rules in `styles.css` and `appearance.css`.
- Replaced the native `<select>` sort control in `EventsPage.jsx` with a new accessible `SelectMenu` component (`client/src/components/SelectMenu.jsx`) using WAI-ARIA `combobox` / `listbox` / `option` semantics, animated SVG chevron, selected checkmark indicator, outside-click dismissal, smooth open/close CSS transitions (`opacity`, `transform`, `visibility`, `inert`), and keyboard navigation (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape`, `Tab`).
- Extracted shared `DropdownChevron`, `DropdownCheck`, and `useDropdownMenu` behavior in `SelectMenu.jsx` and applied it to the header city selector in `Layout.jsx`, upgrading `.location-button`, `.city-menu`, and shared `.dropdown-menu` / `.dropdown-option` styles across light and dark themes.
- Updated `CategoryRail.jsx` and `appearance.css` so overflowing category chips fade smoothly at the scroll edges (`can-scroll-left` / `can-scroll-right` CSS mask gradients), scroll buttons use centered SVG chevrons (`42x42` desktop / `36x36` mobile) with `10px` grid spacing (`auto minmax(0, 1fr) auto`), and keyboard navigation keeps selected chips clear of the fade zone.
- Rebuilt and restarted the running `client` Docker container (`docker compose up -d --build client`) so `http://localhost:5173` serves the updated UI.

## Tests (real command output summary)

- Command: `npm test --prefix client -- --maxWorkers=2`
- Passed / failed / skipped: 14 test files passed (77 tests passed, 0 failed, 0 skipped)
- Command: `npm run lint` -> exited with code 0
- Command: `npx prettier --check` (all modified/added client files) -> exited with code 0
- Command: `npm run build --prefix client` -> exited with code 0 (`dist/` built)

## Contracts changed (OpenAPI, event schemas, migrations)

- None.

## Open questions / risks

- If the local client is currently running inside Docker Compose, rebuild the `client` container (`docker compose up -d --build client`) so the running browser session picks up the bundle changes.

## What the next agent must do

- Stage and commit the test and implementation changes outside the sandbox if git commits are desired.

## Files touched (must be within own ownership)

- `client/src/components/SelectMenu.jsx`
- `client/src/components/Layout.jsx`
- `client/src/components/discovery-controls.test.jsx`
- `client/src/features/events/CategoryRail.jsx`
- `client/src/features/events/EventsPage.jsx`
- `client/src/features/events/__tests__/immersive-discovery.test.jsx`
- `client/src/features/bookings/BookingDialog.jsx`
- `client/src/utils/event-copy.js`
- `client/src/styles.css`
- `client/src/appearance.css`
- `docs/handoffs/phase-8-frontend-dropdowns-and-banner.md`
