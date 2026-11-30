# Project status

_Last updated: 2026-11-30._ Start here when picking the project up on a new machine. It records
what is done, what is open, and the decisions already made, so no chat history is needed.

## Where things stand

- `main` is pushed and matches `origin/main`. Nothing is in progress or uncommitted.
- **Frontend redesign: done.** All 4 days of [frontend-redesign-plan.md](frontend-redesign-plan.md)
  are complete and verified (design system in `packages/ui`, dashboard, candidate portal,
  marketing, accessibility and performance passes). Usage guide: [frontend.md](frontend.md).
- **Bugs: 23 fixed, 7 open (#24–#30).** Details and suggested fixes in [bug-list.md](bug-list.md).
- **Checks last run green:** backend lint 0 problems; backend unit tests 12 suites / 45 tests;
  the Postman API collection 56/56; dashboard and portal lint clean.
- **Docs written:** [api.md](api.md), [architecture.md](architecture.md), [database.md](database.md),
  [walkthrough.md](walkthrough.md), [voice-interviews-plan.md](voice-interviews-plan.md).

## Product decisions already made

| Question | Decision | Where it lives |
|---|---|---|
| Can recruiters open the application review screen? | Yes. Every role can read it (`interview:review`). Recording the first decision still needs `interview:evaluate`; replacing one needs `decision:override`. | `services/backend/src/auth/role-permission.ts`, `apps/hr-dashboard/src/lib/roles.ts` |
| Product name | Keep **Intervue AI**. | — |
| Voice interviews | Will be built. Plan written; marked "Coming soon" on pricing. | [voice-interviews-plan.md](voice-interviews-plan.md) |
| Dashboard on phones | Not a full mobile app, but every screen must fit and look good at 375–390 px. | [frontend.md](frontend.md) |

## Next work, in suggested order

1. **Bug #24 (High):** deleting a pipeline cascades into its published versions. Block or archive instead.
2. **Bug #25 (Medium):** invite, candidate and recruiter interview routes declare no permission.
3. Remaining open bugs #26–#30 ([bug-list.md](bug-list.md)).
4. **Voice interviews**, following the 4-day schedule in [voice-interviews-plan.md](voice-interviews-plan.md).
5. Gaps listed in [walkthrough.md](walkthrough.md) §7 (per-organization settings, file storage, faster image builds).

**Open question for the product owner:** should recruiters also be able to record the *first*
decision? Today only owner and admin can (`interview:evaluate`).

## Running it on a new machine

Requirements: Docker, Node 20+ with pnpm, Python 3 (for the demo seed). No LLM keys are needed;
the AI service falls back to its offline `fake` provider.

```sh
git clone https://github.com/Shinzo27/intervue-ai && cd intervue-ai
pnpm install
docker compose -f infra/compose/docker-compose.yml up -d --build   # first build takes ~10 min
python infra/postman/run_collection.py                              # seeds an org, job and candidates
```

| Service | URL |
|---|---|
| HR dashboard | http://localhost:3002 |
| Candidate portal | http://localhost:3003 |
| API + Swagger | http://localhost:3000/api · `/api/docs` |
| AI service | http://localhost:3100 |
| Marketing (not in Docker) | `pnpm --filter marketing dev` → http://localhost:3001 |

The seed script prints a dashboard login (`runner-<tag>@intervue.test` / `RunnerSecure!2026`).
Stop with `docker compose -f infra/compose/docker-compose.yml stop` (keeps data) or `down -v`
(wipes it).

Machine-specific notes from the previous PC:

- If Docker Desktop is installed alongside the engine, builds may fail on the `desktop-linux`
  context. Add `--context default` (`docker --context default compose ...`).
- Postgres shell: `docker exec -it intervue-postgres-1 psql -U intervue -d intervue_dev`.
  Table names are PascalCase and need quotes (`select * from "Application";`).

## Checks to run before committing

```sh
pnpm --filter backend lint      # generates the Prisma client first; check-only (lint:fix to fix)
pnpm --filter backend test      # unit tests
pnpm --filter hr-dashboard lint
pnpm --filter candidate-portal lint
python infra/postman/run_collection.py   # full API run against the live stack
```

Backend e2e tests (`pnpm --filter backend test:e2e`) need the database running.

## Conventions

- Commits use Conventional Commits (`feat(scope): ...`, `fix(...)`, `docs: ...`), one logical
  change per commit, authored as **Shinzo27**, with no `Co-Authored-By` trailer.
- Keep [bug-list.md](bug-list.md) current: move fixed bugs to the Fixed table with the commit hash.
- Update this file when a milestone lands or a decision is made.
