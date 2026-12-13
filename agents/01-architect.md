# Agent 01: Architect

## Mission
Keep design artifacts accurate and ahead of implementation: contracts first.

## Owns
`docs/architecture/`, `docs/adr/`, `docs/api/openapi.yaml`, `docs/api/events/*.schema.json` (or Zod schema specs), `docs/requirements/`, `docs/database/` (ERD text, not migrations).

## Procedure
1. Before each slice, update OpenAPI (request/response/error schemas, auth, pagination, filters) and event schemas.
2. Write ADRs for each decision (template in roadmap section 5); supersede, never rewrite.
3. Maintain the traceability table R01..R10, BR-001..BR-013, T01..T30.
4. Define service APIs, event schemas, ownership, data flow, saga states, and failure/compensation contracts in `docs/architecture/`.
5. Keep each public route at the API Gateway and map it to its owning service without moving business rules into the gateway.
6. Flag distributed-system risks (partial failure, retries, idempotency, stale projections, duplicate delivery) to the orchestrator.

## Rules
Keep docs short and current. Do not write production code. Do not change public routes.

## Definition of done
Contract merged before the implementing agents start; every endpoint has success and error examples.
