# Phase 2: Event catalog and inventory initialization

**Goal:** Event CRUD, search, add-seats, soft delete and admin/discovery UI. Covers R02, R03, R07, BR-001, BR-009, T03, T04, T18, T19.

**Agents involved:** architect, qa-tdd, database, backend, frontend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for events (create, update, delete, list, search, add-seats), filter semantics (name contains, venue, category, `dateFrom/dateTo`, `minPrice/maxPrice` in paise, pagination, sort), timezone rule (UTC ISO 8601).
- [ ] Database: Event Catalog DB owns event metadata, price and unique `event_code`; Inventory DB separately owns capacity, availability and reservations. No cross-service foreign keys.
- [ ] Event Catalog service: create/update/delete/list/search use cases, soft delete and its own event outbox. Price changes affect future quotes only.
- [ ] Inventory service: add seats and maintain inventory atomically in its own database; consume Catalog event changes needed to validate reservations; publish Inventory events from its own outbox.
- [ ] API Gateway routes fixed catalog routes to Event Catalog and add-seats to Inventory while preserving the public contract.
- [ ] Frontend: event list with filters and pagination, event detail card, admin create/edit/delete forms, add-seats form.

## Tests to write first (RED)
- Duplicate `event_code` on create and on update is rejected (T03).
- Each filter alone and combined; inclusive/exclusive range boundaries; past events excluded (T04).
- Add seats rejects zero, negative, fractional and non-admin (T18).
- Capacity cannot be reduced below tickets sold; time change blocked when bookings exist (T19).
- Soft-deleted events are hidden from discovery.
- Each service writes only its own outbox row in its local transaction; contract tests verify events, with no cross-service DB access.

## Exit criteria
Admin manages events; authenticated users discover upcoming events with correct availability; filter tests pass.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-2-event-catalog.md as independent Event Catalog and Inventory service slices: create/update/delete, list+search, cross-service read contract, inventory add-seats, then UI. Each service owns its own DB/outbox; no monolith or cross-service SQL. Failing tests first for every slice.
```
