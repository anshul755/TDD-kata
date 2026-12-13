# Event Ticket Booking Platform
## Engineering Architecture & Implementation Roadmap (v3.0)

| Document control | Details |
| --- | --- |
| Document ID | ENG-ROADMAP-001 |
| Version | 3.0 (supersedes 2.0: accepted microservices and database-per-service architecture) |
| Status | Accepted architecture direction |
| Scope | Incubyte TDD Kata assessment MVP |
| Architecture | Microservices: API Gateway, Identity, Event Catalog, Inventory, Booking; PostgreSQL per service, Redis, Kafka, React SPA |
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
| Identity | Registration, credentials, JWT, roles | `services/identity` | Supporting |
| Event Catalog | Event metadata, codes, price admin, search | `services/event-catalog` | Business |
| Inventory | Capacity, availability, allocation, restoration | `services/inventory` | Core |
| Booking | Reservation lifecycle, history, cancellation | `services/booking` | Core |
| API Gateway | Public REST routes, auth verification, routing, request IDs | `services/api-gateway` | Edge |
| Messaging | Per-service outbox relays and idempotent consumers | Within each owning service | Supporting |
| Platform | Service-local config, logging, health; shared infrastructure only | Each service | Supporting |
| Product Experience | Customer and admin journeys | `client` | Supporting |

Boundaries:

- **Identity** owns user IDs, normalized emails, password hashes, roles. Public registration always creates a customer.
- **Event Catalog** owns event metadata, codes, price and search. **Inventory** owns capacity, availability, and reservation transitions.
- **Booking** owns booking history and idempotency. It coordinates with Inventory using an idempotent reservation saga; it never reads or writes Inventory storage.
- Each service owns a separate PostgreSQL database and schema. No cross-service joins, foreign keys, database credentials, or shared transactions.
- Every service writes its own outbox in the same local transaction as its state change. Relays publish to Kafka; consumers are idempotent and never mutate another service's database.
- **API Gateway** owns the fixed public routes, validates/forwards requests, and maps service errors; business rules remain in their owning services.
- **Client** improves UX; it never enforces authority.

## 4. High-level architecture and tech stack

```mermaid
flowchart TB
    U[Customer / Admin] --> UI[React SPA]
    UI -->|fixed public REST API| GW[API Gateway]
    GW --> ID[Identity Service]
    GW --> CAT[Event Catalog Service]
    GW --> INV[Inventory Service]
    GW --> BOOK[Booking Service]
    BOOK -->|quote / metadata API| CAT
    BOOK -->|idempotent reserve / release API| INV
    ID --> IDDB[(Identity DB)]
    CAT --> CATDB[(Catalog DB)]
    INV --> INVDB[(Inventory DB)]
    BOOK --> BOOKDB[(Booking DB)]
    ID --> IDK[Outbox relay]
    CAT --> CATK[Outbox relay]
    INV --> INVK[Outbox relay]
    BOOK --> BOOKK[Outbox relay]
    IDK --> K{{Kafka}}
    CATK --> K
    INVK --> K
    BOOKK --> K
    K --> C[Idempotent service consumers]
    C --> R[(Redis: cache / limits only)]
```

Runtime components: independently deployable API Gateway, Identity, Event Catalog, Inventory, and Booking services; a database owned by each service; service-local outbox relays/consumers; PostgreSQL, Redis, Kafka (KRaft single node for local), and React SPA. A monorepo is allowed, but no shared server runtime or shared database is allowed.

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
| Service tests | Jest, Supertest, Docker Compose infrastructure | Test each service against its own database; test cross-service contracts and failure behavior |
| Client tests | Vitest + React Testing Library | Fast component tests |
| E2E | Playwright | Browser journeys |
| Load | k6 | Latency and contention |
| Lint/format | ESLint + Prettier, `// @ts-check` NOT used | JS only |
| Local env | Docker Compose | Reproducible stack |
| CI | GitHub Actions | Repeatable checks |

## 5. Architecture decisions

| ADR | Decision | Trade-off |
| --- | --- | --- |
| ADR-001 | Independently deployable microservices by bounded context | More operational and integration complexity |
| ADR-002 | Express.js + PostgreSQL | Thin handlers required |
| ADR-003 | PostgreSQL authoritative store | Migration discipline |
| ADR-004 | Database per service; no shared schemas or cross-service SQL | Eventual consistency and duplicated read models |
| ADR-005 | Monorepo may contain services, but every service has its own runtime, package, API, migrations, and deployment | Coordinated changes while preserving deployability |
| ADR-006 | Feature-first Clean Architecture | Avoid empty layers |
| ADR-007 | REST first | Needs deadlines |
| ADR-008 | Transactional inventory allocation | Hot-row contention |
| ADR-009 | Booking and Inventory are separate services coordinated by an idempotent reservation saga | Eventual consistency and compensation are required |
| ADR-010 | JWT + app-level authorization | Expiry and rotation matter |
| ADR-011 | Idempotent booking writes (Postgres table) | Small persisted state |
| ADR-012 | TDD + real DB/Redis/Kafka tests | Test infra cost |
| ADR-013 | Inventory service exclusively owns capacity and availability; Catalog owns event metadata and price | Cross-service contracts keep read models aligned |
| **ADR-014** | JavaScript with JSDoc and Zod, no TypeScript | Less static checking; compensate with runtime validation and tests |
| **ADR-015** | Transactional outbox, then Kafka | At-least-once delivery; consumers must be idempotent |
| **ADR-016** | Redis is non-authoritative (rate limit, catalog metadata cache) | Cache staleness; availability always read from Postgres |
| **ADR-017** | Background relays and consumers deploy with or separately from their owning service; no shared worker that owns multiple domains | More service workloads to operate |
| **ADR-018** | Multi-agent development with file ownership and handoffs | Needs strict branching and review |
| **ADR-019** | API Gateway plus Identity, Event Catalog, Inventory, and Booking microservices; database per service | More deployment and contract-management overhead |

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
    CLIENT[React client] --> GW[API Gateway]
    GW --> ID[Identity API]
    GW --> CAT[Catalog API]
    GW --> INV[Inventory API]
    GW --> BOOK[Booking API]
    BOOK -->|versioned HTTP contract| CAT
    BOOK -->|idempotent command API| INV
    ID --> IDDB[(Identity DB)]
    CAT --> CATDB[(Catalog DB)]
    INV --> INVDB[(Inventory DB)]
    BOOK --> BOOKDB[(Booking DB)]
    ID -. events .-> K{{Kafka}}
    CAT -. events .-> K
    INV -. events .-> K
    BOOK -. events .-> K
```

Each service contains its own Clean Architecture layers and composition root. Service-to-service calls cross versioned HTTP or event contracts; importing another service's source or opening its database is forbidden. Domain code must not import Express, `pg`, `ioredis` or `kafkajs`.

| Layer | Responsibility | Examples |
| --- | --- | --- |
| Presentation | Validate HTTP shape, authenticate, map errors | `routes.js`, `controller.js`, `schemas.js` |
| Application | One business operation | `create-booking.use-case.js` |
| Domain | Rules and value objects | `ticket-quantity.js`, `money.js`, `booking.js` |
| Infrastructure | That service's Postgres, Redis, Kafka adapters | service-local repositories and outbox adapter |

Request flow: Gateway route -> owning service API -> Zod validation -> use case -> domain checks -> local transaction -> own repository + outbox -> response mapping. Cross-service workflows use idempotent APIs and sagas, never distributed transactions.

JavaScript discipline: JSDoc `@typedef` for commands/results, Zod at every boundary, frozen value objects, named domain errors with stable `code`, dependency injection by constructor/factory arguments.

## 7. Repository structure

```text
event-ticket-booking/
├── AGENTS.md
├── agents/
├── services/
│   ├── api-gateway/       # public API routes, auth verification, routing
│   ├── identity/          # own runtime, package, DB, migrations, outbox
│   ├── event-catalog/     # own runtime, package, DB, migrations, outbox
│   ├── inventory/         # own runtime, package, DB, migrations, outbox
│   └── booking/           # own runtime, package, DB, migrations, outbox
├── client/src/            # React SPA
├── packages/              # optional contracts/tooling only; no shared business logic
├── tests/{contract,e2e,performance}/
├── docs/
├── prompts/                # preserved AI sessions (do not edit)
├── docker-compose.yml
└── .env.example
```

Each service owns its `package.json`, `Dockerfile`, runtime entrypoint, config, migrations, database credentials, test fixtures, and deployment lifecycle. A monorepo is allowed; a shared server runtime or shared database schema is not. A local PostgreSQL instance may host separate logical databases for convenience, while production uses isolated service-owned database instances/credentials.

Example service layout:

```text
services/booking/
├── src/{domain,application,infrastructure,presentation,platform}/
├── migrations/       # Booking database only
├── test/             # isolated fixtures and test database
├── Dockerfile
└── package.json
```
## 8. Data ownership and consistency

| Database / records | Owner | Key guarantees |
| --- | --- | --- |
| Identity DB: `users`, `outbox_events` | Identity | Unique normalized email; role CHECK; `must_change_password`; local outbox |
| Catalog DB: `events`, `outbox_events` | Event Catalog | Unique event code; soft delete; nonnegative price; local outbox |
| Inventory DB: `event_inventory`, `reservations`, `outbox_events` | Inventory | Capacity/availability checks; idempotent reserve/release; local outbox |
| Booking DB: `bookings`, `idempotency_keys`, `saga_state`, `outbox_events` | Booking | Immutable price snapshot; idempotency; saga recovery; local outbox |
| Consumer records and projections | Owning consumer service | Deduplication and projections are local; never write another service's tables |
| Audit records | Audit service, if deployed | Consumes events and owns audit data |

There are no cross-service foreign keys, relational joins, shared schemas, or database credentials. Booking stores stable `userId` and `eventId` references plus the immutable quote/price snapshot. Inventory stores `eventId` as a value and owns the authoritative capacity and availability. Services reconcile read models through versioned events; Redis and Kafka never determine correctness.

Money is integer paise (`bigint`), never floats; API currency `INR`; display in rupees. Timestamps are UTC with an injected clock in every service.

Event Catalog owns event metadata, price, status, and event-code uniqueness. Inventory owns capacity and reservation state. Catalog changes that affect booking eligibility publish versioned events; Inventory maintains the minimum local data it needs to validate a reservation. A quote returned by Catalog is versioned and treated as the immutable price snapshot for that booking.

Admin provisioning is an Identity service command using `ADMIN_EMAIL` and `ADMIN_PASSWORD`; it creates or promotes the user and sets `must_change_password`, never ships a default password. Public registration is always customer. Role changes by admins are audited.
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

All public routes are exposed by the API Gateway and routed to their owning service. The gateway does not own business rules or query service databases. Service-to-service HTTP contracts are versioned independently from the public contract. Booking calls Catalog for a quote and Inventory for reservation commands; asynchronous domain events use Kafka.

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
| 503 | Required dependency or downstream service unavailable |

### Kafka topics and envelope

| Topic | Event types | Key |
| --- | --- | --- |
| `user.events.v1` | `UserRegistered`, `UserRoleChanged` | userId |
| `event.events.v1` | `EventCreated`, `EventUpdated`, `EventDeleted` | eventId |
| `inventory.events.v1` | `SeatsAdded`, `InventoryReserved`, `InventoryReleased` | eventId / reservationId |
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
| 0 | `PHASE-0-foundation.md` | API Gateway and service scaffolds, isolated databases, Compose, CI | Fresh clone starts each service independently; lint/test/build green |
| 1 | `PHASE-1-identity.md` | Register, login, JWT, roles, admin seed, auth UI | Customer cannot run admin routes |
| 2 | `PHASE-2-event-catalog.md` | Event CRUD, search, add-seats, admin UI | Admin manages events; users discover real availability |
| 3 | `PHASE-3-booking.md` | Booking/Inventory reservation saga, idempotency, My Bookings UI | No oversell under concurrency; saga recovers |
| 4 | `PHASE-4-cancellation.md` | Owner cancellation saga and idempotent release | Seats restored once; history kept |
| 5 | `PHASE-5-kafka-messaging.md` | Outbox, relay, consumers, DLQ | Events published only on commit; consumers idempotent |
| 6 | `PHASE-6-redis.md` | Rate limits, catalog cache with Kafka invalidation | App correct with Redis down |
| 7 | `PHASE-7-reliability-performance.md` | Resilience, k6, metrics, security tests | Real evidence recorded |
| 8 | `PHASE-8-release-submission.md` | README, reports, AI transparency, submission | Reproducible and complete |

Microservice boundaries and database-per-service are part of Phase 0, not a later extraction. Later phases add behavior without consolidating service data or runtime. Kafka/Redis functionality may be phased, but service ownership and isolation are never trimmed.

### Example ticket: BOOK-01

Story: as an authenticated customer, I reserve available tickets for an upcoming event.
Acceptance: positive integer quantity; no started/inactive event; insufficient seats rejected; Booking and Inventory commit only their own state and outbox locally; the saga reaches a confirmed or rejected terminal state; historical quote preserved; no overselling under concurrency; retry with same key creates no extra booking; UI shows a clear result.
Evidence: unit tests, per-service Postgres integration/concurrency tests, HTTP/event contract tests, API test, UI journey, and saga failure/recovery tests.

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

Each service's Postgres database is authoritative for its own records. Inventory performs availability checks and seat changes atomically in its local transaction. Booking coordinates the workflow through an idempotent saga; there is no cross-service transaction. Never trust a cache for a reservation decision.

```mermaid
sequenceDiagram
    actor Customer
    participant GW as API Gateway
    participant B as Booking Service
    participant C as Catalog Service
    participant I as Inventory Service
    participant BD as Booking DB
    participant IDB as Inventory DB
    Customer->>GW: POST book + Idempotency-Key
    GW->>B: forward authenticated request
    B->>BD: BEGIN; create/replay idempotency + pending saga
    B->>C: request immutable event price/status quote
    C-->>B: versioned quote
    B->>I: reserve(eventId, quantity, reservationId)
    I->>IDB: BEGIN; lock inventory; validate; reserve + outbox; COMMIT
    I-->>B: reserved or rejected (idempotent response)
    alt reserved
        B->>BD: mark confirmed; save replay response + outbox; COMMIT
        B-->>GW: 201 confirmed
        GW-->>Customer: 201 confirmed
    else rejected
        B->>BD: mark rejected + save replay response; COMMIT
        B-->>GW: 409/400 error
        GW-->>Customer: 409/400 error
    end
```

Inventory's local transaction locks its own inventory row (or uses one conditional update) and persists the idempotent reservation. Only Inventory executes this SQL. Booking has no Inventory SQL access.

Inventory checks current event eligibility and its injected clock when accepting a reservation. Catalog quote/version semantics define the price snapshot; no service attempts a cross-database lock.

### 13.2 Cancellation transaction

Booking verifies owner and confirmed state in its local database, records a cancellation saga/idempotency key, then calls Inventory's idempotent release command. Inventory restores seats and writes its own outbox in one local transaction. Booking marks the booking cancelled and writes its own outbox after successful release. Retries and saga recovery handle timeouts or process crashes; duplicate cancellations never restore twice. No service locks another service's rows.

### 13.3 Idempotency

Booking DB only (not Redis). Scope key to user + operation, store request fingerprint and saga progress. Same key and payload returns the same eventual result; same key with different payload returns 409. Inventory separately deduplicates reservation/release commands by stable reservation ID. Retain idempotency records at least 24h and clean up after saga completion.

### 13.4 Outbox and consumers

- Each service's local business transaction inserts its own outbox row. Its relay polls its local outbox with `FOR UPDATE SKIP LOCKED`, publishes to Kafka, and marks it. Crash between publish and mark causes a duplicate; consumers dedupe by `eventId` in their own storage.
- Consumers: manual offset commit after successful processing, bounded retries with exponential backoff and jitter, then DLQ topic. Never write another service's database; request a command through that service's API when a reaction is required.
- Kafka down: local service writes still commit with an outbox backlog. Synchronous Booking-to-Inventory HTTP commands remain idempotent; asynchronous event-driven work catches up later. Alert on outbox age and saga age.

### 13.5 Failure scenarios

| Failure | Expected behavior |
| --- | --- |
| Two users want the final seat | One succeeds, one gets 409 |
| Inventory write fails after decrement | Inventory's local transaction rolls back |
| Booking persistence fails after Inventory reserves | Saga retries confirmation or issues idempotent compensation |
| Response lost after commit | Retry with same key returns the original booking |
| Two cancellations race | One transition, one restoration |
| Price/start update races with booking | Versioned quote and Inventory eligibility checks define the accepted booking snapshot |
| Owning service Postgres unavailable | 503; no false success from that service |
| Redis unavailable | Rate limiter fails open with log and metric; cache bypassed; correctness unaffected |
| Kafka unavailable | Local commits continue; service outboxes accumulate; relays retry |
| Relay crashes mid-publish | Possible duplicate; consumers dedupe |
| Consumer poison message | Retried, then DLQ |

Use exponential backoff with jitter for transient failures; never retry validation errors or non-idempotent mutations blindly. Separate liveness and readiness. Each service readiness checks its own Postgres database and required downstreams; Redis/Kafka follow that service's degraded-mode policy. Gateway health distinguishes gateway health from downstream health.

## 14. Redis usage

| Use | Design | Never |
| --- | --- | --- |
| Rate limiting | Gateway Redis limits by IP; owning services may add per-user limits; keys per IP/user | Treat rate limiting as inventory protection |
| Catalog metadata cache | Event Catalog caches its metadata/read model at `catalog:{version}:{filterHash}`, TTL 30 to 60 s | Cache availability for booking decisions |
| Cache invalidation | Event Catalog consumes versioned events and invalidates its own cache; TTL bounds staleness | Scan/delete large key sets |
| Availability overlay | Event Catalog obtains availability through Inventory's read API or an Inventory event projection | Query another service's database or show stale counts as truth |

Redis is optional at runtime: every Redis call has a short timeout and a safe fallback. Not used for sessions (JWT is stateless), locks around inventory, or idempotency.

## 15. Scalability strategy

| Stage | Approach | Trigger |
| --- | --- | --- |
| 1 | Compose: gateway and independently deployable services, isolated DBs, Redis, Kafka | Correctness and ownership |
| 2 | Scale each stateless service independently; set per-service connection budgets | Measured CPU/request bottleneck |
| 3 | Add service-owned caches/read models where safe | Measured read pressure |
| 4 | More Kafka partitions and consumer instances per service | Consumer lag |
| 5 | Tune/split service data or add dedicated search | Proven contention/ownership need |

Each service scales against its own database and connection budget. Inventory hot-row contention remains local to Inventory and is measured there. Candidate indexes belong to their owning service and require `EXPLAIN` evidence: normalized email, event code, catalog filter fields, booking history, Inventory reservation uniqueness, and each service's unpublished outbox rows.

Example workload: 100 simultaneous customers each request one ticket for a 10-seat event. Expected: 10 confirmed, 90 rejections, 0 seats left, 0 oversell. Tests assert stored counts, not only HTTP throughput.

## 16. Testing strategy

| Level | Scope | Tools |
| --- | --- | --- |
| Unit | Domain rules, use cases | Jest |
| Integration | Service-owned migrations, local transactions, locks, outboxes, Redis, Kafka | Jest + Docker Compose; separate DB per service |
| API | Validation, status codes, guards, schemas | Supertest |
| Contract | OpenAPI and Kafka envelope/schema compatibility | Zod/OpenAPI validators |
| Component | React forms/states/accessibility | Vitest + RTL |
| E2E | Admin and customer journeys, mobile + desktop | Playwright |
| Concurrency | Last-seat, reserve/release retries, cancellation and quote races | Inventory DB + parallel service/API calls |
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
| T10 | Inventory mutation failure; Booking confirmation failure after reservation | Inventory local rollback; Booking saga retries or compensates |
| T11 | Retry after lost response | No duplicate |
| T12 | Same key, changed payload | 409 |
| T13 | Price update after booking | Historical total unchanged |
| T14 | Non-owner cancels | Rejected |
| T15 | Cancel before start | Cancelled; seats restored |
| T16 | Cancel after start or twice | Rejected; no extra seats |
| T17 | Concurrent cancellation | One restoration |
| T18 | Add seats invalid/unauthorized | Rejected |
| T19 | Event update with existing bookings (capacity/time rules) | Policy enforced |
| T20 | Price/time update races booking | Quote version and Inventory eligibility contract produce a defined result |
| T21 | Postgres down | Safe failure |
| T22 | Sold-out/started UI; cancel UI | Correct states; backend still validates |
| T23 | Full journey on mobile and desktop | Works |
| T24 | Each service state transition produces one local outbox row; rollback produces none | Verified independently per service |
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

Pipeline gates: locked install; ESLint + Prettier; per-service unit tests with coverage; start isolated service databases, Redis and Kafka; run each service's migrations; integration + API + contract tests; build/deploy each service and client; E2E, saga, and concurrency tests; secret and dependency scan; publish real reports.

Deployment: immutable images, validated env, backward-compatible migrations via a controlled job, readiness check, smoke tests. No destructive down-migrations as routine rollback.

## 18. Security and observability

### Security baseline

- Argon2id/bcrypt hashes; never log or return hashes.
- JWT: verify signature, algorithm, issuer, audience, expiry; about 30 min access token; secret from env; document rotation.
- Gateway performs edge authentication and rate limiting; owning services enforce authorization and ownership again at the business boundary.
- Zod validation, body size limits, parameterized queries, CORS allow-list, Helmet.
- Access token kept in memory in the SPA (not localStorage).
- Gateway Redis-backed rate limits on login and booking routes, with owning-service limits where needed.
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
| Health | Per-service liveness/readiness and shutdown (drain HTTP, stop owned relays/consumers, disconnect Kafka/Redis/own DB) |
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
