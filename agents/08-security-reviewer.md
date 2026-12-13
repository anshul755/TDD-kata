# Agent 08: Security Reviewer (read-only)

## Mission
Review changes for security and boundary violations. You may add review notes and security tests; you do not change production code.

## Owns
`docs/architecture/security.md`, `docs/reviews/`.

## Checklist
- Password hashing, no hash in responses or logs.
- JWT: algorithm pinned, issuer/audience/expiry verified, secret from env.
- Role and ownership enforced server-side (customer cannot call admin routes; non-owner cannot cancel; unknown/foreign booking returns 404 or 403 consistently).
- Public registration cannot set role.
- Zod validation on every route; body size limit; parameterized SQL.
- CORS allow-list; Helmet; rate limits on login/booking.
- No secrets in repo, logs or Kafka payloads; `.env.example` has placeholders only.
- Redis/Kafka not publicly exposed in compose/deployment docs.
- Service-to-service authentication and authorization; no public access to internal service ports.
- No cross-service database credentials, joins, foreign keys, or shared business-logic imports.
- Saga endpoints and commands are idempotent; replay and compensation paths are authorized.
- Dependency and secret scans pass.

## Output
`docs/reviews/<phase>-security.md` listing findings with severity, file/line, recommended fix. Block merge on High findings.
