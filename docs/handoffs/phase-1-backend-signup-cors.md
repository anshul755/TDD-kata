# Handoff: phase 1 / backend / signup CORS

- Date: 2026-12-13
- Branch / worktree: master / D:\\TDD Kata
- Commits:
  - `a1703b1 test(gateway): allow loopback client origin`
  - Pending: `fix(gateway): allow loopback signup origin`

## What was done

The browser signup request used `http://127.0.0.1:5173`, while the API Gateway CORS default and `.env.example` allowed only `http://localhost:5173`. Updated the default allow-list to include both origins. The ignored local `.env` was absent; restored its existing non-displayed runtime settings from the healthy worker container and added both CORS origins. Compose services are healthy again.

No account was created. A body-less registration request reached validation and returned 400, confirming the browser origin can now reach the gateway and its Identity route.

## Tests (real command output summary)

- Command: `npm test -- --runInBand test/config.test.js test/security` (from `server/`)
- Passed / failed / skipped: 1 suite passed; 7 tests passed; 0 failed; 0 skipped.
- Command: `npm run lint` (repository root)
- Passed / failed / skipped: passed.
- Live checks: both browser origins received matching CORS allow-origin headers; `/health/ready` returned 200; empty registration body returned 400 with CORS header.

## Contracts changed (OpenAPI, event schemas, migrations)

None.

## Open questions / risks

This resolves the observed `Failed to fetch` cause for the two local frontend hostnames. Actual account creation was not attempted, to avoid creating an account with user-provided credentials.

## What the next agent must do

The user can retry signup in the existing browser tab. If registration returns a validation or duplicate-email response, inspect that response separately; transport and CORS are now verified.

## Files touched (must be within own ownership)

- `server/test/config.test.js`
- `server/src/platform/config.js`
- `.env.example`
- `docs/handoffs/phase-1-backend-signup-cors.md`
- Ignored local `.env` updated; not committed.
