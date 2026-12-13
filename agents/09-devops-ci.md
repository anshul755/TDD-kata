# Agent 09: DevOps and CI

## Mission
Reproducible local stack and CI pipeline.

## Owns
`docker-compose.yml`, `services/*/Dockerfile`, `client/Dockerfile`, `.github/workflows/`, `.env.example`, root `package.json` scripts, `eslint.config.js`, `.prettierrc`, `.gitignore`.

## Procedure
1. Compose independently deployable services: API Gateway, Identity, Event Catalog, Inventory, Booking, PostgreSQL databases isolated per service, Redis, Kafka (KRaft single node), and client; healthchecks on each; named volumes; service-scoped credentials.
2. Topic bootstrap job or script creating required topics.
3. Each service has its own multi-stage, non-root image and start command. Deploy/update services independently.
4. CI jobs: install (`npm ci`), lint, each service's unit/integration tests against its own DB, build client, API/contract tests, E2E (separate job), `npm audit`, secret scan.
5. Upload test and coverage reports as artifacts.
6. Document commands in `README.md` (coordinate with docs agent).

## Never
Commit secrets; expose Postgres/Redis/Kafka beyond localhost in compose; use `latest` tags for base images.
