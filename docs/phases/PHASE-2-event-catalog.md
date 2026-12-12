# Phase 2: Event catalog and inventory initialization

**Goal:** Event CRUD, search, add-seats, soft delete and admin/discovery UI. Covers R02, R03, R07, BR-001, BR-009, T03, T04, T18, T19.

**Agents involved:** architect, qa-tdd, database, backend, frontend

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for events (create, update, delete, list, search, add-seats), filter semantics (name contains, venue, category, `dateFrom/dateTo`, `minPrice/maxPrice` in paise, pagination, sort), timezone rule (UTC ISO 8601).
- [ ] Database: `events`, `event_inventory`, unique `event_code`, indexes for filters, soft-delete column.
- [ ] Backend: `CreateEventUseCase`, `UpdateEventUseCase` (capacity not below sold; reject start-time change when confirmed bookings exist; price change affects future only), `DeleteEventUseCase` (soft delete), `ListUpcomingEventsUseCase`, `SearchEventsUseCase`, `AddSeatsUseCase` (increments capacity and available seats atomically). Emit outbox rows for `EventCreated/Updated/Deleted/SeatsAdded`.
- [ ] Frontend: event list with filters and pagination, event detail card, admin create/edit/delete forms, add-seats form.

## Tests to write first (RED)
- Duplicate `event_code` on create and on update is rejected (T03).
- Each filter alone and combined; inclusive/exclusive range boundaries; past events excluded (T04).
- Add seats rejects zero, negative, fractional and non-admin (T18).
- Capacity cannot be reduced below tickets sold; time change blocked when bookings exist (T19).
- Soft-deleted events are hidden from discovery.
- Outbox row exists for each admin mutation and none after rollback.

## Exit criteria
Admin manages events; authenticated users discover upcoming events with correct availability; filter tests pass.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-2-event-catalog.md as vertical slices: create event, update/delete rules, list+search, add-seats, then UI. Failing tests first for every slice.
```
