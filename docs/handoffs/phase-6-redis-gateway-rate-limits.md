# Handoff: phase 6 / redis-cache / gateway and booking rate limits

- Date: 2026-12-13
- Branch / worktree: current checkout
- Commits (hashes + messages):
  - `227fb95 test(redis): rate limiting`
  - `feat(redis): redis client and rate limiters` (this note is part of that commit)

## What was done

- Added short-timeout, lazy ioredis clients and safe `get`, `set`, and `incr` helpers in the API Gateway and Booking service. Redis errors are logged and counted in-process.
- Added fail-open Redis rate limiters: Gateway global and login limits, and Booking/cancel limits keyed by authenticated user ID. Email and user identifiers are hashed in keys.
- Added Gateway auth proxy routes so login requests are limited at the public entry point. Applied global limits only to `/api`; health routes remain available.
- Made Redis readiness optional in the Gateway and Booking service.
- Added config defaults and environment overrides for limits; Redis remains optional.

## Tests (real command output summary)

- Command: `npm test --prefix server`
- Passed: 9 suites, 41 tests.
- Command: focused Booking unit suites with `--globalSetup ./test/noop-global-setup.js`
- Passed: 2 suites, 4 tests.
- Command: `npm run lint`
- Passed.
- Command: `npm test --prefix services/booking`
- Blocked before tests: `BOOKING_TEST_DATABASE_URL` is not set.
- Redis outage and Redis integration checks could not use a live Compose Redis: Docker Engine is unavailable and port 6379 refused a connection. Unit tests cover fail-open behavior with fakes.

## Contracts changed (OpenAPI, event schemas, migrations)

- No OpenAPI or event schema changes.
- No migrations.

## Open questions / risks

- Run the Booking integration suite and Redis-backed tests with Compose Redis and the Booking test database available.
- RedisStore outage behavior is validated through the limiter's `passOnStoreError` path and a fake store; confirm against a live Redis outage in the environment with Docker.

## What the next agent must do

- Start Compose Redis and Booking PostgreSQL, set `BOOKING_TEST_DATABASE_URL`, then rerun the Booking suite and all integration checks.
- Continue Phase 6 catalog caching separately; this task implements rate limiting only.

## Files touched (must be within own ownership)

- `server/package.json`, `server/package-lock.json`
- `server/src/app.js`, `server/src/platform/config.js`, `server/src/platform/redis.js`, `server/src/middleware/rate-limit.js`, `server/src/server.js`, `server/src/routes/auth.js`, `server/src/routes/gateway.js`
- `server/test/config.test.js`, `server/test/rate-limit.test.js`, `server/test/redis.test.js`
- `services/booking/package.json`, `services/booking/package-lock.json`
- `services/booking/src/app.js`, `services/booking/src/container.js`, `services/booking/src/platform/config.js`, `services/booking/src/platform/redis.js`, `services/booking/src/middleware/rate-limit.js`, `services/booking/src/server.js`
- `services/booking/test/rate-limit-config.unit.test.js`, `services/booking/test/rate-limit.unit.test.js`


