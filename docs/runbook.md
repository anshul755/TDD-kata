# Operations runbook

This runbook describes the current Compose-oriented setup. Confirm deployment-specific URLs, credentials and retention policies before using these steps outside development.

## Health checks

- Gateway liveness: `GET /health/live` on port 4000.
- Gateway readiness: `GET /health/ready`. Postgres is required; Redis and Kafka are reported as degraded dependencies when unavailable.
- Each service exposes `/health/live` and `/health/ready` on its configured service port (Identity 4101, Catalog 4102, Inventory 4103, Booking 4104).
- Compose status: `docker compose ps`; inspect a service with `docker compose logs --tail=200 <service>`.

## Outbox backlog

The Catalog and Booking workers log backlog size and oldest unpublished age. Gateway metrics may expose an outbox backlog gauge when configured. Check service worker logs and `/internal/metrics` (requires `METRICS_TOKEN` when configured). Each service has its own outbox/database; inspect the owning service database, for example `SELECT id, event_type, created_at, failed_at FROM outbox_events WHERE published_at IS NULL ORDER BY created_at;` where that schema is present.

## DLQ inspection and replay

DLQ topics use `<topic-base>.dlq.v1` (for example `booking.events.dlq.v1`); confirm exact topic names from `services/booking/src/modules/messaging/topics.js` before acting. Inspect broker/topic offsets and consume a bounded sample with Kafka tooling or an approved Kafka UI. Preserve original payload, headers, event ID and correlation ID for investigation. There is no automatic replay command documented as supported; after correcting the cause, replay only through an explicitly reviewed operator procedure, ensuring consumer idempotency and duplicate side effects are understood. Do not copy a poison record directly back to a live topic without review.

## Dependency outages

- **Postgres:** required for readiness and authoritative writes. Expect requests needing it to fail safely; recover database connectivity before retrying writes. Check service-specific DB URLs and migration state.
- **Redis:** cache/rate-limit acceleration only. Requests are designed to fail open/bypass cache where possible; availability is never served from cache. Redis outage must not be treated as proof of correctness or as a reason to alter booking state.
- **Kafka:** outbox-backed requests can commit while publishing is unavailable; unpublished rows remain for later relay. Monitor backlog and worker retries. Consumer processing is at least once and uses processed-event deduplication.

## Backup and restore

Back up each logical service database separately and secure dumps as sensitive data. Example from the host, substituting the proper database URL and output path:

```sh
pg_dump "$IDENTITY_DATABASE_URL" --format=custom --file=identity.dump
pg_dump "$CATALOG_DATABASE_URL" --format=custom --file=catalog.dump
pg_dump "$INVENTORY_DATABASE_URL" --format=custom --file=inventory.dump
pg_dump "$BOOKING_DATABASE_URL" --format=custom --file=booking.dump
```

Restore into a verified target database using `pg_restore --clean --if-exists --dbname="$SERVICE_DATABASE_URL" service.dump`. Validate the target and ownership before restoring; coordinate cross-service restores to avoid inconsistent booking/inventory snapshots. Compose local Postgres volume backups are not a production backup strategy.

## Integrity checks

Set all service DB URLs (`IDENTITY_DATABASE_URL`, `CATALOG_DATABASE_URL`, `INVENTORY_DATABASE_URL`, `BOOKING_DATABASE_URL`) then run `npm run check-integrity --prefix server`. Exit status 1 indicates violations. Review findings and use service-specific repair procedures; do not hand-edit inventory counters without reconciling confirmed bookings.

## JWT secret rotation

JWT signing secret is shared configuration for issuer/verifier paths. Coordinate a maintenance window, provision a fresh high-entropy secret through the deployment secret manager, update all relevant processes consistently, restart them, and require users to authenticate again. Current stateless token verification does not support overlapping keys or immediate revocation, so previously signed tokens may stop validating after rotation and compromise response has no per-token revocation before expiry. Never place secrets in source control or logs.
