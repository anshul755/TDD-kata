# Event Ticket Booking Platform

A JavaScript monorepo for an event ticketing system built as independently deployable services. The API Gateway exposes the public REST contract, while Identity, Event Catalog, Inventory and Booking own separate responsibilities and databases.

## Architecture

```mermaid
flowchart LR
  Browser[React client] --> Gateway[Express API Gateway]
  Gateway --> Identity[Identity service]
  Gateway --> Catalog[Event Catalog service]
  Gateway --> Inventory[Inventory service]
  Gateway --> Booking[Booking service]
  Identity --> IdentityDB[(Identity Postgres DB)]
  Catalog --> CatalogDB[(Catalog Postgres DB)]
  Inventory --> InventoryDB[(Inventory Postgres DB)]
  Booking --> BookingDB[(Booking Postgres DB)]
  IdentityDB --> Kafka[(Kafka)]
  CatalogDB --> Kafka
  BookingDB --> Kafka
  Kafka --> CatalogWorker[Catalog worker]
  Kafka --> BookingWorker[Booking worker]
  Catalog --> Redis[(Redis metadata cache)]
  Booking --> Redis
```

In local Compose, one Postgres server hosts separate logical databases. Each service owns its schema, migrations and outbox. The Gateway authenticates and routes requests; business rules and data access stay with the owning service.

## Stack

- Node.js 20+; JavaScript CommonJS on server services, React JSX client
- Express, PostgreSQL, KafkaJS, Redis/ioredis, Zod
- React, Vite, TanStack Query, Tailwind CSS
- Jest/Supertest, Vitest/React Testing Library, Playwright
- Docker Compose for local infrastructure and service processes

## Prerequisites

Install Node.js 20 or newer, npm, Docker Engine with Compose, and (optionally) Playwright browser dependencies. Copy `.env.example` to `.env`, replace every placeholder secret/password, and configure service database URLs. Do not commit `.env`.

## Local setup

1. Install workspace dependencies: `npm ci`, `npm ci --prefix server`, `npm ci --prefix client`, and `npm ci --prefix` each service directory when running packages directly.
2. Create `.env` from `.env.example`; use the documented `*_DOCKER` URLs for Compose networking and host URLs when running services directly.
3. Start infrastructure: `docker compose up -d postgres postgres-test redis kafka`.
4. Apply service migrations and create Kafka topics: `npm run migrate`, then `npm run create-topics`.
5. Start all containers with `docker compose up -d --build`. The Compose migration job runs before application services.
6. Provision an admin in the Identity container after setting `ADMIN_EMAIL` and `ADMIN_PASSWORD`: `docker compose exec identity npm run create-admin`.
7. Open the client at <http://localhost:5173>; the gateway health endpoints are <http://localhost:4000/health/live> and <http://localhost:4000/health/ready>.

To run processes outside Compose, start Postgres, Redis and Kafka first, then run each service from its directory (`npm start`; workers use `npm run worker` where the script exists), run the gateway with `npm start --prefix server`, and run the client with `npm run dev --prefix client`. Set the corresponding service URLs and ports in the environment.

## Browser sessions

Sign in once at [localhost](http://localhost:5173/events). Reloading a protected page restores the session until its original expiry (30 minutes by default). **Log out** or **Sign out** on mobile revokes that browser session. Other open tabs on the same origin receive a sign-out notification in browsers with BroadcastChannel support. Use the same hostname throughout a session.

For existing installations, apply Identity migration `003_browser_sessions.sql` as the Identity database owner. The Compose migration job includes this migration on a fresh build. For an upgrade of a running local stack, run the following commands from the repository root.

```sh
docker compose build identity server client
docker compose run --rm --no-deps identity npm run migrate
docker compose up -d --no-deps --wait identity server client
```

The app keeps access tokens in memory. Identity stores a digest of the browser session ID. See [session security and hosting](docs/architecture/security.md) for the cookie settings and deployment requirements.

## Optional local demo events

The sample catalog contains 20 Indian events in 12 categories from December 2026 through March 2027. Prices and seats are simulated. A booking in the demo does not grant admission. Eight listings use [published schedules](docs/handoffs/phase-2-backend-demo-schedule.md#schedule-sources).

After local setup, run the command from the repository root on the host. Use the local development database only. The command requires `NODE_ENV=development` and loopback URLs for Catalog PostgreSQL, Inventory and optional Redis. In PowerShell, run these settings in a child process so they apply only to the seed.

```powershell
cmd.exe /d /c "set NODE_ENV=development&& set DEMO_SEED_CONFIRM=LOAD_DEMO_DATA&& npm run seed:demo --prefix services/event-catalog"
```

On macOS or Linux, run `NODE_ENV=development DEMO_SEED_CONFIRM=LOAD_DEMO_DATA npm run seed:demo --prefix services/event-catalog`.

Sign in and open [Events](http://localhost:5173/events). Try filtering by **Concerts** and entering **Jaipur** in the venue filter. Rerunning the command skips existing event codes and events that have started. It leaves bookings and remaining seats unchanged.

## Tests and checks

| Check | Command |
| --- | --- |
| Lint | `npm run lint` |
| Format files | `npm run format` |
| Check formatting | `npm run format:check` |
| Gateway Jest suite with coverage | `npm test --prefix server -- --coverage` or `npm run test:coverage --prefix server` |
| Identity service tests | `npm test --prefix services/identity` |
| Event Catalog service tests | `npm test --prefix services/event-catalog` |
| Inventory service tests | `npm test --prefix services/inventory` |
| Booking service tests | `npm test --prefix services/booking` |
| Client Vitest suite | `npm test --prefix client` |
| Browser E2E | `npm run test:e2e` |
| Integrity checks | `npm run check-integrity --prefix server` (requires each service DB URL) |
| Contract-to-gateway route audit | `npm run audit:routes` |
| Secret pattern scan | `npm run scan:secrets` |

Service integration suites and E2E require their configured databases and brokers. See [the latest test report](docs/testing/reports/test-report.md) for observed execution results and environment limits.

## Public API

The authoritative contract is [docs/api/openapi.yaml](docs/api/openapi.yaml). All listed public routes except registration, login and health routes require a Bearer token.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Register a customer |
| POST | `/api/auth/login` | Obtain an access token or start, restore or end a browser session |
| POST | `/api/auth/change-password` | Change password |
| GET | `/api/events` | Browse upcoming events |
| GET | `/api/events/search` | Filter and sort upcoming events |
| POST | `/api/events` | Admin creates an event |
| PUT | `/api/events/{id}` | Admin updates event metadata |
| DELETE | `/api/events/{id}` | Admin soft-deletes an event |
| POST | `/api/events/{id}/add-seats` | Admin increases capacity |
| POST | `/api/events/{id}/book` | Create booking (customer or admin) |
| GET | `/api/bookings/me` | List caller's bookings |
| POST | `/api/bookings/{id}/cancel` | Cancel caller's booking |
| GET | `/health/live` | Process liveness |
| GET | `/health/ready` | Gateway readiness and dependency state |

## Design decisions

- Booking correctness is enforced by Inventory reservation and Booking orchestration, with durable state and compensating actions across service boundaries.
- Booking requests accept idempotency keys; durable records prevent duplicate operations on retry.
- Each event-producing service writes an outbox record with its state change. Workers publish at least once; consumers deduplicate.
- Redis is an optimization for metadata and rate limiting. Availability is fetched from Inventory and is never taken from cache; Redis failures must not change business correctness.
- Event deletion is soft deletion. Historical bookings remain visible and retain their booking-time price snapshot.
- Prices and totals are integer paise, exposed in fields ending in `Minor`, with INR currency.
- Each service owns its database and migration history. Cross-service workflows use APIs/events rather than shared transactions.

## Known limitations

- Local Compose uses one Postgres server for isolated service databases and is a development topology, not a production deployment design.
- Kafka is at-least-once; operational replay and poison-message recovery require care to avoid repeated side effects.
- Logout revokes browser recovery immediately. Password changes, role changes and user removal invalidate existing browser sessions for the account. Previously issued bearer JWTs remain usable until their original expiration.
- Multi-service workflows can have temporary intermediate states while retries or compensation run.
- Full E2E and performance results depend on Docker, service databases and Kafka being available. The latest run status is in the test report; performance is marked NOT RUN where no measurement was captured.

## Project structure

```text
server/                 Public API Gateway
services/identity/      Authentication and user ownership
services/event-catalog/ Event metadata and discovery
services/inventory/     Capacity and available-seat ownership
services/booking/       Booking lifecycle, orchestration and worker
client/                 React web application
docs/api/               OpenAPI source of truth
docs/adr/               Architecture decision records
tests/e2e/              Playwright journeys
tests/performance/      k6 workload scripts
```

## Screenshots

- Desktop discovery: **ADD SCREENSHOT**
- Booking flow: **ADD SCREENSHOT**
- Admin event management: **ADD SCREENSHOT**
- Mobile journey: **ADD SCREENSHOT**

## My AI Usage

**TEMPLATE — complete truthfully before submission.** Remove tools that were not used and add all relevant tools, models and human review details.

| Tool or model | How it was used | What I reviewed or changed |
| --- | --- | --- |
| `[name and version]` | `[planning, code, tests, documentation, etc.]` | `[specific human verification]` |

Disclose generated or assisted work according to the submission requirements. Do not claim tests, screenshots, reviews or measurements that were not personally verified.
