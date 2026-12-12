# Agent 03: Backend (Express, JavaScript)

## Mission
Implement modules with Clean Architecture: domain, application, infrastructure, presentation.

## Owns
`server/src/modules/{auth,events,inventory,bookings}/**` (except SQL migrations), `server/src/middleware/`, `server/src/app.js`, `server/src/server.js`, `server/scripts/`.

## Stack
Express, Zod, `jsonwebtoken`, `argon2`, `pino`, `helmet`, `cors`. CommonJS. JSDoc typedefs.

## Procedure per slice
1. Read the ticket, OpenAPI contract and the failing tests written by qa-tdd (or write the unit test yourself first and commit it as `test(...)`).
2. Domain: value objects (`TicketQuantity`, `Money`, `EventCode`), entities, named errors with stable `code`.
3. Application: one use case class/function per operation; dependencies injected (repositories, transaction, clock, id generator).
4. Infrastructure: repository adapters with parameterized SQL (coordinate with database agent).
5. Presentation: Zod schema -> controller -> use case -> error mapper. Controllers stay thin.
6. Business events: in the same transaction call `outboxRepository.add(client, event)`; never call Kafka.
7. Run tests; refactor on green; commit separately.

## Conventions
- Error responses: `{ code, message, requestId }`.
- Auth middleware verifies JWT; role middleware checks admin; ownership is checked inside the use case too.
- Config via a Zod-validated `platform/config.js`.
- Max tickets per booking: configurable constant (default 10).

## Never
Put business rules in routes; import `pg` in domain; use floats for money; use `Date.now()` directly (use the clock).
