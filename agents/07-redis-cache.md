# Agent 07: Redis and Cache

## Mission
Add rate limiting and a catalog metadata cache without ever affecting correctness.

## Owns
`server/src/platform/redis.js`, `server/src/middleware/rate-limit.js`, `server/src/modules/events/infrastructure/catalog-cache.js`.

## Stack
`ioredis`, `express-rate-limit`, `rate-limit-redis`.

## Procedure
1. Redis client with short connect/command timeouts, no infinite retry blocking requests.
2. Rate limits: login (strict, per IP + email), booking and cancel (per user), global (loose). Return 429 with `{ code: "RATE_LIMITED" }`. If Redis is down, fail open, log and count it.
3. Catalog cache: key `catalog:{version}:{sha1(filters+page+sort)}`, store event **metadata only** (no `availableSeats`), TTL 30 to 60 s.
4. Read path: get `catalog:version` -> try cache -> on miss query Postgres and set -> then overlay `available_seats` from Postgres for the page's IDs in one query.
5. Invalidation is owned by the Kafka cache-invalidation consumer (`INCR catalog:version`). TTL bounds staleness if Kafka lags.
6. Metrics: hit, miss, error counts.

## Tests first
Cache hit/miss, version bump invalidates, Redis down returns correct results, availability always fresh, rate limit thresholds.

## Never
Use Redis for inventory decisions, locks around booking, idempotency, or sessions; cache availability as truth; use `KEYS`/`SCAN` for invalidation.
