# Handoff: Phase 5 / Booking / Idempotent consumers

- Date: 2026-12-12
- Commits: test commit pending; feature commit pending

## What changed

- Added a Booking-owned Kafka consumer runner. Envelope validation, durable deduplication, and the handler run through the Booking database only; each successful DB transaction is followed by a manual Kafka offset commit.
- Failed handlers are retried with exponential backoff and jitter. Invalid envelopes go directly to the corresponding DLQ. Failed handler records are sent to DLQ after the configured attempt count. Offsets advance only after the DLQ publish succeeds.
- Added the Booking audit-log consumer for the user, event, and booking topics. Its tables are in the Booking database because this repository has no separate audit service; no other service database is accessed.
- Booking starts this consumer when `KAFKA_BROKERS` is configured and stops it during graceful shutdown.
- Migration `010_processed_events_audit_log.sql` creates the local dedupe and audit tables. Booking DB reset truncates both.

## Verification

- Red phase: the new Jest suites failed because `consumer-runner` and `audit-log.consumer` did not exist.
- Unit and Kafka integration command with no-op DB setup: 2 suites passed (5 tests); Kafka integration suite skipped because `KAFKA_BROKERS` is unset.
- Root `npm run lint`: passed.
- Compose services could not be checked: Docker Desktop engine was unavailable. TCP checks to `127.0.0.1:5433` and `:9092` failed, so real PostgreSQL/Kafka integration remains unverified.

## Next work

- Run `docker compose up -d postgres-test kafka`, configure Booking test database and `KAFKA_BROKERS`, then run the full Booking Jest suite to verify real broker delivery, redelivery and DLQ behavior.
- If a dedicated audit service is introduced, move the audit consumer and its schema into that service rather than sharing its database with Booking.
