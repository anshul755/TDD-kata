# Handoff: Phase 0 / Database / Identity PostgreSQL foundation

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `401d93e test(db): specify Identity persistence`
  - `feat(db): postgres foundation and users migration` (created after this handoff content)

## What was done
Applied the prompt to the Identity microservice boundary rather than the API Gateway. Added an Identity-owned PostgreSQL pool and transaction helper, SQL users migration, migration commands and Jest global setup, isolated test pool/reset helpers, Identity container/readiness wiring, and a minimal health app/server. The API Gateway remains database-free. The local PostgreSQL Compose initializer provisions separate Identity production and test databases/roles.

## Tests (real command output summary)
- Red command: `npm run test:unit --prefix services/identity`
- Red result: failed because `services/identity/src/platform/db.js` did not exist, as expected before implementation.
- Green command: `npm run test:unit --prefix services/identity`
- Green result: `Test Suites: 1 passed, 1 total; Tests: 5 passed, 5 total`.
- Gateway regression: `npm test --prefix server` -> `Test Suites: 5 passed, 5 total; Tests: 21 passed, 21 total`.
- Lint: `npm run lint` -> passed.
- Production dependency audit: `npm audit --prefix services/identity --omit=dev` -> `found 0 vulnerabilities`.
- Migration and full Identity suite were attempted with `IDENTITY_TEST_DATABASE_URL` set. Both were blocked before SQL/tests by `ECONNREFUSED 127.0.0.1:5433`. `docker compose up -d postgres postgres-test` also failed because the Docker Desktop engine pipe is unavailable.

## Contracts changed (OpenAPI, event schemas, migrations)
Added `services/identity/migrations/001_users.sql`, with a unique normalized-email index and customer/admin role constraint. Migration history stays in the Identity database's `pgmigrations` table; `resetDb` truncates only application table `users`.

## Open questions / risks
The Docker engine is unavailable in this environment. The migration syntax and database integration/readiness tests therefore have not been exercised against PostgreSQL. Re-run the migration and full Identity Jest suite when Docker is available.

## What the next agent must do
Start `postgres` and `postgres-test`, then run `npm run migrate:test --prefix services/identity` and `npm test --prefix services/identity`. Keep Identity as the sole owner of the users database.

## Files touched (must be within own ownership)
- `services/identity/package.json`, `services/identity/package-lock.json`
- `services/identity/migrations/001_users.sql`
- `services/identity/scripts/migrate.js`
- `services/identity/src/{app.js,container.js,server.js}`
- `services/identity/src/platform/{db,clock,logger}.js`
- `services/identity/src/routes/health.js`
- `services/identity/test/{db.unit.test.js,users.integration.test.js,readiness.integration.test.js,global-setup.js}`
- `services/identity/test/helpers/db.js`, `services/identity/jest.unit.config.js`
- `eslint.config.js`
