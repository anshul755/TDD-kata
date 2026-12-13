# AGENTS.md: Event Ticket Booking Platform

Codex reads this file first. Read `docs/engineering-roadmap.md` before any task, then your role file in `agents/`, then the current phase file in `docs/phases/`.

## Project

Event ticket booking MVP (Incubyte TDD Kata). Microservices: independently deployable Identity, Event Catalog, Inventory, Booking, and API Gateway services, plus a React SPA. No monolith.

## Hard rules

1. **JavaScript only.** Never create `.ts` or `.tsx` files, `tsconfig.json`, or TypeScript dependencies. Server is Node 20+ CommonJS (`.js`); client is React JSX (`.jsx`). Use JSDoc `@typedef` and Zod for contracts.
2. **TDD is mandatory.** Write a failing test, run it, confirm it fails for the expected reason, commit it (`test(...)`), then implement (`feat(...)`), then refactor. Never write implementation first and tests after.
3. **Each service's PostgreSQL database is authoritative for data that service owns.** Services never read or write another service's database. Redis and Kafka must never decide correctness (BR-012).
4. **Domain events go through the owning service's transactional outbox** only. Never publish to Kafka directly from a use case (BR-013).
5. **Money** is integer paise. No floats. **Time** is UTC through an injected clock.
6. **Parameterized SQL only.** No string-concatenated queries.
7. **Public API routes are fixed** (see roadmap section 9) and are exposed through the API Gateway. Do not rename them.
8. **Domain layer** must not import `express`, `pg`, `ioredis` or `kafkajs`. Service boundaries must not be bypassed with shared libraries containing business logic or direct database access.
9. **Never commit secrets.** Use `.env.example`. Never log tokens, passwords or hashes.
10. **Do not edit files outside your agent's ownership** (see role file). Ask the orchestrator via a handoff note.
11. **Never fabricate** test results, coverage or benchmark numbers. Paste real command output into reports.
12. **Do not edit `prompts/`.**

## Commands (maintained by the devops agent)

```bash
npm run migrate --prefix services/identity  # repeat for each service's migrations
npm run dev --prefix services/api-gateway   # API Gateway
npm run dev --prefix client                 # SPA
npm test --prefix services/identity         # repeat for each isolated service Jest suite
npm test --prefix client                    # Vitest
npm run lint                                # ESLint + Prettier check (root)
npx playwright test                         # E2E
k6 run tests/performance/booking-race.js    # load
```

## Commit format

Conventional commits only, using `feat`, `fix`, `test`, `refactor`, `docs`, or `chore`.

## Definition of done

See roadmap section 19. A task is not done until tests pass, lint passes, docs/contracts are updated and a handoff note exists.

## Handoff notes

After every task, write `docs/handoffs/<phase>-<agent>-<short-name>.md` using `agents/_handoff-template.md`.

## Conventions (authoritative, override older text)
- Architecture: independently deployable Identity, Event Catalog, Inventory, Booking, and API Gateway services. The client calls the gateway; no shared application process or monolith. Future task prompts must follow this architecture even when older docs or prompt wording conflict; preserve requested outcomes while keeping service boundaries.
- Service boundaries: each service owns its domain logic, API, migrations, deployment config, and PostgreSQL database. A local Compose PostgreSQL server may host separate logical databases for convenience, but schemas/credentials remain service-owned. No cross-service joins, foreign keys, direct repository imports, or shared business-logic packages.
- Server: Node 20+, CommonJS, Jest. Client: React JSX, Vite, Vitest.
- Service layout: services/<service>/{src/{domain,application,infrastructure,presentation,platform},migrations,test,package.json}. The explicitly requested `server/` path is the API Gateway service only; it has no domain database or business-domain modules. Keep layers inside their owning service.
- Errors: each service defines `AppError(code, message, httpStatus, details)` in its own platform/errors.js. Domain errors extend it. Gateway HTTP error body is always `{ code, message, requestId }`.
- Composition root: each service builds its own config, logger, database pool, injected clock, repositories and use cases. The gateway exports `createApp(container)`. Tests use the owning service's isolated test database and a controllable fake clock.
- The root `docker-compose.yml` may share a PostgreSQL server locally only when it provisions separate logical databases and credentials for every service. Never configure services to share one database/schema.
- Clock is { now(): Date }. Never call Date.now() or new Date() in domain/application code; use the injected clock.
- API JSON is camelCase, DB columns snake_case. Money is integer paise in fields ending in Minor. Timestamps are ISO-8601 UTC.
- Integration tests use Docker Compose services through service-specific test database URLs plus REDIS_URL and KAFKA_BROKERS. Not Testcontainers. Each service DB test file truncates only that service's tables in beforeEach. Jest runs with --runInBand.
- Inventory is the sole authority for capacity and availability and serializes reservations in its own local PostgreSQL transaction. Booking never locks or updates Inventory tables.
- Max tickets per booking: config MAX_TICKETS_PER_BOOKING, default 10.
- docs/api/openapi.yaml is the single source of truth for routes, bodies and error codes.
- Cross-service requests use versioned HTTP contracts for immediate commands/queries and Kafka events for asynchronous integration. Every service publishes only from its own transactional outbox; delivery is at least once and consumers are idempotent.
- Booking and Inventory coordinate through an idempotent reservation saga with explicit pending/confirmed/rejected states and compensating release. No distributed SQL transaction or cross-service database transaction.
