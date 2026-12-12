# Handoff: phase 8 / QA TDD / Playwright journeys

- Date: 2026-12-13
- Branch / worktree: master, shared checkout
- Commits (hashes + messages): pending `test(e2e): playwright journeys`

## What was done

- Added a root Playwright configuration with desktop (1280x800) and Pixel 5 projects.
- Configured web servers for the Identity, Event Catalog, Inventory, Booking, API Gateway, and Vite client processes using fixed test-only JWT credentials and service-specific test database URLs.
- Added global setup to run each service's migrations, reset only that service's test database, provision an admin through Identity's provisioning use case, and disable the forced password change for the fixture.
- Added a SQL seeder that writes event metadata to Event Catalog's database and inventory state to Inventory's database independently.
- Added desktop customer/admin/authz/concurrency/storage journeys and a mobile customer journey.

## Tests (real command output summary)

- Command: `npx playwright test --list`
- Passed: discovered 6 tests across desktop and mobile projects.
- Command: `npm run lint`
- Passed after adding Playwright output directories to ESLint ignores.
- Command: `npm run test:e2e`
- Blocked during global setup before any journey executed: Identity migration failed with `connect ECONNREFUSED 127.0.0.1:5433`.
- Command: `docker compose up -d postgres-test redis kafka`
- Failed because Docker Engine pipe `dockerDesktopLinuxEngine` is unavailable.
- Browser setup: Chromium installed successfully for Playwright.

## Contracts changed (OpenAPI, event schemas, migrations)

- No public contract or migrations changed. Test fixtures access each service's own database only.

## Open questions / risks

- E2E pass/fail counts are not available until Compose services can start. Six tests were discovered; zero were executed because global setup could not connect to the test database.
- Redis was also unavailable, so service rate-limit stores logged their configured fail-open behavior during startup.

## What the next agent must do

- Start Compose services, run `npm run test:e2e`, and fix any real UI or integration failures revealed by the journeys.

## Files touched (must be within own ownership)

- `package.json`
- `package-lock.json`
- `eslint.config.js`
- `playwright.config.js`
- `tests/e2e/environment.js`
- `tests/e2e/global-setup.js`
- `tests/e2e/seed.js`
- `tests/e2e/flow-helpers.js`
- `tests/e2e/admin.desktop.spec.js`
- `tests/e2e/customer.desktop.spec.js`
- `tests/e2e/customer.mobile.spec.js`
- `docs/handoffs/phase-8-qa-playwright-e2e.md`
