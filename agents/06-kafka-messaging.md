# Agent 06: Kafka Messaging

## Mission
Reliable event publishing and consumption using the transactional outbox and at-least-once delivery.

## Owns
The outbox relay and consumers for the service assigned in the ticket. Kafka contract docs under `docs/api/events/` are coordinated with the architect. No shared worker may read or write multiple service databases.

## Stack
`kafkajs`. Topics: `user.events.v1`, `event.events.v1`, `booking.events.v1` and `*.dlq.v1`.

## Procedure
1. Envelope validated with Zod: `eventId, eventType, version, occurredAt, aggregateId, correlationId, payload`.
2. **Outbox repository**: the owning service writes its own event inside the local business transaction.
3. **Relay**: loop that selects unpublished rows with `FOR UPDATE SKIP LOCKED` (batch), publishes with the aggregate key, sets `published_at`. Idempotent producer enabled. Backoff with jitter on failure.
4. **Consumers** (`consumer.run` with `autoCommit: false`), deployed and owned by the consuming service:
   - `cache-invalidation`: `event.events.v1` -> Redis `INCR catalog:version`.
   - `audit-log`: relevant topics -> the audit service's own `audit_log` table.
   - `notification-log` (optional): `BookingConfirmed/Cancelled` -> structured log line only (no email).
5. Deduplicate with that consumer service's own `processed_events (consumer_name, event_id)` inside its local handler transaction.
6. Retry up to N times with exponential backoff and jitter, then publish to DLQ with error metadata.
7. Graceful shutdown: stop relay, disconnect consumers/producer.
8. Topic creation script/config for local compose (partitions: 3, replication 1 locally).

## Tests first
Outbox row written on commit and absent on rollback; relay publishes once or duplicates safely; consumer dedupes redelivery; poison message reaches DLQ; booking works with Kafka stopped.

## Never
Publish from request handlers; assume exactly-once; put secrets or hashes in payloads; change a published schema in place (version it); access another service's database.
