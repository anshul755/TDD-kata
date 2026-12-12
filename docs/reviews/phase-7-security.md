# Phase 7 security verification

Date: 2026-12-13
Scope: API Gateway plus the Identity, Event Catalog, Inventory, and Booking service source and tests. The repository follows the authoritative microservice layout; `server/` is the Gateway and has no business database.

## Findings and fixes

| Severity | Finding | Resolution |
| --- | --- | --- |
| Medium | Gateway parsed JSON before assigning a request ID. Oversized bodies returned 500, and malformed JSON returned 500 without a request ID. | Moved request ID middleware before JSON parsing; body parser size errors now return 413 `PAYLOAD_TOO_LARGE`, malformed JSON returns 400 `VALIDATION_ERROR`, both with request IDs. |
| High | Gateway and service error handlers could return the message from an `AppError` with a 5xx status. A message containing SQL or internal details was exposed. | All Gateway and service 5xx `AppError` responses now use a generic message. Error codes and request IDs remain present. |
| Medium | Password hashes and camelCase password hash fields were not consistently redacted by the Gateway, Identity, Event Catalog, and Booking Pino loggers. Event Catalog lacked password redaction. | Added redaction for password/passwordHash/password_hash fields in body, request body, and direct structured log fields. Logger factories accept a destination so output redaction is testable. |
| Informational | No repository secret scan command existed. | Added `npm run scan:secrets`; `.env` is ignored by `.gitignore`. |

## Test-first evidence

The initial `security.api.test.js` run failed 3 of 5 tests:

- Oversized JSON returned 500 instead of 400/413 and did not include the supplied request ID.
- Malformed JSON returned 500 instead of 400.
- `password_hash` appeared unredacted in captured Gateway Pino output.

A follow-up test reproduced an additional issue: an `AppError` carrying SQL text in its message returned that text in the 500 body. Another follow-up test found service logger factories could not be captured in tests and did not consistently redact `passwordHash`.

The fixes followed the failing-test commits. The final focused Gateway security suite passed 6 tests. Existing tests provide additional checks for:

- JWT HS256 pinning, expiry, tampering, issuer/audience and `alg: none`: `services/identity/src/modules/auth/__tests__/jwt-token.service.test.js`.
- Registration role rejection and password hash omission: `services/identity/test/auth-registration.integration.test.js`.
- Admin/customer event and inventory authorization: `services/event-catalog/test/create-event.api.integration.test.js`, `services/inventory/test/add-seats.api.integration.test.js`.
- Non-owner cancellation, including admin callers: `services/booking/test/cancellation.integration.test.js`.
- Search query validation, pagination and LIKE wildcard escaping: `services/event-catalog/src/modules/events/__tests__/search-events.filters.test.js` and `services/event-catalog/test/search-events.api.integration.test.js`.
- Login rate limiting: `server/test/rate-limit.test.js`.
- Allowed CORS origin and security response headers: `server/test/app.test.js` and `server/src/security/__tests__/security.api.test.js`.

## Commands and results

- `npm test --prefix server` — passed, 11 suites / 54 tests.
- `npm run test:unit --prefix services/identity` — passed, 8 suites / 54 tests.
- `npm run test:unit --prefix services/event-catalog` — passed, 8 suites / 37 tests.
- `npm run test:unit --prefix services/inventory` — passed, 1 suite / 3 tests.
- `npm test --prefix services/booking -- --globalSetup ./test/noop-global-setup.js --runTestsByPath test/domain.test.js test/rate-limit.unit.test.js` — passed, 2 suites / 28 tests.
- `npm run lint` — passed.
- `npm run scan:secrets` — passed: `Secret scan passed (high-confidence token patterns).`
- `git check-ignore .env` — passed; output `.env`.
- `docker compose ps postgres-test redis kafka` — unavailable: Docker Engine pipe `dockerDesktopLinuxEngine` was not present. Service test ports were not available, so real DB/Kafka/Redis-backed integration checks were not run in this pass.

The secret scan checks high-confidence token formats (private key headers, AWS access key IDs, GitHub tokens, Slack tokens, and Google API keys). It is a lightweight check, not a replacement for a full secret-history scanner such as Gitleaks.

## Remaining risks and limits

- The requested full negative matrix against real service apps and their test databases was not executable because Compose services were unavailable. Existing integration tests cover many listed cases, but this pass did not rerun the database-backed suites.
- JWTs are stateless across service boundaries. Identity checks a user against its own database during Identity operations, but Event Catalog, Inventory, and Booking do not synchronously consult Identity or maintain a revocation projection. If a user is deleted after token issuance, those services can accept the still-valid token until expiry. There is no user deletion endpoint or revocation contract yet. Add a versioned Identity introspection/revocation contract before introducing account deletion if immediate revocation is required.
- `scan:secrets` is intentionally a small high-confidence pattern scan and does not detect every arbitrary secret or scan ignored `.env` files. Keep `.env` out of version control and use a full history scanner in CI.
- The Gateway security suite uses the real Gateway app with test routes; service-level authorization evidence remains in each owning service's tests. No cross-service database access was added.
