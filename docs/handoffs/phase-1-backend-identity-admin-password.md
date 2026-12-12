# Handoff: Phase 1 / Backend / Identity admin provisioning and password change

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `0877ada test(auth): admin provisioning`
  - `feat(auth): admin seed and change password` (created after this handoff content)

## What was done
Adapted the requested Gateway/server script and auth paths to Identity, the user-data owner. Added a testable provisioning use case and Identity-local `create-admin` script/package command. Missing/invalid environment credentials fail before opening a pool; the script prints a safe static success message and never prints a password or hash. A new account is created as admin with `mustChangePassword=true`; an existing user is promoted without replacing their existing password. Repeated provisioning reuses the existing account. Added authenticated password change with current-password verification, password-policy validation, reuse rejection, hash update, and clearing `mustChangePassword`. Login already returns that persisted flag. Updated the OpenAPI change-password 400/401 examples to match behavior.

## Tests (real command output summary)
- Red command: `IDENTITY_TEST_DATABASE_URL=... npm test --prefix services/identity`
- Red result: provisioning and change-password modules/script were missing; change-password requests returned 404; 7 existing suites passed.
- Green command: `IDENTITY_TEST_DATABASE_URL=... npm test --prefix services/identity`
- Passed: `Test Suites: 12 passed (12); Tests: 77 passed (77)`.
- Requested gateway suite: `npm test --prefix server` -> `Test Suites: 5 passed (5); Tests: 21 passed (21)`.
- Lint: `npm run lint` -> passed.
- OpenAPI: `npx --yes @redocly/cli lint docs/api/openapi.yaml` -> valid; four existing recommendations remain (unspecified license, local server URL, and health operations without 4xx responses).

## Contracts changed (OpenAPI, event schemas, migrations)
Updated `POST /api/auth/change-password`: incorrect current password is `401 INVALID_CREDENTIALS`; weak/reused new password is `400 VALIDATION_ERROR`. No migration was necessary; existing user role, hash, and must-change columns cover the flow.

## Open questions / risks
When promoting an existing user, the configured `ADMIN_PASSWORD` is validated but the existing hash is preserved; the user must change their current password after logging in. This avoids silently resetting a previously established user credential when the provisioning command is rerun.

## What the next agent must do
Forward the public change-password route through the API Gateway to Identity. Continue using Identity as the only owner of user credentials and roles.

## Files touched (must be within own ownership)
- `services/identity/package.json`
- `services/identity/scripts/create-admin.js`
- `services/identity/src/container.js`
- `services/identity/src/modules/auth/{application,domain,infrastructure,presentation}/**`
- `docs/api/openapi.yaml`
- `docs/handoffs/phase-1-backend-identity-admin-password.md`
