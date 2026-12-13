# Handoff: phase 6 / redis-cache / Event Catalog metadata cache

- Date: 2026-12-13
- Branch / worktree: current checkout
- Commits (hashes + messages):
  - `c9579c3 test(cache): catalog cache`
  - `feat(cache): catalog metadata cache with invalidation` (this note is part of that commit)

## What was done

- Added the Event Catalog's service-local ioredis adapter with 200 ms connection/command timeouts, bounded retries, safe `get`/`set`/`incr`, warning logs, and an in-process error counter.
- Cached Catalog-owned metadata pages using `catalog:{version}:{sha1(normalizedFilters+page+pageSize+sort)}` for 45 seconds. Redis errors bypass cache and query the Catalog database.
- Availability and capacity remain Inventory-owned and are fetched through one batch Inventory API call for every response; neither value is cached. This follows the microservice data-ownership rule, rather than querying Inventory's PostgreSQL tables from Event Catalog.
- Cached event rows are filtered against the injected clock. If a cached page contains started/deleted rows, the use case queries the database again to fill the page. A 45-second TTL bounds staleness if Kafka invalidation is delayed.
- Admin create, update, and delete requests attempt `INCR catalog:version` after their use cases commit. Increment failures are logged and do not fail the request.
- Added an Event Catalog-owned Kafka cache invalidation consumer and worker. It subscribes only to `event.events.v1`, increments the version for EventCreated/EventUpdated/EventDeleted, ignores SeatsAdded and unrelated types, and deduplicates with the Event Catalog's own `processed_events` table. A service-local consumer runner is used to preserve service/database ownership.

## Tests (real command output summary)

- Command: cache test-first run, `npx jest --runInBand --config jest.unit.config.js ...`
- Failed as expected before implementation: cache misses re-queried metadata, admin mutations did not invalidate, and the consumer module was absent.
- Command: `npm run test:unit --prefix services/event-catalog`
- Passed: 8 suites, 37 tests.
- Command: `npm run lint`
- Passed.
- Command: `npm test --prefix services/event-catalog`
- Blocked before tests: `CATALOG_TEST_DATABASE_URL` is unset.
- Compose check: Docker Engine was unavailable; ports 5433, 6379, and 9092 were not accepting connections. Live PostgreSQL/Redis/Kafka integration checks could not run.

## Contracts changed (OpenAPI, event schemas, migrations)

- No OpenAPI or event-envelope changes.
- No migrations. Event Catalog already has `processed_events` from its outbox migration.

## Open questions / risks

- Full PostgreSQL integration and live Kafka/Redis behavior still need verification when Compose services are available.
- Catalog metadata may remain stale for up to the 45-second TTL when an event arrives from outside the local admin process and Kafka invalidation is delayed or unavailable. Availability and capacity are always live from Inventory.

## What the next agent must do

- Set `CATALOG_TEST_DATABASE_URL`, start Compose PostgreSQL, Redis, and Kafka, then run `npm test --prefix services/event-catalog`.
- Start `npm run worker --prefix services/event-catalog` with `KAFKA_BROKERS` configured and verify cache invalidation against the local event topic.

## Files touched (must be within own ownership)

- `services/event-catalog/package.json`, `services/event-catalog/package-lock.json`
- `services/event-catalog/src/app.js`, `services/event-catalog/src/container.js`, `services/event-catalog/src/server.js`, `services/event-catalog/src/worker.js`
- `services/event-catalog/src/platform/config.js`, `services/event-catalog/src/platform/redis.js`, `services/event-catalog/src/platform/kafka.js`
- `services/event-catalog/src/modules/events/application/search-events.use-case.js`
- `services/event-catalog/src/modules/events/infrastructure/catalog-cache.js`
- `services/event-catalog/src/modules/events/presentation/controller.js`, `services/event-catalog/src/modules/events/presentation/routes.js`
- `services/event-catalog/src/modules/messaging/infrastructure/consumer-runner.js`
- `services/event-catalog/src/modules/messaging/consumers/cache-invalidation.consumer.js`
- `services/event-catalog/src/modules/events/__tests__/search-events.cache.test.js`
- `services/event-catalog/src/modules/events/__tests__/cache-invalidation.api.test.js`
- `services/event-catalog/src/modules/messaging/__tests__/cache-invalidation.consumer.test.js`
