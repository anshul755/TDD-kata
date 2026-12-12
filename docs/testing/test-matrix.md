# Critical test matrix

This table maps roadmap scenarios to the checked-in tests. “Passing” indicates the relevant test file exists and its owning suite has a passing recorded run where noted; it does not imply all service-level integration suites were run in the final verification pass. E2E and unavailable-dependency scenarios remain explicitly uncovered in this run.

| ID | Scenario | Test file(s) | Status |
| --- | --- | --- | --- |
| T01 | Duplicate email registration | `services/identity/test/auth-registration.integration.test.js` | Not covered in final run (DB unavailable) |
| T02 | Invalid/expired JWT; customer on admin route | `services/identity/src/modules/auth/__tests__/auth-middleware.test.js`; `server/src/security/__tests__/security.api.test.js` | Passing unit coverage; API integration not rerun |
| T03 | Duplicate event code create/update | `services/event-catalog/test/create-event.api.integration.test.js`; `services/event-catalog/test/events.integration.test.js` | Not covered in final run (DB unavailable) |
| T04 | Search filters and range boundaries | `services/event-catalog/src/modules/events/__tests__/search-events.filters.test.js`; `services/event-catalog/test/search-events.api.integration.test.js` | Filter unit tests present; DB API suite not rerun |
| T05 | Invalid ticket quantities | `services/booking/test/domain.test.js`; `services/booking/test/create-booking.integration.test.js` | Domain test present; DB suite not rerun |
| T06 | Booking more than available | `services/booking/test/create-booking.integration.test.js`; `services/booking/test/booking-concurrency.integration.test.js` | Not covered in final run (DB unavailable) |
| T07 | Booking at or after event start | `services/booking/test/domain.test.js`; `services/booking/test/create-booking.integration.test.js` | Domain test present; DB suite not rerun |
| T08 | Valid booking persistence and seat decrement | `services/booking/test/create-booking.integration.test.js` | Not covered in final run (DB unavailable) |
| T09 | Competing for last seat | `services/booking/test/booking-concurrency.integration.test.js` | Not covered in final run (DB unavailable) |
| T10 | Reservation/confirmation failure and compensation | `services/booking/test/messaging/failure-mode.integration.test.js` | Not covered in final run (DB/Kafka unavailable) |
| T11 | Idempotent retry after lost response | `services/booking/test/create-booking.integration.test.js`; `services/booking/test/idempotency-storage.integration.test.js` | Not covered in final run (DB unavailable) |
| T12 | Idempotency key reused with changed payload | `services/booking/test/create-booking.integration.test.js` | Not covered in final run (DB unavailable) |
| T13 | Price snapshot after later price update | `services/booking/test/create-booking.integration.test.js` | Not covered in final run (DB unavailable) |
| T14 | Non-owner cancellation | `services/booking/test/cancellation.integration.test.js` | Not covered in final run (DB unavailable) |
| T15 | Cancellation before start restores seats | `services/booking/test/cancellation.integration.test.js` | Not covered in final run (DB unavailable) |
| T16 | Cancellation after start or repeated cancel | `services/booking/test/cancellation.integration.test.js` | Not covered in final run (DB unavailable) |
| T17 | Concurrent cancellation | `services/booking/test/cancellation.integration.test.js` | Not covered in final run (DB unavailable) |
| T18 | Add seats validation/authorization | `services/inventory/test/add-seats.api.integration.test.js`; `services/inventory/src/modules/inventory/__tests__/add-seats.use-case.test.js` | Not covered in final run (DB unavailable) |
| T19 | Event update constraints | `services/event-catalog/test/events.integration.test.js` | Not covered in final run (DB unavailable) |
| T20 | Price/time update races booking | `services/booking/test/booking-concurrency.integration.test.js`; `services/event-catalog/test/events.integration.test.js` | Not covered in final run (DB unavailable) |
| T21 | Postgres unavailable behavior | `services/identity/test/readiness.integration.test.js`; `server/src/security/__tests__/security.api.test.js` | Not covered in final run (service DB unavailable) |
| T22 | Sold-out/started and cancellation UI | `client/src/features/events/__tests__/events-page.test.jsx`; `client/src/features/bookings/__tests__/booking-ux.test.jsx` | Passing suite (client: 59 tests) |
| T23 | Full desktop/mobile journey | `tests/e2e/customer.desktop.spec.js`; `tests/e2e/customer.mobile.spec.js`; `tests/e2e/admin.desktop.spec.js` | Not covered (E2E setup failed before execution) |
| T24 | Outbox row follows local state commit/rollback | `services/booking/test/create-booking.integration.test.js`; `services/event-catalog/test/events.integration.test.js`; `services/identity/test/auth-registration.integration.test.js` | Not covered in final run (DB unavailable) |
| T25 | Relay crash after publish, dedupe on consume | `services/booking/test/messaging/failure-mode.integration.test.js` | Not covered in final run (Kafka/DB unavailable) |
| T26 | Kafka outage and eventual relay recovery | `services/booking/test/messaging/failure-mode.integration.test.js` | Not covered in final run (Kafka/DB unavailable) |
| T27 | Poison message retry and DLQ | `services/booking/test/messaging/consumer-runner.kafka.integration.test.js`; `services/booking/test/messaging/consumer-runner.unit.test.js` | Unit coverage exists; Kafka integration not run |
| T28 | Redis unavailable, correct fallback | `services/event-catalog/src/modules/events/__tests__/search-events.cache.test.js`; `services/booking/test/rate-limit.unit.test.js` | Unit coverage exists; runtime Redis unavailable |
| T29 | Event update invalidates catalog cache | `services/event-catalog/src/modules/events/__tests__/cache-invalidation.api.test.js`; `services/event-catalog/src/modules/messaging/__tests__/cache-invalidation.consumer.test.js` | Tests exist; integration suite not rerun |
| T30 | Rate limits on login/booking | `services/booking/test/rate-limit.unit.test.js`; `services/booking/test/rate-limit-config.unit.test.js` | Unit tests exist; service suite not rerun |

For exact final-run counts and blocked commands, see [test-report.md](reports/test-report.md).
