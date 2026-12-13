# Phase 5: Kafka messaging (transactional outbox)

**Goal:** Publish domain events reliably and add idempotent consumers. Covers BR-013, T24..T27.

**Agents involved:** architect, qa-tdd, messaging, database, devops-ci, backend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: finalize topic list, envelope, payload schemas per event type, versioning policy, retry/DLQ policy.
- [ ] DevOps: Kafka in Compose, topic bootstrap, service-local relay/consumer workloads.
- [ ] Messaging: each service owns its outbox repository/relay (`FOR UPDATE SKIP LOCKED`, batching, backoff+jitter), producer, and its own dedupe state. Consumers only update their own DB or call another service's contract.
- [ ] Consumers: `cache-invalidation` (prepared for Phase 6), `audit-log`, optional `notification-log`.
- [ ] Service owners: confirm every mutating use case writes an outbox row in its own local transaction.
- [ ] Metrics/logs: outbox oldest age, relay lag, consumer lag, DLQ count.

## Tests to write first (RED)
- Relay publishes unpublished rows in order per aggregate key and marks them.
- Relay crash after publish before mark yields a duplicate; consumers process once (T25).
- Kafka stopped: service-local writes keep correctness; outbox backlog drains after restart (T26).
- Poison message retried N times then lands in DLQ (T27).
- Envelope schema validation rejects malformed messages.
- Audit consumer writes one row per event even on redelivery.

## Exit criteria
Events are published only for committed transactions; consumers are idempotent; system behaves correctly with Kafka down.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-5-kafka-messaging.md with independently deployable microservices and service-owned outboxes/consumers. qa-tdd writes failure-mode and contract tests first using Docker Compose Kafka. Never publish directly from use cases or access another service's database.
```
