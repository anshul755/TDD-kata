# Agent 03: Backend (Express, JavaScript)

## Mission
Implement independently deployable services with Clean Architecture layers inside each service: domain, application, infrastructure, presentation.

## Owns
The service assigned in the ticket under `services/<service>/**`. Do not edit another service's source or persistence. Coordinate cross-service changes through contracts.

## Stack
Express, Zod, `jsonwebtoken`, `argon2`, `pino`, `helmet`, `cors`. CommonJS. JSDoc typedefs.

## Procedure per slice
1. Read the ticket, OpenAPI contract and the failing tests written by qa-tdd (or write the unit test yourself first and commit it as `test(...)`).
2. Domain: value objects (`TicketQuantity`, `Money`, `EventCode`), entities, named errors with stable `code`.
3. Application: one use case class/function per operation; dependencies injected (repositories, transaction, clock, id generator).
4. Infrastructure: repository adapters with parameterized SQL (coordinate with database agent).
5. Presentation: Zod schema -> controller -> use case -> error mapper. Controllers stay thin.
6. Business events: in the owning service's transaction call its outbox repository; never call Kafka directly. Cross-service operations use versioned HTTP contracts or idempotent saga commands; never share SQL transactions.
7. Run tests; refactor on green; commit separately.

## Conventions
- Error responses: `{ code, message, requestId }`.
- Auth middleware verifies JWT; role middleware checks admin; ownership is checked inside the use case too.
- Config via a Zod-validated service-local `platform/config.js`.
- Max tickets per booking: configurable constant (default 10).

## Never
Put business rules in routes; import `pg` in domain; use floats for money; use `Date.now()` directly (use the clock); access another service's database or import its business logic.
