# Handoff: Phase 0 / Frontend / Client scaffold

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `95ef2df test(client): specify React scaffold behavior`
  - `feat(client): react scaffold` (created after this handoff content)

## What was done
Added the React/Vite client as an independent SPA. It calls the API Gateway using `VITE_API_URL`, keeps the access-token getter in memory, and contains placeholder public pages, responsive navigation, QueryClient/Router wiring, Tailwind, and the paise-to-INR formatter. The client does not call individual microservices.

## Tests (real command output summary)
- Red command: `npm test --prefix client`
- Red result: 4 suites failed to resolve the not-yet-created HTTP, money, layout, and route modules.
- Green command: `npm test --prefix client`
- Passed: `Test Files: 4 passed (4); Tests: 7 passed (7)`.
- Build: `npm run build --prefix client` -> Vite production build succeeded.
- Lint: `npm run lint` -> passed.

## Contracts changed (OpenAPI, event schemas, migrations)
None. The client uses the existing public API Gateway base URL convention and does not define service contracts.

## Open questions / risks
Pages are deliberate placeholders; feature journeys and API integration remain future slices. Root ESLint currently requires React `prop-types`, so this scaffold includes that dependency.

## What the next agent must do
Build client features against `docs/api/openapi.yaml` through the API Gateway only. Keep authentication tokens in memory and retain the service boundaries.

## Files touched (must be within own ownership)
- `client/**`
