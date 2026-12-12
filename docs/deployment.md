# Deployment notes

## Current topology

`docker-compose.yml` is the supported local container topology: one Postgres server hosts isolated databases for Identity, Event Catalog, Inventory and Booking; Redis and Kafka are shared infrastructure; the Gateway, four services, two workers and React static client run as separate containers. Host-published ports bind to loopback. Compose uses image tags recorded in the compose file and is not a production deployment specification.

## Release sequence

1. Build and scan images in CI; publish immutable image digests in a deployment registry.
2. Provision independent Postgres databases/users and managed Kafka/Redis endpoints for each environment. Restrict network access and credentials by service.
3. Configure environment secrets and service URLs. Never reuse local development passwords or JWT placeholders.
4. Run the one-shot migration job and create Kafka topics before rolling out application processes.
5. Deploy Identity, Catalog, Inventory and Booking APIs, then their workers and the Gateway. Deploy client assets with the matching public Gateway URL.
6. Verify each service readiness endpoint, Gateway health, metrics, outbox backlog, consumer lag and DLQ counts.
7. Roll back application images independently where compatible with forward-only migrations; use a reviewed forward repair migration instead of destructive schema rollback.

## Configuration and exposure

See `.env.example` and service `platform/config.js` files for names/defaults. The Compose file includes internal `*_DOCKER` URLs for container DNS. Public ingress should expose only the Gateway and client; service ports and infrastructure should stay private. Configure TLS, ingress limits, secret storage, backups, retention, alert thresholds and Kafka authentication/TLS in the actual hosting platform.

## Validation status

The final documentation pass could not validate a live deployment because Docker Engine was unavailable. See [`docs/testing/reports/test-report.md`](testing/reports/test-report.md) for executed checks and limitations. No production deployment or runtime health is claimed.
