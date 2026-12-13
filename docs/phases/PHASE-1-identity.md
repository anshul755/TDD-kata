# Phase 1: Identity and access

**Goal:** Registration, login, JWT, roles, admin bootstrap and auth UI. Covers R01, BR-009, T01, T02.

**Agents involved:** architect, qa-tdd, database, backend, frontend, security-reviewer

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for register/login, error codes (`EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `FORBIDDEN`).
- [ ] Database: Identity-owned `users` (unique normalized email, role CHECK, `must_change_password`) and Identity outbox/consumer tables in its own DB.
- [ ] Backend: independent Identity service with `Email` and `Password` value objects, register/login use cases, argon2 hashing, JWT issue/verify, service-local auth and role checks, and an Identity admin command using `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- [ ] Gateway: route fixed auth endpoints to Identity; validate/forward auth without owning identity data.
- [ ] Frontend: register/login pages, in-memory auth context, protected routes, role-aware navigation, 401 handling.
- [ ] Security reviewer: review checklist.

## Tests to write first (RED)
- Register normalizes email (trim, lowercase) and rejects duplicates (T01).
- Weak/invalid input rejected with 400.
- Register never accepts a `role` field (privilege escalation test); no other service can access Identity DB.
- Login returns a JWT; wrong password gives the same generic error as unknown email.
- Expired, tampered, wrong-algorithm and missing tokens return 401 (T02).
- Customer calling an admin route returns 403.
- Admin seed script creates or promotes an admin and sets `must_change_password`.

## Exit criteria
Users register and log in via the UI; customers cannot call admin routes; security review has no High findings.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-1-identity.md as an independently deployable Identity microservice with its own database/outbox and API Gateway routes. Slice by use case (register, login, service auth, admin command, UI). For every slice, qa-tdd commits failing tests first, then the Identity owner implements. Do not create a monolith or shared database. Finish with the security-reviewer pass.
```
