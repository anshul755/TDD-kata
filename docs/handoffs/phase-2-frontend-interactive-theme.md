# Phase 2 frontend handoff

- Date 2026-12-13
- Branch main
- Failing test commit `28a3448`

## What changed

The client has a photo-led homepage with event search, category links and an improved type scale. The header city selector updates the existing venue query, preserves other filters and resets pagination. Login restores the destination query string. Theme preference follows the system until explicitly changed and stores only the chosen theme. The booking dialog and form surfaces support both palettes.

The built-in image generator produced the illustrative concert photo saved at `client/public/concert-night.jpg`. The prompt described a wide editorial photograph of a Mumbai concert crowd, violet and orange stage lighting, natural texture and no text, logos or identifiable performers.

## Verification

- The two new component tests failed before implementation because the controls were missing or disconnected.
- `npm.cmd test --prefix client` reported 14 test files and 72 tests passed.
- `npm.cmd run lint` exited 0.
- `docker compose up -d --build --no-deps --wait client` built the Vite bundle and reported the client healthy.
- Chrome confirmed the image, theme persistence on reload, homepage search, city changes, a 390px-wide viewport without horizontal overflow and the dark booking dialog with stubbed session and catalog responses. The smoke check did not submit a booking.

## Contracts

No API, event or database contract changes.

## Files

Client layout and theme controls, homepage, event discovery, login navigation, styles, tests and the local concert image.
