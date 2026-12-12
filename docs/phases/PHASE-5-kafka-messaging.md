# Phase 5: Kafka messaging (transactional outbox)

**Goal:** Publish domain events reliably and add idempotent consumers. Covers BR-013, T24..T27.

**Agents involved:** architect, qa-tdd, messaging, database, devops-ci, backend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: finalize topic list, envelope, payload schemas per event type, versioning policy, retry/DLQ policy.
- [ ] DevOps: Kafka in compose, topic bootstrap, worker container.
- [ ] Messaging: outbox repository, relay (`FOR UPDATE SKIP LOCKED`, batching, backoff+jitter), kafkajs producer, consumer framework with manual commits, dedupe via `processed_events`, DLQ publishing.
- [ ] Consumers: `cache-invalidation` (prepared for Phase 6), `audit-log`, optional `notification-log`.
- [ ] Backend: confirm every mutating use case writes its outbox row in-transaction.
- [ ] Metrics/logs: outbox oldest age, relay lag, consumer lag, DLQ count.

## Tests to write first (RED)
- Relay publishes unpublished rows in order per aggregate key and marks them.
- Relay crash after publish before mark yields a duplicate; consumers process once (T25).
- Kafka stopped: booking still returns 201; backlog drains after restart (T26).
- Poison message retried N times then lands in DLQ (T27).
- Envelope schema validation rejects malformed messages.
- Audit consumer writes one row per event even on redelivery.

## Exit criteria
Events are published only for committed transactions; consumers are idempotent; system behaves correctly with Kafka down.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-5-kafka-messaging.md. Messaging agent owns the work; qa-tdd writes the failure-mode tests first using Testcontainers Kafka. Never publish directly from use cases.
```
