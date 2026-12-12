# Handoff: Phase 5 / Booking / Worker and degraded mode

- Date: 2026-12-12
- Commits: `test(messaging): degraded mode and worker`; `feat(messaging): worker process`

## What changed

- Added a separate Booking worker entrypoint at `services/booking/src/worker.js`; the API Gateway remains uninvolved with service databases, and Booking's HTTP API no longer owns Kafka worker lifecycles.
- Worker config requires `KAFKA_BROKERS`, defaults `WORKER_HEALTH_PORT` to 4001, exposes liveness/readiness, logs outbox backlog count and oldest-event age every 30 seconds, and shuts down with a 15-second hard timeout.
- Added Booking outbox backlog query and improved consumer/DLQ logs with event and correlation identifiers.
- Identity persists `UserRegistered` in its own outbox atomically with the user, carrying the incoming request ID as `correlation_id`; no password data is included.
- Added degraded-mode tests for booking success while Kafka initially fails, relay recovery, relay crash duplicates, audit dedupe, and same-event outbox ordering/partition.

## Verification

- Booking unit-focused Jest command with `--detectOpenHandles`: passed, 5 suites / 20 tests.
- Identity `npm run test:unit --prefix services/identity`: passed, 8 suites / 54 tests.
- Root `npm run lint`: passed.
- PostgreSQL/Kafka integration tests could not run: Docker Desktop engine was unavailable and TCP ports 5433 and 9092 were unreachable. Kafka integration tests are gated by `KAFKA_BROKERS` and were skipped when unset.

## Service ownership

- Worker polls only Booking's outbox and writes only Booking's processed-event/audit tables.
- Identity writes only its own user and outbox rows in one Identity-local transaction. Publishing this Identity outbox requires an Identity-owned relay; it must not be folded into the Booking worker.
- This repository has no dedicated audit service, so the audit-log consumer currently stores audit records in Booking's local database. Move this consumer/table if a separate audit service is introduced.
