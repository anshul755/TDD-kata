# Handoff: Phase 1 / Backend / Identity auth domain

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `14176ab test(auth): domain rules`
  - `feat(auth): domain value objects` (created after this handoff content)

## What was done
Adapted the requested `server/src/modules/auth/domain` location to the Identity microservice. Added pure domain value objects and policy for normalized email, user names, and passwords; fixed customer/admin role constants; a customer-only User factory; Identity-local `AppError`, `UnauthenticatedError`, and `ForbiddenError`; and the auth domain error types. Domain code does not import Express, PostgreSQL, or JWT packages.

## Tests (real command output summary)
- Red command: `npm run test:unit --prefix services/identity`
- Red result: failed because `src/modules/auth/domain/email` did not yet exist; the existing DB helper unit suite passed (5 tests).
- Green command: `npm run test:unit --prefix services/identity`
- Passed: `Test Suites: 2 passed (2); Tests: 27 passed (27)`.
- Gateway regression: `npm test --prefix server` -> `Test Suites: 5 passed (5); Tests: 21 passed (21)`.
- Lint: `npm run lint` -> passed.

## Contracts changed (OpenAPI, event schemas, migrations)
No public routes or API schemas changed. Identity domain errors use the existing OpenAPI codes `VALIDATION_ERROR`, `EMAIL_TAKEN`, and `INVALID_CREDENTIALS`.

## Open questions / risks
Email validation intentionally accepts a conventional ASCII address shape; internationalized addresses should be normalized to ASCII/Punycode at the input boundary if they become a product requirement. User values retain Email/UserName value objects until mapped by an application or persistence layer.

## What the next agent must do
Implement Identity registration and login use cases using these domain types, with Identity-owned repositories and the existing API Gateway contract. Keep auth behavior in Identity, not the gateway.

## Files touched (must be within own ownership)
- `services/identity/src/platform/errors.js`
- `services/identity/src/modules/auth/domain/**`
