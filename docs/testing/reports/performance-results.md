# Performance results

**Status: NOT RUN.** No latency, throughput, or error-rate measurements are available from this
environment. No performance numbers are claimed.

## Environment check

- Docker Compose services: **NOT RUN**. `docker compose ps postgres redis kafka` could not connect
  to the Docker Engine named pipe (`dockerDesktopLinuxEngine` was unavailable). The API services
  and worker therefore could not be started against the dedicated load databases.
- k6: **NOT RUN**. The `k6` executable is not installed or available on `PATH`.
- Dataset setup and workloads: **NOT RUN** because Docker services and the app stack were not
  available.
- Integrity check after race: **NOT RUN** because no race workload ran.

## Results

| Workload                  | Requests / outcomes | p95     | Error rate | Target                                                    | Result  |
| ------------------------- | ------------------- | ------- | ---------- | --------------------------------------------------------- | ------- |
| Events list/search        | NOT RUN             | NOT RUN | NOT RUN    | p95 < 300 ms; errors < 0.5%                               | NOT RUN |
| 100-customer booking race | NOT RUN             | NOT RUN | NOT RUN    | 10 bookings; 90 insufficient-seat conflicts; 0 seats left | NOT RUN |
| Mixed list/book/cancel    | NOT RUN             | NOT RUN | NOT RUN    | booking p95 < 500 ms                                      | NOT RUN |

## Bottleneck and limitations

Observed bottleneck: **NOT RUN**; there is no measurement or `EXPLAIN ANALYZE` output to identify
one. The current limitation is the unavailable Docker Engine and missing k6 binary. No speculative
cache or index changes were made. Host details and the full run procedure are in
[`performance-plan.md`](../performance-plan.md).
