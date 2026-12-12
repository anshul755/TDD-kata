# Multi-Agent Workflow with Codex

How to run several Codex agents on this repo without conflicts. The human stays in charge: you review, run, and understand every change (the interview will ask).

## 1. Setup (once)

```bash
mkdir event-ticket-booking && cd event-ticket-booking
git init
# copy AGENTS.md, agents/, docs/ from this bundle, then:
git add . && git commit -m "docs: add engineering roadmap and agent instructions"
mkdir -p prompts docs/handoffs
```

`AGENTS.md` at the repo root is read automatically by Codex. Role files are loaded by naming them in the prompt.

## 2. Session pattern

| Session | Role | Prompt starts with |
| --- | --- | --- |
| A (always open) | Orchestrator | "Act as the orchestrator (agents/00-orchestrator.md). Execute docs/phases/PHASE-N-*.md." |
| B, C, D... | Specialists | "Act as the <role> agent (agents/NN-<role>.md). Ticket <ID> from docs/backlog.md. Write failing tests first. Write a handoff note when done." |

Run at most 2 to 3 specialist sessions in parallel, and only on tickets with disjoint file ownership.

## 3. Isolated workspaces (git worktrees)

```bash
git worktree add ../etb-backend  -b feature/booking-usecase
git worktree add ../etb-frontend -b feature/booking-ui
git worktree add ../etb-qa       -b test/booking-concurrency
```

Open one Codex session per worktree. Merge into `main` in this order: contracts and migrations, tests, backend, frontend. Rebase before merge. Remove with `git worktree remove ../etb-backend`.

## 4. Ownership matrix

| Path | Owner |
| --- | --- |
| `docs/api`, `docs/adr`, `docs/architecture`, `docs/requirements` | architect |
| `server/migrations`, repository SQL, `platform/db.js` | database |
| `server/src/modules/{auth,events,inventory,bookings}`, `middleware`, `app.js` | backend |
| `server/src/modules/messaging`, `workers`, `platform/kafka.js` | messaging |
| `platform/redis.js`, rate-limit middleware, catalog cache | redis-cache |
| `client/**` | frontend |
| `**/__tests__`, `tests/**`, `docs/testing` | qa-tdd |
| compose, Dockerfiles, CI, lint config | devops-ci |
| `README.md`, runbook, deployment, reports | docs-release |
| `docs/reviews`, `docs/architecture/security.md` | security-reviewer |

A change outside your ownership goes through a handoff note to the orchestrator.

## 5. Per-ticket loop

1. Orchestrator writes the ticket (acceptance criteria, files, tests, branch).
2. Architect updates contracts if needed -> merge.
3. QA agent writes failing tests -> run -> **commit `test(...)`**.
4. Implementing agent makes them pass -> **commit `feat(...)`** -> refactor -> **commit `refactor(...)`**.
5. Frontend agent integrates against the merged contract.
6. Security reviewer runs the checklist for phases that touch auth, booking, cancellation, messaging.
7. Orchestrator verifies: red commit before green commit, real test output, boundaries, no `.ts`, contract updated.
8. Merge, update `docs/backlog.md`, export the Codex session to `prompts/`.

## 6. Reusable prompt for specialists

```text
Act as the <ROLE> agent. Read AGENTS.md, docs/engineering-roadmap.md, agents/<FILE>.md and docs/phases/<PHASE>.md.
Ticket: <ID>. Allowed paths: <PATHS>.
JavaScript only. Follow strict TDD: write the failing test, run it, show the failure, commit it as test(...), then implement.
Do not touch files outside your ownership. Never fabricate test output.
When finished, create docs/handoffs/<phase>-<role>-<name>.md from agents/_handoff-template.md.
```

## 7. Review gates before merge

- [ ] `git log --oneline` shows test commit before implementation commit.
- [ ] `npm run lint`, server tests, client tests pass (real output).
- [ ] No `.ts`/`.tsx`/`tsconfig.json` in the diff.
- [ ] No Redis/Kafka call inside inventory decisions; outbox used for events.
- [ ] OpenAPI and event schemas match the code.

## 8. Saving sessions for submission

Export every Codex session (original format) into `prompts/` as you go, naming them `YYYY-MM-DD-phase-N-<role>.<ext>`. Redact only credentials, personal info and local paths.
