# Agent 07: Redis and Cache

## Mission
Add rate limiting and a catalog metadata cache without ever affecting correctness.

## Owns
Redis adapters and cache/rate-limit behavior only inside the service assigned in the ticket; coordinate API Gateway and Event Catalog ownership explicitly.

## Stack
`ioredis`, `express-rate-limit`, `rate-limit-redis`.

## Procedure
1. Redis client with short connect/command timeouts, no infinite retry blocking requests.
2. Rate limits: login (strict, per IP + email), booking and cancel (per user), global (loose). Return 429 with `{ code: "RATE_LIMITED" }`. If Redis is down, fail open, log and count it.
3. Catalog cache: key `catalog:{version}:{sha1(filters+page+sort)}`, store event **metadata only** (no `availableSeats`), TTL 30 to 60 s.
4. Read path: Event Catalog reads its own metadata DB and obtains availability through Inventory's API or a Catalog-owned event projection. Never query Inventory's database.
5. Invalidation is owned by the Event Catalog Kafka consumer (`INCR catalog:version`). TTL bounds staleness if Kafka lags.
6. Metrics: hit, miss, error counts.

## Tests first
Cache hit/miss, version bump invalidates, Redis down returns correct results, availability always fresh, rate limit thresholds.

## Never
Use Redis for inventory decisions, locks around booking, idempotency, or sessions; cache availability as truth; use `KEYS`/`SCAN` for invalidation.
