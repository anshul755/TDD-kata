# Phase 1: Identity and access

**Goal:** Registration, login, JWT, roles, admin bootstrap and auth UI. Covers R01, BR-009, T01, T02.

**Agents involved:** architect, qa-tdd, database, backend, frontend, security-reviewer

**Read first:** `AGENTS.md`, `docs/engineering-roadmap.md`, your role file in `agents/`.

## Tasks
- [ ] Architect: OpenAPI for register/login, error codes (`EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `FORBIDDEN`).
- [ ] Database: `users` (unique normalized email, role CHECK, `must_change_password`), outbox + processed_events tables if not yet present.
- [ ] Backend: `Email` and `Password` value objects, `RegisterUserUseCase`, `LoginUseCase`, argon2 hashing, JWT issue/verify (about 30 min), auth and role middleware, `server/scripts/create-admin.js` using `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- [ ] Frontend: register/login pages, in-memory auth context, protected routes, role-aware navigation, 401 handling.
- [ ] Security reviewer: review checklist.

## Tests to write first (RED)
- Register normalizes email (trim, lowercase) and rejects duplicates (T01).
- Weak/invalid input rejected with 400.
- Register never accepts a `role` field (privilege escalation test).
- Login returns a JWT; wrong password gives the same generic error as unknown email.
- Expired, tampered, wrong-algorithm and missing tokens return 401 (T02).
- Customer calling an admin route returns 403.
- Admin seed script creates or promotes an admin and sets `must_change_password`.

## Exit criteria
Users register and log in via the UI; customers cannot call admin routes; security review has no High findings.

## Codex kickoff prompt (paste into the orchestrator session)
```text
Act as the orchestrator. Execute docs/phases/PHASE-1-identity.md. Slice by use case (register, login, auth middleware, admin seed, UI). For each slice the qa-tdd agent commits failing tests first, then backend implements. Finish with the security-reviewer pass.
```
