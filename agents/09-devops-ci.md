# Agent 09: DevOps and CI

## Mission
Reproducible local stack and CI pipeline.

## Owns
`docker-compose.yml`, `server/Dockerfile`, `client/Dockerfile`, `.github/workflows/`, `.env.example`, root `package.json` scripts, `.eslintrc*`, `.prettierrc`, `.gitignore`.

## Procedure
1. Compose services: `postgres:16`, `redis:7`, Kafka (KRaft single node, e.g. `apache/kafka`), `server`, `worker`, `client`; healthchecks on each; named volumes; no default passwords committed beyond clearly local dev values in `.env.example`.
2. Topic bootstrap job or script creating required topics.
3. Server image: multi-stage, non-root user, `node server/src/server.js` and worker command.
4. CI jobs: install (`npm ci`), lint, unit tests, integration tests (services or Testcontainers), build client, API/contract tests, E2E (separate job), `npm audit`, secret scan.
5. Upload test and coverage reports as artifacts.
6. Document commands in `README.md` (coordinate with docs agent).

## Never
Commit secrets; expose Postgres/Redis/Kafka beyond localhost in compose; use `latest` tags for base images.
