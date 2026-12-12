# Performance test plan

## Environment and dataset

Machine details were read from Node.js `os` APIs on 2026-12-13: Windows (`win32`, release
`10.0.26300`), x64, AMD Ryzen 7 4800H with Radeon Graphics, 16 logical CPUs, and
16,556,572,672 bytes of reported RAM. These are host values; CPU and memory available to Docker or
other concurrent processes may be lower. Node.js was `v24.16.0` and npm was `11.16.0`.

The scripts expect a dedicated load database for each owning service, named with the `_load`
suffix: Identity, Event Catalog, Inventory, and Booking. Never point these at development, test,
or production databases. `tests/performance/setup.js` seeds directly with parameterized SQL through
four separate service-specific database connections. It truncates only known application tables in
those dedicated databases, then creates one admin, 200 customers by default, and 50 future events.
It also seeds Inventory's own inventory and event projection tables. No cross-service query or
transaction is used. Customer tokens are signed with the configured Identity JWT secret and saved
to the ignored `tests/performance/fixtures.json`; rerun setup immediately before a workload so tokens
do not expire. Override counts with `LOAD_TEST_CUSTOMERS` and `LOAD_TEST_EVENTS` (at least 100 and
1, respectively).

Required environment values:

```text
LOAD_TEST_IDENTITY_DATABASE_URL=postgres://.../etb_identity_load
LOAD_TEST_CATALOG_DATABASE_URL=postgres://.../etb_catalog_load
LOAD_TEST_INVENTORY_DATABASE_URL=postgres://.../etb_inventory_load
LOAD_TEST_BOOKING_DATABASE_URL=postgres://.../etb_booking_load
JWT_SECRET=<32+ character test-only secret>
JWT_ISSUER=<same issuer configured on Identity and gateway>
JWT_AUDIENCE=<same audience configured on Identity and gateway>
```

With the Compose PostgreSQL service up and initialized, create the four isolated databases once if
they do not already exist (the service roles are provisioned by `docker/postgres/init-prod.sql`):

```sh
docker compose exec -T postgres psql -U etb -d postgres -c 'CREATE DATABASE etb_identity_load OWNER etb_identity'
docker compose exec -T postgres psql -U etb -d postgres -c 'CREATE DATABASE etb_catalog_load OWNER etb_catalog'
docker compose exec -T postgres psql -U etb -d postgres -c 'CREATE DATABASE etb_inventory_load OWNER etb_inventory'
docker compose exec -T postgres psql -U etb -d postgres -c 'CREATE DATABASE etb_booking_load OWNER etb_booking'
```

Set each service's normal production database variable (`IDENTITY_DATABASE_URL`,
`CATALOG_DATABASE_URL`, `INVENTORY_DATABASE_URL`, `BOOKING_DATABASE_URL`) to its matching load URL
and run that service's migration command. Also set `LOAD_TEST_*_DATABASE_URL` to the same matching
URLs for the seeder/assertion. Start the gateway,
all four API services, and Booking worker with `NODE_ENV=production` and each service's database URL
set to the corresponding load database. Point `LOAD_TEST_API_URL` at the gateway. Use the Compose
PostgreSQL, Redis, and Kafka services. Set `RATE_LIMIT_GLOBAL_MAX` high enough for the controlled
load run (for example, `100000`) so the configured IP throttle does not become the workload; keep
Redis enabled and healthy. The scripts classify HTTP 409 business conflicts as expected outcomes,
not request errors; non-2xx responses other than 409 count as unexpected. The race workload counts
only `INSUFFICIENT_SEATS` as its expected rejection.

## Workloads

| Script             | Dataset and workload                                                                                                       | Target (not a measured result)                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `events-list.js`   | 10 VUs ramp to 50 over 30 seconds, then hold 50 for 90 seconds; alternate list/search with varying filters, sort, and page | p95 < 300 ms; unexpected response rate < 0.5%                                              |
| `booking-race.js`  | 100 VUs, one customer and one request each, competing for the 10-seat race event                                           | Exactly 10 bookings, 90 `INSUFFICIENT_SEATS`, 0 seats remaining; database integrity passes |
| `booking-mixed.js` | 10 VUs ramp to 50 over 30 seconds, then hold 50 for 90 seconds; deterministic 70% list, 20% book, 10% cancel iterations    | Booking p95 < 500 ms                                                                       |

Use a separate 30-second warm-up of event listing and a small booking/cancellation sample before
starting recorded runs. Keep the load-test dataset fresh for each measured scenario. Raw request
samples should be written with k6 `--out json=docs/testing/reports/<workload>-raw.json`; each
script's `handleSummary` writes its summary JSON alongside the raw output. The race assertion reads
the summary counter and queries Booking and Inventory independently, then runs the repository's
multi-service integrity checker.

Example invocation after provisioning and starting services:

```sh
node tests/performance/setup.js
k6 run --out json=docs/testing/reports/events-list-raw.json tests/performance/events-list.js
node tests/performance/setup.js
k6 run --out json=docs/testing/reports/booking-race-raw.json tests/performance/booking-race.js
node tests/performance/assert-race.js
node tests/performance/setup.js
k6 run --out json=docs/testing/reports/booking-mixed-raw.json tests/performance/booking-mixed.js
```

## Error classification and analysis

HTTP 409 business conflicts are expected and excluded from the unexpected-response rate. For the
race, only `INSUFFICIENT_SEATS` is counted as the expected rejection; any other unexpected status
or error code is recorded separately. Authentication failures, rate limits, timeouts, server
errors, and other non-2xx/non-409 responses are errors. The workload thresholds are targets and
must not be presented as achieved until a real run produces the summaries.

No indexes or caches should be added based on these scripts alone. If a measured hotspot emerges,
capture `EXPLAIN (ANALYZE, BUFFERS)` in the database owned by the affected service and include the
plan and workload context before proposing a change. Do not run plans against another service's
database.
