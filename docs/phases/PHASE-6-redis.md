# Phase 6: Redis (rate limiting and catalog cache)

**Goal:** Protect hot endpoints and speed up catalog reads without affecting correctness. Covers BR-012, T28..T30.

**Agents involved:** architect, qa-tdd, redis-cache, messaging, backend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Redis client with timeouts; compose service already from Phase 0.
- [ ] Rate limits: login, booking, cancel, global; 429 `RATE_LIMITED`.
- [ ] Catalog metadata cache with versioned keys; invalidation via Kafka consumer (`INCR catalog:version`).
- [ ] Availability overlay query always from Postgres.
- [ ] Metrics: cache hit/miss/error; rate-limit rejections.

## Tests to write first (RED)
- Threshold exceeded returns 429 (T30).
- Redis stopped: list, search, login, booking still correct (fail open, log) (T28).
- Event update bumps version; next list shows fresh metadata (T29).
- Cached list never shows stale `availableSeats` after a booking.
- Cache keys differ per filter/page/sort.

## Exit criteria
App is correct with Redis up or down; cache only touches metadata; rate limits verified.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-6-redis.md. Enforce BR-012: Redis never decides inventory. Tests first, including the Redis-down scenario.
```
