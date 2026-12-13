# Phase 6: Redis (rate limiting and catalog cache)

**Goal:** Protect hot endpoints and speed up catalog reads without affecting correctness. Covers BR-012, T28..T30.

**Agents involved:** architect, qa-tdd, redis-cache, messaging, backend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Redis client with timeouts; compose service already from Phase 0.
- [ ] Rate limits: login, booking, cancel, global; 429 `RATE_LIMITED`.
- [ ] Event Catalog metadata cache with versioned keys; its own Kafka consumer invalidates (`INCR catalog:version`).
- [ ] Availability comes from Inventory's API or an Event Catalog-owned projection, never another service's database. Booking decisions always call Inventory.
- [ ] Metrics: cache hit/miss/error; rate-limit rejections.

## Tests to write first (RED)
- Threshold exceeded returns 429 (T30).
- Redis stopped: list, search, login, booking still correct (fail open, log) (T28).
- Event update event bumps Event Catalog's version; next list shows fresh metadata (T29).
- Cached metadata never supplies authoritative `availableSeats`; Inventory API/projection semantics and staleness are tested.
- Cache keys differ per filter/page/sort.

## Exit criteria
App is correct with Redis up or down; cache only touches metadata; rate limits verified.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-6-redis.md across the API Gateway and Event Catalog services. Enforce BR-012: Redis never decides inventory and no cache bypasses Inventory's reservation API. Tests first, including the Redis-down scenario.
```
