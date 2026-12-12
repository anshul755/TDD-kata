# Handoff: Phase 5 / Booking / Outbox relay

- Date: 2026-12-12
- Commits: `229b968 test(messaging): outbox relay`; feature commit pending

## What changed

- Added a Booking-owned Kafka producer and outbox relay. The relay uses `FOR UPDATE SKIP LOCKED`, publishes validated envelopes, and marks rows published in the same local transaction.
- Invalid Booking outbox records are quarantined using nullable `failed_at` and `failed_reason` columns from migration `009_outbox_quarantine.sql`; the reason is capped at 1,000 characters and logged without blocking later rows.
- Added a shared topic-name/event-type contract package and root `create-topics` command. The command creates the user, event, booking, and DLQ topics idempotently with three partitions and one replica.
- Booking starts its relay only when `KAFKA_BROKERS` is configured and stops it before closing its pool.

## Verification

- `npx jest --runInBand --globalSetup ./test/noop-global-setup.js test/outbox-relay.unit.test.js test/create-topics.test.js`: passed, 2 suites / 9 tests.
- `npm run lint` at repository root: passed.
- Full Booking integration tests were attempted but PostgreSQL was unavailable (`ECONNREFUSED` on localhost:5432). Docker Desktop's engine was unavailable in this environment; Kafka/PostgreSQL integration and Compose health could not be verified.

## Ownership / next work

- This relay only connects to the Booking service's database. Identity, Event Catalog, and Inventory must each run a local relay against their own outbox when their producer work is assigned; no worker may poll multiple service databases.
- Kafka integration test consumes from the Booking topic and runs when `KAFKA_BROKERS` is set.
