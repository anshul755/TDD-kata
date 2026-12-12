# Handoff: Phase 0 / Architect / Public API contract

- Date: 2026-12-12
- Branch / worktree: `master`, current checkout
- Commits (hashes + messages):
  - `docs(api): openapi contract` (created after this handoff content)

## What was done
Added the OpenAPI 3.0.3 public contract for the API Gateway, with request/response schemas, bearer authentication, pagination, route examples, errors, and the requested error-code table. Descriptions identify Identity, Event Catalog, Inventory, and Booking ownership. Gateway readiness is documented as gateway-local and does not imply downstream health.

## Tests (real command output summary)
- Command: `npx --yes @redocly/cli lint docs/api/openapi.yaml`
- Passed: Redocly reported “API description is valid.” It emitted four recommendations: license metadata is unspecified, localhost is used for the documented local gateway, and health operations have no 4xx responses.

## Contracts changed (OpenAPI, event schemas, migrations)
Created `docs/api/openapi.yaml` as the public route, body, response, auth, and error-code source of truth. No event schemas or migrations changed.

## Open questions / risks
The public API exposes composed Event responses combining Event Catalog metadata and Inventory capacity/availability; the gateway must compose via service APIs, never cross-service database access. `POST /api/auth/change-password` was included as requested even though it was not in roadmap section 9's original route table.

## What the next agent must do
Implement gateway routes against this contract and call owning services through versioned internal contracts. Resolve policy for change-password with the orchestrator if the route inventory is treated as strictly frozen.

## Files touched (must be within own ownership)
- `docs/api/openapi.yaml`
