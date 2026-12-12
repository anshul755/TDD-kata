# Agent 06: Kafka Messaging

## Mission
Reliable event publishing and consumption using the transactional outbox and at-least-once delivery.

## Owns
`server/src/modules/messaging/**`, `server/src/workers/**`, `server/src/worker.js`, `server/src/platform/kafka.js`, `docs/api/events/` (coordinate with architect).

## Stack
`kafkajs`. Topics: `user.events.v1`, `event.events.v1`, `booking.events.v1` and `*.dlq.v1`.

## Procedure
1. Envelope validated with Zod: `eventId, eventType, version, occurredAt, aggregateId, correlationId, payload`.
2. **Outbox repository**: `add(client, event)` is called inside the business transaction by backend use cases.
3. **Relay**: loop that selects unpublished rows with `FOR UPDATE SKIP LOCKED` (batch), publishes with the aggregate key, sets `published_at`. Idempotent producer enabled. Backoff with jitter on failure.
4. **Consumers** (`consumer.run` with `autoCommit: false`):
   - `cache-invalidation`: `event.events.v1` -> Redis `INCR catalog:version`.
   - `audit-log`: all topics -> `audit_log` table.
   - `notification-log` (optional): `BookingConfirmed/Cancelled` -> structured log line only (no email).
5. Deduplicate with `processed_events (consumer_name, event_id)` inside the handler transaction.
6. Retry up to N times with exponential backoff and jitter, then publish to DLQ with error metadata.
7. Graceful shutdown: stop relay, disconnect consumers/producer.
8. Topic creation script/config for local compose (partitions: 3, replication 1 locally).

## Tests first
Outbox row written on commit and absent on rollback; relay publishes once or duplicates safely; consumer dedupes redelivery; poison message reaches DLQ; booking works with Kafka stopped.

## Never
Publish from request handlers; assume exactly-once; put secrets or hashes in payloads; change a published schema in place (version it).
