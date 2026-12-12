# Handoff: phase 7 / devops-ci / operational hardening

- Date: 2026-12-13
- Branch / worktree: current checkout
- Commits (hashes + messages):
  - `b110c39 test(ops): readiness metrics integrity`
  - `feat(ops): operational hardening` (this note is part of that commit)

## What was done

- Gateway readiness checks have a per-check timeout (2 seconds by default). A PostgreSQL check is required whenever a process owns/passes a pool; optional Redis/Kafka failures report `degraded` and keep HTTP readiness at 200.
- Added a 15-second default request timeout response (`503 SERVICE_UNAVAILABLE`) and maps common PostgreSQL connection/pool failures to 503 in the Gateway and data-owning APIs.
- Gateway SIGTERM/SIGINT shutdown stops accepting connections, drains in-flight HTTP requests, closes injected pool/Redis resources, then exits 0; it force-closes at the 15-second deadline.
- Added protected `/internal/metrics` Prometheus output with route/status duration histograms, 5xx and booking counters, Redis error counter, pool gauges, and an optional outbox backlog gauge.
- Added service-owned integrity checkers. Inventory compares seats with its own reserved inventory rows and checks bounds/outbox age; Booking checks booking totals and outbox age; Identity and Event Catalog check their own outbox age. The Gateway command orchestrates those separate processes without joining service databases.
- Added required-Postgres readiness to Identity, Event Catalog, Inventory, and Booking; configured Redis checks degrade without failing readiness.

## Tests (real command output summary)

- Test-first run failed as expected: optional readiness reported healthy, slow requests were not timed out, closed-pool errors mapped to 500, shutdown skipped dependency cleanup/exit 0, metrics route and integrity orchestration were absent.
- Command: `npm test --prefix server`
- Passed: 10 suites, 49 tests.
- Command: `npm run lint`
- Passed.
- Command: `npm run test:unit --prefix services/event-catalog`
- Passed: 8 suites, 37 tests.
- Booking integrity/rate-limit unit suites passed: 3 suites, 6 tests. Inventory integrity checker passed: 1 suite, 2 tests.
- Compose check: Docker Engine unavailable; PostgreSQL test, Redis, and Kafka could not be started (ports 5433, 6379, 9092 unavailable). Full database/Kafka-backed suites and the live integrity command were not run.

## Contracts changed (OpenAPI, event schemas, migrations)

- No OpenAPI or event-schema changes.
- No migrations.

## Open questions / risks

- `server/` is the API Gateway and owns no PostgreSQL database or outbox. Pool/outbox metrics are injectable there; actual database integrity SQL runs only through each owning service's checker. Inventory uses its authoritative reservation rows rather than joining Booking's database.
- Validate readiness, pool error mapping, and integrity SQL against Compose services when Docker is available.

## What the next agent must do

- Start Compose databases, Redis, and Kafka, run the service integration suites, and execute `npm run check-integrity --prefix server` with each service database URL configured.
- Verify metrics scraping with `METRICS_TOKEN` configured and confirm the exporter scrape in the deployment environment.

## Files touched (must be within own ownership)

- `server/package.json`, `server/package-lock.json`
- `server/src/app.js`, `server/src/server.js`, `server/src/routes/health.js`
- `server/src/middleware/error-handler.js`, `server/src/middleware/request-timeout.js`
- `server/src/platform/config.js`, `server/src/platform/metrics.js`
- `server/scripts/check-integrity.js`
- `services/{identity,event-catalog,inventory,booking}/src/platform/integrity-checker.js`
- `services/{identity,event-catalog,inventory,booking}/scripts/check-integrity.js`
- Service readiness and database-error mapping in Identity, Event Catalog, Inventory, and Booking.
