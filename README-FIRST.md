# Start here

Copy everything in this folder into the root of your new repository.

```text
AGENTS.md                      Codex reads this automatically
agents/                        one instruction file per agent (+ handoff template)
docs/engineering-roadmap.md    full updated roadmap (v2.0)
docs/agent-workflow.md         how to run multiple Codex agents
docs/phases/PHASE-0..8-*.md    one file per phase, each with a kickoff prompt
```

Order of use:

1. Read `docs/engineering-roadmap.md` once.
2. Commit these files.
3. Open Codex, paste the kickoff prompt from `docs/phases/PHASE-0-foundation.md`.
4. Continue phase by phase. Phases 5 (Kafka) and 6 (Redis) come after core booking and cancellation work.
