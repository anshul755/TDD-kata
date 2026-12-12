# Handoff: phase 6 / redis-cache / Event Catalog cache

- Date: 2026-12-13
- Branch / worktree: current checkout
- Commits (hashes + messages):
  - `c9579c3 test(cache): catalog cache`
  - `feat(cache): catalog metadata cache with invalidation` (this note is part of that commit)

## What was done

- Added service-local Redis and Kafka adapters to Event Catalog, plus a worker entrypoint for the cache invalidation consumer.
- Cached Catalog-owned event metadata using a SHA-1 key derived from normalized filters, page, page size, and sort, namespaced by `catalog:version`, with a 45-second TTL.
- Availability and capacity remain owned by Inventory and are fetched through one batch Inventory API call on every response. No Inventory database query crosses service boundaries and no availability is cached.
- Cached rows are checked against the injected clock. When a cached page contains a started or deleted event, the use case re-queries Catalog's database to refill the page.
- Admin create/update/delete mutations increment the catalog version after their use cases complete their database transactions. Redis failures are logged and do not fail requests.
- The consumer listens only to `event.events.v1`; EventCreated/EventUpdated/EventDeleted increment the version, while SeatsAdded and unrelated event types are ignored. The Event Catalog uses its own runner and `processed_events` table rather than importing another service's database-aware runner.

## Tests (real command output summary)

- Command: `npm run test:unit --prefix services/event-catalog`
- Passed: 8 suites, 37 tests.
- Command: `npm run lint`
- Passed.
- Command: `npm test --prefix services/event-catalog`
- Blocked before tests: `CATALOG_TEST_DATABASE_URL` is unset.
- Docker check: Docker Engine was unavailable; Compose PostgreSQL, Redis, and Kafka were not running on ports 5433, 6379, and 9092. Live service integration tests could not run.

## Contracts changed (OpenAPI, event schemas, migrations)

- No OpenAPI or Kafka envelope contract changes.
- No migrations. The Catalog database already contains `processed_events`.

## Open questions / risks

- If Kafka invalidation is delayed or Redis is unavailable, metadata may be stale for up to the 45-second TTL. Availability and capacity are fetched live from Inventory.
- Verify the local consumer group and DLQ behavior against Compose Kafka after infrastructure is available.

## What the next agent must do

- Set `CATALOG_TEST_DATABASE_URL`, start `postgres-test`, `redis`, and `kafka`, then run `npm test --prefix services/event-catalog`.
- Run `npm run worker --prefix services/event-catalog` and verify EventCreated/EventUpdated/EventDeleted invalidation and ignored SeatsAdded messages with live Kafka.

## Files touched (must be within own ownership)

- `services/event-catalog/package.json`, `services/event-catalog/package-lock.json`
- `services/event-catalog/src/app.js`, `services/event-catalog/src/container.js`, `services/event-catalog/src/server.js`, `services/event-catalog/src/worker.js`
- `services/event-catalog/src/platform/config.js`, `services/event-catalog/src/platform/redis.js`, `services/event-catalog/src/platform/kafka.js`
- `services/event-catalog/src/modules/events/application/search-events.use-case.js`
- `services/event-catalog/src/modules/events/infrastructure/catalog-cache.js`
- `services/event-catalog/src/modules/events/presentation/controller.js`, `services/event-catalog/src/modules/events/presentation/routes.js`
- `services/event-catalog/src/modules/messaging/infrastructure/consumer-runner.js`
- `services/event-catalog/src/modules/messaging/consumers/cache-invalidation.consumer.js`
- Event Catalog cache and invalidation tests in `services/event-catalog/src/modules/**/__tests__/`
