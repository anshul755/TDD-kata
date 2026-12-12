# Event Ticket Booking Platform
## Engineering Architecture & Implementation Roadmap (v2.0)

| Document control | Details |
| --- | --- |
| Document ID | ENG-ROADMAP-001 |
| Version | 2.0 (supersedes 1.0: TypeScript/NestJS leftovers removed; Kafka, Redis, JavaScript and multi-agent workflow added) |
| Status | Proposed, review before implementation |
| Scope | Incubyte TDD Kata assessment MVP |
| Architecture | Modular monolith: Express API + background worker (same codebase), PostgreSQL, Redis, Kafka, React SPA |
| Language | **JavaScript only** (Node.js 20+ CommonJS on server, React JSX on client). No TypeScript. |
| Engineering approach | DDD, Clean Architecture, contract-first APIs, TDD, incremental vertical slices, agentic coding with Codex |
| Suggested path | `docs/engineering-roadmap.md` |

> **Purpose:** master roadmap for a scalable, reliable, readable and testable booking platform, built by multiple Codex agents under one orchestrator. Inspired by product-company practices; not a claim about any company's internal architecture.
>
> **Honesty rule:** this is a plan. Nothing here claims code, tests or benchmarks were run. Test reports and performance numbers must come from real executions.

## Contents

1. Engineering lifecycle
2. Requirements and scope
3. Domain decomposition
4. High-level architecture and tech stack
5. Architecture decisions (ADRs)
6. Low-level design and code organization
7. Repository structure
8. Data ownership and consistency
9. API contracts and Kafka event contracts
10. Phases (implementation milestones)
11. Test-driven development
12. Coding standards (JavaScript)
13. Reliability and failure recovery
14. Redis usage
15. Scalability strategy
16. Testing strategy
17. Git and CI/CD
18. Security and observability
19. Definition of done
20. Documentation and submission
21. Agentic development model
22. Immediate next actions

---

## 1. Engineering lifecycle

Design enough to fix business rules, interfaces and critical risks. Then deliver small vertical slices and revise designs from evidence.

```mermaid
flowchart TD
    A[Assessment requirements] --> B[Domain analysis]
    B --> C[HLD and ADRs]
    C --> D[LLD, schema, API and event contracts]
    D --> E[Foundation: repo, compose stack, CI]
    E --> F[Select one vertical slice]
    F --> G[RED: failing test]
    G --> H[GREEN: minimal code]
    H --> I[REFACTOR]
    I --> J[Integrate UI and API]
    J --> K[Review and CI]
    K --> L{More slices?}
    L -->|Yes| F
    L -->|No| M[Messaging, cache, concurrency, resilience]
    M --> N[Release and documentation]
```

| Stage | Primary output | Exit condition |
| --- | --- | --- |
| Requirements | Traceable scope and invariants | Ambiguities identified |
| Domain design | Bounded contexts, data owners | No ambiguous owner of critical data |
| Architecture | HLD, ADRs, failure modes | Trade-offs reviewed |
| Detailed design | Schema, OpenAPI, event schemas, test cases | Next slice ready |
| Foundation | Repo, Docker Compose (Postgres, Redis, Kafka), CI | Fresh clone runs, green baseline |
| Implementation | Tested vertical slices | Acceptance criteria met |
| Verification | Real test and performance reports | Invariants demonstrated |
| Release | README, runbook, submission | Reproducible setup |

## 2. Requirements and scope

### 2.1 Functional scope

| ID | Assessment requirement | Owner |
| --- | --- | --- |
| R01 | Register, log in, protect endpoints with tokens | Identity |
| R02 | Admin creates, updates, deletes events; unique event codes | Event catalog |
| R03 | List upcoming events; filter by name, venue, category, date range, price range | Event catalog |
| R04 | Book a positive whole number of tickets, within availability, before start | Booking / Inventory |
| R05 | Store user, event, quantity, total price at booking, booking time, status | Booking |
| R06 | Owner-only cancellation before start; restore seats exactly once | Booking / Inventory |
| R07 | Admin can add seats | Inventory |
| R08 | Responsive React + HTML5 + CSS3 + Tailwind SPA: auth, events, booking, history, admin forms | Web client |
| R09 | Persistent database | Platform |
| R10 | TDD, clean code, genuine Git history, AI transparency | Workflow |

### 2.2 Business invariants

| ID | Rule |
| --- | --- |
| BR-001 | Event codes are unique, on create and update. |
| BR-002 | Available seats never go negative. |
| BR-003 | Ticket quantity is an integer >= 1 and <= availability. |
| BR-004 | No booking at or after event start. |
| BR-005 | Only the owner can cancel a booking. |
| BR-006 | Cancellation only before start, never twice. |
| BR-007 | Cancellation restores exactly the booked quantity. |
| BR-008 | Historical total price is immutable. |
| BR-009 | Only admins manage events and add seats. |
| BR-010 | Rejected bookings change nothing. |
| BR-011 | Every successful booking is persisted with required fields and status. |
| BR-012 | **(new)** Redis and Kafka never decide inventory correctness; PostgreSQL is the only authority. |
| BR-013 | **(new)** A domain event is published if and only if its database transaction committed (transactional outbox). |

### 2.3 Non-functional goals (proposed, not measured)

| Attribute | Target / verification |
| --- | --- |
| Correctness | Zero oversold tickets; zero duplicate seat restoration in concurrency tests |
| Latency | p95 event list < 300 ms; p95 booking < 500 ms at a defined workload |
| Error rate | Unexpected 5xx < 0.5% under agreed load |
| Maintainability | Feature ownership, JSDoc contracts, Zod validation at boundaries |
| Security | Server-side roles and ownership checks; protected secrets |
| Testability | Every invariant has a test; aim for 85%+ meaningful coverage |
| Resilience | App stays correct if Redis or Kafka is down (degraded, never wrong) |
| Reproducibility | `docker compose up` + documented commands on a fresh clone |

Define hardware, dataset, request mix, concurrency, warm-up and duration before benchmarking.

### 2.4 Out of scope

Payments/refunds, seat maps, QR tickets, real email/SMS, recommendations, coupons, reviews, dedicated search engine, analytics warehouse, Kubernetes, multi-region. Kafka consumers may only *log* simulated notifications.

## 3. Domain decomposition

| Domain | Responsibility | Location | Class |
| --- | --- | --- | --- |
| Identity & Access | Registration, credentials, JWT, roles | `server/src/modules/auth` | Supporting |
| Event Catalog | Event metadata, codes, price admin, search | `server/src/modules/events` | Business |
| Inventory | Capacity, availability, allocation, restoration | `server/src/modules/inventory` | Core |
| Booking | Reservation lifecycle, history, cancellation | `server/src/modules/bookings` | Core |
| Messaging | Outbox, Kafka producer/consumers, audit | `server/src/modules/messaging`, `server/src/workers` | Supporting |
| Platform | Config, logging, Redis, rate limiting, health | `server/src/platform` | Supporting |
| Product Experience | Customer and admin journeys | `client` | Supporting |

Boundaries:

- **Identity** owns user IDs, normalized emails, password hashes, roles. Public registration always creates a customer.
- **Events** owns metadata, codes, search, admin changes.
- **Bookings and Inventory** share one database and one transaction.
- **Messaging** only reads outbox rows and publishes; consumers never write inventory.
- **API** routes to modules; no business rules in route handlers.
- **Client** improves UX; it never enforces authority.

## 4. High-level architecture and tech stack

```mermaid
flowchart TB
    U[Customer / Admin] --> UI[React SPA]
    UI -->|REST| API[Express API]
    API --> AUTH[Identity]
    API --> EVT[Events]
    API --> BOOK[Bookings + Inventory]
    AUTH --> PG[(PostgreSQL)]
    EVT --> PG
    BOOK --> PG
    API -->|rate limit, catalog cache| R[(Redis)]
    BOOK -->|same tx| OB[(outbox_events table)]
    EVT -->|same tx| OB
    OB --> RELAY[Outbox relay worker]
    RELAY --> K{{Kafka}}
    K --> C1[Cache invalidation consumer]
    K --> C2[Audit log consumer]
    K --> C3[Notification-log consumer]
    C1 --> R
    C2 --> PG
```

Runtime components: **API process**, **worker process** (outbox relay + consumers, same repo, `npm run worker`), PostgreSQL, Redis, Kafka (KRaft single node for local), React SPA.

| Component | Choice | Reason |
| --- | --- | --- |
| Language | JavaScript (Node 20+, CommonJS server; JSX client) | Requested; JSDoc + Zod replace static types |
| Backend | Express.js | Small, well understood |
| Frontend | React 18 + Vite + Tailwind + React Router + TanStack Query | SPA required by assessment |
| Database | PostgreSQL 16 | Transactions, constraints |
| Data access | `pg` + `node-pg-migrate` (SQL migrations) | Explicit transactions, parameterized queries |
| Validation | `zod` | Runtime contracts at every boundary |
| Auth | `jsonwebtoken`, `argon2` (or `bcrypt`) | Signed JWT, strong hashing |
| Cache / limits | Redis 7 via `ioredis`, `rate-limit-redis` + `express-rate-limit` | Rate limiting, catalog cache |
| Messaging | Kafka via `kafkajs` | Outbox publishing, consumers |
| Logging | `pino`, `pino-http` | Structured logs, request IDs |
| Security | `helmet`, `cors` | Headers, origin allow-list |
| API docs | OpenAPI 3 (`docs/api/openapi.yaml`) + `openapi-response-validator` or Zod contract tests | Contract-first |
| Server tests | Jest, Supertest, Testcontainers (Postgres, Redis, Kafka) | Real infrastructure tests |
| Client tests | Vitest + React Testing Library | Fast component tests |
| E2E | Playwright | Browser journeys |
| Load | k6 | Latency and contention |
| Lint/format | ESLint + Prettier, `// @ts-check` NOT used | JS only |
| Local env | Docker Compose | Reproducible stack |
| CI | GitHub Actions | Repeatable checks |

## 5. Architecture decisions

| ADR | Decision | Trade-off |
| --- | --- | --- |
| ADR-001 | Modular monolith | Simple deploy; needs discipline |
| ADR-002 | Express.js + PostgreSQL | Thin handlers required |
| ADR-003 | PostgreSQL authoritative store | Migration discipline |
| ADR-004 | One app-owned database | Module ownership enforced in code |
| ADR-005 | One repo (`server/`, `client/`) | Coordinated changes |
| ADR-006 | Feature-first Clean Architecture | Avoid empty layers |
| ADR-007 | REST first | Needs deadlines |
| ADR-008 | Transactional inventory allocation | Hot-row contention |
| ADR-009 | Booking + Inventory co-located | Independent scaling deferred |
| ADR-010 | JWT + app-level authorization | Expiry and rotation matter |
| ADR-011 | Idempotent booking writes (Postgres table) | Small persisted state |
| ADR-012 | TDD + real DB/Redis/Kafka tests | Test infra cost |
| ADR-013 | One authoritative event+inventory record | Lock rows for edits |
| **ADR-014** | JavaScript with JSDoc and Zod, no TypeScript | Less static checking; compensate with runtime validation and tests |
| **ADR-015** | Transactional outbox, then Kafka | At-least-once delivery; consumers must be idempotent |
| **ADR-016** | Redis is non-authoritative (rate limit, catalog metadata cache) | Cache staleness; availability always read from Postgres |
| **ADR-017** | Worker process separate from API, same codebase | Two entrypoints to operate |
| **ADR-018** | Multi-agent development with file ownership and handoffs | Needs strict branching and review |

ADR template:

```markdown
# ADR-XXX: Title
- Status: Proposed / Accepted / Superseded
- Date:
## Context
## Alternatives considered
## Decision
## Consequences and risks
## Verification / revisit trigger
```

## 6. Low-level design and code organization

```mermaid
flowchart LR
    HTTP[Presentation: routes, controllers, Zod schemas] --> APP[Application: use cases, ports]
    APP --> DOMAIN[Domain: entities, value objects, rules]
    INFRA[Infrastructure: pg repos, Redis, Kafka] --> APP
    INFRA --> DOMAIN
    ROOT[Composition root: app.js, worker.js] --> HTTP
    ROOT --> INFRA
    ROOT --> APP
```

Arrows show source dependency, not request flow. Domain code must not import Express, `pg`, `ioredis` or `kafkajs`.

| Layer | Responsibility | Examples |
| --- | --- | --- |
| Presentation | Validate HTTP shape, authenticate, map errors | `routes.js`, `controller.js`, `schemas.js` |
| Application | One business operation | `create-booking.use-case.js` |
| Domain | Rules and value objects | `ticket-quantity.js`, `money.js`, `booking.js` |
| Infrastructure | Postgres, Redis, Kafka adapters | `booking.repository.js`, `outbox.repository.js` |

Request flow: Route -> Zod validation -> Controller -> Use case -> Domain checks -> Transaction -> Repository -> DB (+ outbox row) -> Response mapping.

JavaScript discipline: JSDoc `@typedef` for commands/results, Zod at every boundary, frozen value objects, named domain errors with stable `code`, dependency injection by constructor/factory arguments.

## 7. Repository structure

```text
event-ticket-booking/
├── AGENTS.md                     # Codex entry point
├── agents/                       # per-agent instruction files
├── server/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/             # domain/ application/ infrastructure/ presentation/
│   │   │   ├── events/
│   │   │   ├── inventory/
│   │   │   ├── bookings/
│   │   │   └── messaging/        # outbox, producer, consumers, topics, schemas
│   │   ├── platform/             # config, db, redis, kafka, logger, errors, clock
│   │   ├── middleware/           # auth, roles, request-id, rate-limit, error-handler
│   │   ├── workers/              # relay.js, consumers.js
│   │   ├── app.js
│   │   ├── server.js
│   │   └── worker.js
│   ├── migrations/
│   ├── scripts/                  # create-admin.js
│   ├── test/                     # shared fixtures, testcontainers helpers
│   └── package.json
├── client/
│   └── src/
│       ├── features/{auth,events,bookings,admin}/
│       ├── components/  api/  routes/  pages/
│       └── main.jsx
├── tests/{contract,e2e,performance}/
├── docs/{requirements,architecture,adr,api,database,testing,phases}/
├── prompts/                      # preserved AI sessions (do not edit)
├── .github/workflows/
├── docker-compose.yml
├── .env.example
└── README.md
```

Module example:

```text
server/src/modules/bookings/
├── domain/        booking.js  ticket-quantity.js  errors.js
├── application/   create-booking.use-case.js  cancel-booking.use-case.js  ports.js
├── infrastructure/booking.repository.js  booking-transaction.js
├── presentation/  routes.js  controller.js  schemas.js
└── __tests__/     *.unit.test.js  *.integration.test.js
```

Frontend is feature-first. Use TanStack Query for server state and React state for local state; no global store.

## 8. Data ownership and consistency

| Table | Owner | Key guarantees |
| --- | --- | --- |
| `users` | Identity | Unique normalized email; role CHECK; `must_change_password` |
| `events` | Events | Unique `event_code`; soft delete; CHECK price >= 0 |
| `event_inventory` (or columns on `events`) | Inventory | `capacity >= 0`, `available_seats BETWEEN 0 AND capacity` |
| `bookings` | Bookings | Immutable `unit_price_minor`, `total_price_minor`; status CHECK |
| `idempotency_keys` | Bookings | Unique (user_id, operation, key); request fingerprint; stored response; 24h retention |
| `outbox_events` | Messaging | Written in the same transaction as the business change |
| `processed_events` | Messaging | Consumer deduplication (consumer_name, event_id) |
| `audit_log` | Messaging | Written by audit consumer; role changes, bookings, cancellations |

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
    EVENTS ||--o{ BOOKINGS : has
    EVENTS ||--|| EVENT_INVENTORY : owns
    EVENTS {
        uuid id PK
        text event_code UK
        text name
        text venue
        text category
        timestamptz starts_at
        bigint unit_price_minor
        text currency
        text status
    }
    EVENT_INVENTORY {
        uuid event_id PK
        int capacity
        int available_seats
    }
    BOOKINGS {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        int tickets
        bigint unit_price_minor
        bigint total_price_minor
        text currency
        timestamptz booked_at
        text status
        timestamptz cancelled_at
    }
    OUTBOX_EVENTS {
        uuid id PK
        text aggregate_type
        text aggregate_id
        text event_type
        jsonb payload
        timestamptz created_at
        timestamptz published_at
    }
```

Money is integer paise (`bigint`), never floats; API currency `INR`; display `₹`. Timestamps are UTC with an injectable clock.

Event change policy: events with bookings are soft-deleted (hidden from discovery, history kept); capacity cannot drop below tickets sold; price changes affect future bookings only; start-time changes are rejected once confirmed bookings exist; a confirmed booking is a reservation, not payment proof.

Admin provisioning: `node server/scripts/create-admin.js` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from env, creates or promotes the user, sets `must_change_password`, never ships a default password. Public registration is always customer. Role changes by admins are audited.

## 9. API contracts and Kafka event contracts

### REST (unchanged assessment routes)

| Method | Route | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/events` | Admin |
| GET | `/api/events` | Authenticated |
| GET | `/api/events/search` | Authenticated |
| PUT | `/api/events/:id` | Admin |
| DELETE | `/api/events/:id` | Admin |
| POST | `/api/events/:id/book` | Authenticated (`Idempotency-Key` header) |
| POST | `/api/events/:id/add-seats` | Admin |
| GET | `/api/bookings/me` | Authenticated |
| POST | `/api/bookings/:id/cancel` | Owner only |
| GET | `/health/live`, `/health/ready` | Public |

Contract details (schemas, pagination, sorting, filters, errors) live in `docs/api/openapi.yaml`.

Create-booking example: request `{ "tickets": 2 }`; `201` response:

```json
{ "bookingId": "…", "eventId": "…", "tickets": 2, "totalPriceMinor": 200000, "currency": "INR", "status": "confirmed" }
```

Error shape: `{ "code": "INSUFFICIENT_SEATS", "message": "Not enough seats available.", "requestId": "…" }`.

| HTTP | Meaning |
| --- | --- |
| 400 | Invalid input |
| 401 | Missing/invalid/expired token |
| 403 | Insufficient role |
| 404 | Not found (also used to hide others' bookings) |
| 409 | Duplicate code, insufficient seats, started event, already cancelled, idempotency conflict |
| 429 | Rate limited |
| 500 | Unexpected failure |
| 503 | Dependency unavailable (Postgres) |

### Kafka topics and envelope

| Topic | Event types | Key |
| --- | --- | --- |
| `user.events.v1` | `UserRegistered`, `UserRoleChanged` | userId |
| `event.events.v1` | `EventCreated`, `EventUpdated`, `EventDeleted`, `SeatsAdded` | eventId |
| `booking.events.v1` | `BookingConfirmed`, `BookingCancelled` | eventId (keeps per-event ordering) |
| `*.dlq.v1` | Failed messages after max retries | original key |

Envelope (JSON, validated with Zod):

```json
{
  "eventId": "uuid",
  "eventType": "BookingConfirmed",
  "version": 1,
  "occurredAt": "2026-01-01T10:00:00.000Z",
  "aggregateId": "uuid",
  "correlationId": "request-id",
  "payload": { }
}
```

Rules: publish only via outbox; at-least-once delivery; consumers dedupe through `processed_events`; schemas are versioned; breaking changes use a new topic version; never put secrets or password hashes in events.

## 10. Phases (implementation milestones)

Each phase has its own file in `docs/phases/`. Vertical slice order: contract, failing tests, domain/use case, DB/API, frontend, integration, review. Keep `main` green; keep genuine red/green commits on feature branches.

| Phase | File | Goal | Exit |
| --- | --- | --- | --- |
| 0 | `PHASE-0-foundation.md` | Repo, compose stack (Postgres, Redis, Kafka), CI, scaffolds | Fresh clone starts; lint/test/build green |
| 1 | `PHASE-1-identity.md` | Register, login, JWT, roles, admin seed, auth UI | Customer cannot run admin routes |
| 2 | `PHASE-2-event-catalog.md` | Event CRUD, search, add-seats, admin UI | Admin manages events; users discover real availability |
| 3 | `PHASE-3-booking.md` | Atomic booking, idempotency, My Bookings UI | No oversell under concurrency |
| 4 | `PHASE-4-cancellation.md` | Owner cancellation, exact-once restore | Seats restored once; history kept |
| 5 | `PHASE-5-kafka-messaging.md` | Outbox, relay, consumers, DLQ | Events published only on commit; consumers idempotent |
| 6 | `PHASE-6-redis.md` | Rate limits, catalog cache with Kafka invalidation | App correct with Redis down |
| 7 | `PHASE-7-reliability-performance.md` | Resilience, k6, metrics, security tests | Real evidence recorded |
| 8 | `PHASE-8-release-submission.md` | README, reports, AI transparency, submission | Reproducible and complete |

Phases 5 and 6 are placed after core booking so the assessment's functionality is complete first. If time is short, phases 5 to 6 are the first to trim; core correctness is never trimmed.

### Example ticket: BOOK-01

Story: as an authenticated customer, I reserve available tickets for an upcoming event.
Acceptance: positive integer quantity; no started/inactive event; insufficient seats rejected; booking, seat change and outbox row commit atomically; historical price preserved; no overselling under concurrency; retry with same key creates no extra booking; UI shows a clear result.
Evidence: unit tests, Postgres integration/concurrency tests, API test, UI journey.

## 11. Test-driven development

Strict Red -> Green -> Refactor. Write the smallest failing test, see it fail for the expected reason, write minimal code, refactor on green, commit often. Never fabricate test-first history.

```javascript
describe('TicketQuantity', () => {
  it('rejects zero tickets', () => {
    expect(() => TicketQuantity.create(0)).toThrow(InvalidTicketQuantityError);
  });
});
```

```javascript
class TicketQuantity {
  constructor(value) { this.value = value; Object.freeze(this); }
  static create(value) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 10) {
      throw new InvalidTicketQuantityError();
    }
    return new TicketQuantity(value);
  }
}
```

Commit pattern: `test(booking): reject zero quantity` then `feat(booking): enforce positive quantity` then `refactor(booking): ...`. Agents must commit the failing test **before** the implementation.

## 12. Coding standards (JavaScript)

| Practice | Standard |
| --- | --- |
| Naming | Business vocabulary: `availableSeats`, `CancelBookingUseCase` |
| Contracts | JSDoc `@typedef` + Zod at boundaries; no `any`-style untyped objects crossing layers |
| Modules | CommonJS on server, ESM/JSX on client; named exports; no circular imports |
| Functions | Small, guard clauses, async/await, no unhandled promises |
| Domain | Explicit invariants, domain errors with `code`; no Express/pg/Redis/Kafka imports |
| Controllers | Thin; no booking rules |
| Persistence | Parameterized queries only; explicit transactions; repositories own SQL |
| Money/time | Integer paise; UTC; injected clock |
| Errors | Stable machine codes; never leak stack traces |
| Config | Zod-validated env; no hard-coded secrets |
| Formatting | ESLint + Prettier in CI |
| Tests | Arrange-Act-Assert; isolated data; deterministic clock |
| Comments | Intent and concurrency reasoning only |

Avoid `Helper`, `Manager`, `Utils` classes and cryptic signatures such as `book(u, e, t)`.

## 13. Reliability and failure recovery

### 13.1 Booking transaction

Postgres is authoritative. One local transaction per reservation; never read-check-write outside a transaction; never trust cache.

```mermaid
sequenceDiagram
    actor Customer
    participant API
    participant DB as PostgreSQL
    Customer->>API: POST book + Idempotency-Key
    API->>DB: BEGIN; insert/lock idempotency record
    API->>DB: SELECT ... FOR UPDATE on event + inventory
    API->>DB: Check status, start time (fresh clock), quantity, price
    alt valid
        API->>DB: Decrement seats, insert booking, insert outbox row
        API->>DB: Save replay response; COMMIT
        API-->>Customer: 201 confirmed
    else rejected
        API->>DB: ROLLBACK
        API-->>Customer: 409/400 error
    end
```

```sql
UPDATE event_inventory
SET available_seats = available_seats - $1
WHERE event_id = $2 AND available_seats >= $1
RETURNING available_seats;
```

Lock or atomically check sale state, price and start time as well; use fresh time after the lock is acquired.

### 13.2 Cancellation transaction

Lock inventory and booking in one consistent order (event inventory first, then booking). Verify owner, `confirmed` status and current time. Set `cancelled`, increment seats and insert a `BookingCancelled` outbox row in one transaction. Duplicate cancellations never restore twice.

### 13.3 Idempotency

Postgres only (not Redis). Scope key to user + operation, store request fingerprint, persist response in the booking transaction. Same key and payload returns the original result; same key with different payload returns 409. Retain 24h, then clean up.

### 13.4 Outbox and consumers

- Business transaction inserts outbox rows. Relay polls unpublished rows with `FOR UPDATE SKIP LOCKED`, publishes to Kafka, marks `published_at`. Crash between publish and mark causes a duplicate publish; consumers dedupe by `eventId`.
- Consumers: manual offset commit after successful processing, bounded retries with exponential backoff and jitter, then DLQ topic. Record each processed `eventId` per consumer in `processed_events`.
- Kafka down: API still books successfully; outbox grows; relay catches up later. Alert on outbox age.

### 13.5 Failure scenarios

| Failure | Expected behavior |
| --- | --- |
| Two users want the final seat | One succeeds, one gets 409 |
| Booking insert fails after decrement | Transaction rolls back |
| Response lost after commit | Retry with same key returns the original booking |
| Two cancellations race | One transition, one restoration |
| Price/start update races with booking | Serialized by row lock |
| Postgres unavailable | 503; no false success |
| Redis unavailable | Rate limiter fails open with log and metric; cache bypassed; correctness unaffected |
| Kafka unavailable | Booking still works; outbox accumulates; relay retries |
| Relay crashes mid-publish | Possible duplicate; consumers dedupe |
| Consumer poison message | Retried, then DLQ |

Use exponential backoff with jitter for transient failures; never retry validation errors or non-idempotent mutations blindly. Separate liveness and readiness. Readiness checks Postgres (required); Redis and Kafka are reported but non-blocking.

## 14. Redis usage

| Use | Design | Never |
| --- | --- | --- |
| Rate limiting | `rate-limit-redis` on login (strict), booking and cancel (moderate), global (loose); keys per IP and per user | Treat rate limiting as inventory protection |
| Catalog metadata cache | Cache filtered/paged event **metadata** (no seat counts) at `catalog:{version}:{filterHash}`, TTL 30 to 60 s | Cache availability for booking decisions |
| Cache invalidation | Kafka `event.events.v1` consumer runs `INCR catalog:version`; stale keys expire by TTL | Scan/delete large key sets |
| Availability overlay | After a cache hit, fetch `available_seats` for the page's event IDs from Postgres in one query | Show cached seat counts as truth |

Redis is optional at runtime: every Redis call has a short timeout and a safe fallback. Not used for sessions (JWT is stateless), locks around inventory, or idempotency.

## 15. Scalability strategy

| Stage | Approach | Trigger |
| --- | --- | --- |
| 1 | Compose: API, worker, Postgres, Redis, Kafka; indexes; pagination | Correctness |
| 2 | Stateless API replicas, connection budgets | CPU/request bottleneck |
| 3 | Wider Redis caching, read replicas where safe | Measured read pressure |
| 4 | More Kafka partitions and consumer instances | Consumer lag |
| 5 | Extract Inventory, dedicated search, partitioning | Proven contention/ownership need |

Replicas share the same authoritative Postgres; hot-event row contention is not removed by scaling the app. Candidate indexes (verify with `EXPLAIN`): unique normalized email, unique event code, `events(starts_at, category)`, `bookings(user_id, booked_at)`, `bookings(event_id)`, partial index on unpublished outbox rows.

Example workload: 100 simultaneous customers each request one ticket for a 10-seat event. Expected: 10 confirmed, 90 rejections, 0 seats left, 0 oversell. Tests assert stored counts, not only HTTP throughput.

## 16. Testing strategy

| Level | Scope | Tools |
| --- | --- | --- |
| Unit | Domain rules, use cases | Jest |
| Integration | Migrations, transactions, locks, outbox, Redis, Kafka | Jest + Testcontainers |
| API | Validation, status codes, guards, schemas | Supertest |
| Contract | OpenAPI and Kafka envelope/schema compatibility | Zod/OpenAPI validators |
| Component | React forms/states/accessibility | Vitest + RTL |
| E2E | Admin and customer journeys, mobile + desktop | Playwright |
| Concurrency | Last-seat, cancel race, price race | Real DB + parallel HTTP |
| Security | Authz, token validation, input attacks | Negative tests |
| Resilience | Redis down, Kafka down, DB down, relay crash | Fault injection |
| Performance | Latency, throughput, contention | k6 |

### Critical test matrix

| ID | Scenario | Expected |
| --- | --- | --- |
| T01 | Duplicate email registration | Rejected; one account |
| T02 | Invalid/expired JWT; customer on admin route | Rejected |
| T03 | Duplicate event code on create/update | Rejected |
| T04 | Each search filter and range boundary | Correct upcoming set |
| T05 | Book zero, negative, fractional | Rejected; inventory unchanged |
| T06 | Book more than available | Rejected; unchanged |
| T07 | Book at/after start | Rejected |
| T08 | Valid booking | Fields and price persisted; seats deducted |
| T09 | Two customers, last seat | Exactly one succeeds |
| T10 | Booking insert failure | Seats rolled back |
| T11 | Retry after lost response | No duplicate |
| T12 | Same key, changed payload | 409 |
| T13 | Price update after booking | Historical total unchanged |
| T14 | Non-owner cancels | Rejected |
| T15 | Cancel before start | Cancelled; seats restored |
| T16 | Cancel after start or twice | Rejected; no extra seats |
| T17 | Concurrent cancellation | One restoration |
| T18 | Add seats invalid/unauthorized | Rejected |
| T19 | Event update with existing bookings (capacity/time rules) | Policy enforced |
| T20 | Price/time update races booking | Serialized result |
| T21 | Postgres down | Safe failure |
| T22 | Sold-out/started UI; cancel UI | Correct states; backend still validates |
| T23 | Full journey on mobile and desktop | Works |
| T24 | Booking commit produces exactly one outbox row; rollback produces none | Verified |
| T25 | Relay crash after publish | Duplicate tolerated; consumers dedupe |
| T26 | Kafka down during booking | Booking succeeds; outbox backlog drains later |
| T27 | Poison message | Retried then DLQ |
| T28 | Redis down | Requests succeed; cache bypassed |
| T29 | Event update invalidates catalog cache | Fresh metadata within bound |
| T30 | Rate limit on login/booking | 429 after threshold |

Record real commands, environment, counts and coverage. Never invent a report.

## 17. Git and CI/CD

```mermaid
flowchart TD
    A[Issue + acceptance criteria] --> B[Feature branch / worktree]
    B --> C[Red Green Refactor commits]
    C --> D[PR + review]
    D --> E[CI]
    E --> F{Pass?}
    F -->|No| C
    F -->|Yes| G[Merge to main]
```

Fresh repository; short-lived branches (`feature/booking-creation`); preserve genuine test-first history; no squashing for this assessment.

Pipeline gates: locked install; ESLint + Prettier; unit tests with coverage; start Postgres, Redis, Kafka services and run migrations; integration + API + contract tests; build server and client; E2E and concurrency tests; secret and dependency scan; publish real reports.

Deployment: immutable images, validated env, backward-compatible migrations via a controlled job, readiness check, smoke tests. No destructive down-migrations as routine rollback.

## 18. Security and observability

### Security baseline

- Argon2id/bcrypt hashes; never log or return hashes.
- JWT: verify signature, algorithm, issuer, audience, expiry; about 30 min access token; secret from env; document rotation.
- Enforce roles and ownership in the API and use cases.
- Zod validation, body size limits, parameterized queries, CORS allow-list, Helmet.
- Access token kept in memory in the SPA (not localStorage).
- Redis-backed rate limits on login and booking.
- HTTPS outside local development; least privilege; no secrets in repo; secret scanning in CI.
- Kafka and Redis ports not exposed publicly in any deployment.

### Operational signals

| Signal | Example |
| --- | --- |
| Logs | pino JSON: requestId, operation, duration, status; no tokens/credentials |
| Metrics | Request rate, latency percentiles, 5xx rate, DB pool saturation |
| Business | Confirmed/cancelled bookings, seat conflicts, invariant failures |
| Messaging | Outbox oldest-unpublished age, consumer lag, DLQ count |
| Cache | Hit ratio, Redis errors/timeouts |
| Health | Liveness, readiness, graceful shutdown (drain HTTP, stop relay, disconnect Kafka/Redis/pg) |
| Runbook | Detect failure, restore data, replay DLQ, verify integrity |

A single-host Compose deployment is not highly available; the 99.9% SLO is aspirational.

## 19. Definition of done

- [ ] Acceptance criteria met; rules traceable to tests (T01 to T30).
- [ ] Genuine test-first history; readable tests.
- [ ] Unit, integration, API and applicable E2E tests pass.
- [ ] OpenAPI, event schemas and migrations updated.
- [ ] Validation, authn, roles, ownership verified.
- [ ] Concurrency, retry, rollback and degraded-dependency cases handled.
- [ ] Architecture boundaries kept; JSDoc contracts present.
- [ ] No secrets or sensitive logs.
- [ ] Lint, build and CI pass.
- [ ] PR reviewed (self-review noted if solo); docs updated.
- [ ] AI-assisted work is transparently documented; sessions preserved.

## 20. Documentation and submission

| ID | Document | Path |
| --- | --- | --- |
| DOC-001 | Requirements baseline | `docs/requirements/requirements.md` |
| DOC-002 | Domain analysis | `docs/architecture/domain-analysis.md` |
| DOC-003 | Quality attributes | `docs/requirements/quality-attributes.md` |
| DOC-004 | High-level design | `docs/architecture/high-level-design.md` |
| DOC-005 | ADRs | `docs/adr/` |
| DOC-006 | Module low-level designs | `docs/architecture/modules/` |
| DOC-007 | Database design and ERD | `docs/database/` |
| DOC-008 | OpenAPI + Kafka event schemas | `docs/api/` |
| DOC-009 | Coding standards | `docs/coding-standards.md` |
| DOC-010 | Test strategy and matrix | `docs/testing/` |
| DOC-011 | Backlog | `docs/backlog.md` |
| DOC-012 | Security design | `docs/architecture/security.md` |
| DOC-013 | Deployment architecture | `docs/deployment.md` |
| DOC-014 | Runbook | `docs/runbook.md` |
| DOC-015 | README and real test reports | root + `docs/testing/reports/` |

### Mandatory Incubyte submission checklist

- [ ] Fresh repository; first commit after receiving the assessment.
- [ ] Public Git URL or verified bundle (`git bundle create <name>.bundle --all` then `git bundle verify`).
- [ ] Comprehensive `README.md`: explanation, frontend/backend setup, screenshots, **My AI Usage** section.
- [ ] Actual test report.
- [ ] AI usage is described truthfully in the submission documentation.
- [ ] All AI sessions preserved unedited in `prompts/` (redact only credentials, personal info, local paths).
- [ ] Be ready to explain AI usage and all architectural decisions in the interview.
- [ ] Optional deployed link.
- [ ] No copied code from other repositories; understand everything you submit.

Describe AI assistance truthfully in the project documentation. Export every Codex session into `prompts/`.

## 21. Agentic development model

Codex works through `AGENTS.md` (root) plus role files in `agents/`. One **orchestrator** plans and reviews; **specialist agents** own disjoint paths and work on separate git worktrees/branches. See `docs/agent-workflow.md`.

| Agent file | Owns |
| --- | --- |
| `agents/00-orchestrator.md` | Planning, task slicing, merge order, review |
| `agents/01-architect.md` | Docs, ADRs, OpenAPI, event schemas |
| `agents/02-database.md` | Migrations, repositories' SQL, indexes |
| `agents/03-backend.md` | Server modules, use cases, routes |
| `agents/04-frontend.md` | React client |
| `agents/05-qa-tdd.md` | Tests first, concurrency, E2E, k6 |
| `agents/06-kafka-messaging.md` | Outbox, relay, producer, consumers |
| `agents/07-redis-cache.md` | Rate limits, cache |
| `agents/08-security-reviewer.md` | Read-only security review |
| `agents/09-devops-ci.md` | Compose, Dockerfiles, CI |
| `agents/10-docs-release.md` | README, reports, AI transparency |

Principles: contract before code; tests before implementation; one owner per path; small PRs; handoff notes between agents; the human reviews and understands everything (the interview requires it).

## 22. Immediate next actions

1. Create a fresh repo; copy these files in; commit `docs: add engineering roadmap and agent instructions`.
2. Start Codex session 1 as the orchestrator with `PHASE-0-foundation.md`.
3. Finalize policies: INR pricing, admin bootstrap, event change rules, token expiry, idempotency retention, max tickets per booking.
4. Complete Phase 0, then run Phases 1 to 4 sequentially (core assessment features).
5. Add Kafka and Redis (Phases 5 to 6) only once core features are green.
6. Measure, document, submit.

**Engineering principle:** build a correct system first, make failure behavior explicit, keep code simple and observable, then scale on evidence.

### Basis and limitations

Requirements source: Incubyte, *TDD Kata: Event Ticket Booking System*, pp. 1 to 4. Endpoint shapes, tooling and targets are engineering choices that can change. Code fragments and diagrams are illustrative; nothing here has been executed.
