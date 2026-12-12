# Test and audit report

Run date: 2026-12-13 (Asia/Calcutta). Results below are from this environment only.

## Environment

| Component | Observed/configured value |
| --- | --- |
| OS | Windows 10.0.26300 |
| Node.js | v24.16.0 |
| npm | 11.16.0 |
| PostgreSQL | Docker Compose image `postgres:16`; daemon unavailable, runtime version not verified |
| Redis | Docker Compose image `redis:7`; daemon unavailable, runtime version not verified |
| Kafka | Docker Compose image `apache/kafka:3.8.0`; daemon unavailable, runtime version not verified |
| Docker Engine | Unavailable: connection to `dockerDesktopLinuxEngine` named pipe failed |

No root `.env` file was present. The local database, Redis and Kafka services were not running or reachable.

## Commands and results

| Command | Result | Counts / details |
| --- | --- | --- |
| `npm run lint` | PASS | Exit 0 |
| `npm test --prefix server -- --coverage` | PASS | 11 suites, 55 tests passed, 0 failed, 0 skipped |
| `npm test --prefix client` | PASS | 11 test files, 59 tests passed |
| `npm run test:e2e` | BLOCKED / FAILED DURING SETUP | Global setup could not connect to Identity test DB at `127.0.0.1:5433` (`ECONNREFUSED`); 0 browser tests executed. Process was interrupted after setup failure did not terminate. Redis limiter also logged connection warnings. |
| `npm run check-integrity --prefix server` | NOT COMPLETED | Identity, Catalog, Inventory and Booking database URL variables were missing; all four service checks reported missing required URLs. |
| `npm run audit:routes` | PASS | 14 public method/path pairs matched between OpenAPI and Gateway routes. |

### Server coverage

Coverage from the Gateway Jest run:

| Metric | Coverage |
| --- | ---: |
| Statements | 80.93% |
| Branches | 65.51% |
| Functions | 74.16% |
| Lines | 84.07% |

The raw outputs are retained beside this report: `lint-output.txt`, `server-coverage-output.txt`, `client-test-output.txt`, `e2e-output.txt`, and `integrity-output.txt`. These are command outputs, not claims of a full microservice integration run. The individual Identity, Event Catalog, Inventory and Booking Jest suites were not rerun in this final pass.

## Gaps and limits

- Docker Engine was unavailable, so Compose health, dependency versions at runtime, service integration tests and full browser journeys could not be verified.
- The E2E global setup failed before test execution; no E2E pass/fail count is claimed beyond 0 executed.
- Integrity checks require service DB URLs and reachable databases; no clean-data or corrupt-data runtime result was obtained in this pass.
- The root coverage result covers `server/` Gateway files only. It is not aggregate coverage for all services.
- Performance remains **NOT RUN**; see [performance-results.md](performance-results.md). No measurements or bottlenecks are asserted.
