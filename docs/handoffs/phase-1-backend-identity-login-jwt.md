# Handoff: Phase 1 / Backend / Identity login and authorization

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `dc07ec0 test(auth): login and authorization`
  - `feat(auth): login with jwt and role guards` (created after this handoff content)

## What was done
Added Identity login using Argon2id verification and HS256 JWT issuance. Tokens include `sub`, `role`, configured issuer/audience, and expiration; verification pins the algorithm, issuer, audience, and injected clock. Unknown emails run one verification against a static Argon2id dummy hash, and unknown email/wrong password return the same `INVALID_CREDENTIALS` error. Added login request validation/route and local bearer-authentication and role middleware. JWT settings enter through Identity service config and are not read by the token service from process environment.

## Tests (real command output summary)
- Red command: `IDENTITY_TEST_DATABASE_URL=... npm test --prefix services/identity`
- Red result: missing JWT/login modules, `/login` returned 404, and the container lacked login/token wiring; 4 existing suites passed.
- Green command: `IDENTITY_TEST_DATABASE_URL=... npm test --prefix services/identity`
- Passed: `Test Suites: 9 passed (9); Tests: 60 passed (60)`.
- Requested gateway suite: `npm test --prefix server` -> `Test Suites: 5 passed (5); Tests: 21 passed (21)`.
- Lint: `npm run lint` -> passed.
- Argon2id smoke check: hash and verify succeeded; sensitive hash content was not printed.
- Compose `postgres` and `postgres-test` were healthy during the DB-backed run.

## Contracts changed (OpenAPI, event schemas, migrations)
No contract changes. Implemented the existing Identity `POST /api/auth/login` contract and error code. No migrations were needed.

## Open questions / risks
These auth middleware instances protect Identity-owned routes. The API Gateway still needs its own service-to-service forwarding for the public auth routes, and other owning services must enforce their authorization at their own boundaries rather than importing Identity source.

## What the next agent must do
Wire the fixed public login/register paths through the API Gateway to Identity using an HTTP contract. Add service-local token verification/authorization for protected routes in each service as those routes are implemented.

## Files touched (must be within own ownership)
- `services/identity/package.json`, `services/identity/package-lock.json`
- `services/identity/src/server.js`, `services/identity/src/container.js`
- `services/identity/src/middleware/{authenticate,require-role}.js`
- `services/identity/src/modules/auth/application/login.use-case.js`
- `services/identity/src/modules/auth/infrastructure/{jwt-token.service.js,argon2-password-hasher.js,dummy-password-hash.js}`
- `services/identity/src/modules/auth/presentation/{controller.js,routes.js,schemas.js}`
- `docs/handoffs/phase-1-backend-identity-login-jwt.md`
