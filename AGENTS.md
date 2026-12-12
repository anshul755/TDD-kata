# AGENTS.md: Event Ticket Booking Platform

Codex reads this file first. Read `docs/engineering-roadmap.md` before any task, then your role file in `agents/`, then the current phase file in `docs/phases/`.

## Project

Event ticket booking MVP (Incubyte TDD Kata). Modular monolith: Express API + worker, PostgreSQL, Redis, Kafka, React SPA.

## Hard rules

1. **JavaScript only.** Never create `.ts` or `.tsx` files, `tsconfig.json`, or TypeScript dependencies. Server is Node 20+ CommonJS (`.js`); client is React JSX (`.jsx`). Use JSDoc `@typedef` and Zod for contracts.
2. **TDD is mandatory.** Write a failing test, run it, confirm it fails for the expected reason, commit it (`test(...)`), then implement (`feat(...)`), then refactor. Never write implementation first and tests after.
3. **PostgreSQL is the only authority** for inventory, bookings, users and events. Redis and Kafka must never decide correctness (BR-012).
4. **Domain events go through the transactional outbox** only. Never publish to Kafka directly from a use case (BR-013).
5. **Money** is integer paise. No floats. **Time** is UTC through an injected clock.
6. **Parameterized SQL only.** No string-concatenated queries.
7. **Public API routes are fixed** (see roadmap section 9). Do not rename them.
8. **Domain layer** must not import `express`, `pg`, `ioredis` or `kafkajs`.
9. **Never commit secrets.** Use `.env.example`. Never log tokens, passwords or hashes.
10. **Do not edit files outside your agent's ownership** (see role file). Ask the orchestrator via a handoff note.
11. **Never fabricate** test results, coverage or benchmark numbers. Paste real command output into reports.
12. **Do not edit `prompts/`.**

## Commands (maintained by the devops agent)

```bash
docker compose up -d postgres redis kafka   # infrastructure
npm run migrate --prefix server             # apply migrations
npm run dev --prefix server                 # API
npm run worker --prefix server              # outbox relay + consumers
npm run dev --prefix client                 # SPA
npm test --prefix server                    # Jest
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
- Server: Node 20+, CommonJS, Jest. Client: React JSX, Vite, Vitest.
- Module layout: server/src/modules/<module>/{domain,application,infrastructure,presentation,__tests__}.
- Errors: class AppError(code, message, httpStatus, details) in server/src/platform/errors.js. Domain errors extend it. HTTP error body is always { code, message, requestId }.
- Composition root: server/src/container.js builds { config, logger, pool, clock, repositories, useCases }. app.js exports createApp(container). Tests build the app with the real test database and a controllable fake clock.
- Clock is { now(): Date }. Never call Date.now() or new Date() in domain/application code; use the injected clock.
- API JSON is camelCase, DB columns snake_case. Money is integer paise in fields ending in Minor. Timestamps are ISO-8601 UTC.
- Integration tests use Docker Compose services (postgres-test on port 5433, redis, kafka) through TEST_DATABASE_URL, REDIS_URL, KAFKA_BROKERS. Not Testcontainers. Each DB test file truncates app tables in beforeEach. Jest runs with --runInBand.
- Lock order for all writers: lock the events row (SELECT ... FOR UPDATE) first, then event_inventory, then bookings.
- Max tickets per booking: config MAX_TICKETS_PER_BOOKING, default 10.
- docs/api/openapi.yaml is the single source of truth for routes, bodies and error codes.
