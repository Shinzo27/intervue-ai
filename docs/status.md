# Project status

_Last updated: 2026-11-30._ Start here when picking the project up on a new machine. It records
what is done, what is open, and the decisions already made, so no chat history is needed.

## Where things stand

- `main` is pushed and matches `origin/main`. Nothing is in progress or uncommitted.
- **Frontend redesign: done.** All 4 days of [frontend-redesign-plan.md](frontend-redesign-plan.md)
  are complete and verified (design system in `packages/ui`, dashboard, candidate portal,
  marketing, accessibility and performance passes). Usage guide: [frontend.md](frontend.md).
- **Bugs: 23 fixed, 7 open (#24–#30).** Details and suggested fixes in [bug-list.md](bug-list.md).
- **Checks last run green:** backend lint 0 problems; backend unit tests 13 suites / 48 tests;
  the Postman API collection 56/56; dashboard and portal lint clean.
- **Docs written:** [api.md](api.md), [architecture.md](architecture.md), [database.md](database.md),
  [walkthrough.md](walkthrough.md), [voice-interviews-plan.md](voice-interviews-plan.md).

## Re-checked on a second machine (2026-11-30, evening)

- `pnpm install --frozen-lockfile`, `pnpm --filter backend lint`, `pnpm --filter backend test`,
  `pnpm --filter hr-dashboard lint`, `pnpm --filter candidate-portal lint` — all green. Test count is now
  **13 suites / 48 tests** (it was 12/45), so anything still saying 12/45 is one commit behind.
- Built and ran the Docker stack (`postgres redis backend`) on this machine and ran
  `python3 infra/postman/run_collection.py` against it: **56/56**, including
  `Outsider override is denied (cross-org)`.
- **Bug #24 reproduces two different ways**, and a fix has to handle both:
  - pipeline with a published version and **no** interview → `DELETE /pipelines/:id` returns **200** and
    the job is left `status: PUBLISHED` with `pipelineId`, `pipelineVersionId` and `pipeline` all `null`
    — the frozen snapshot is gone and inviting a candidate to that job can no longer work.
  - the same delete once an interview exists (`InterviewStage` points at the snapshot stage) →
    **400 `Foreign key constraint failed`**. So the endpoint is a silent data loss in one state and a
    raw FK error in the other; the guard has to come before the delete, not after a failure.
- **Drift to fix:** `Conversation` declares `@@unique([interviewSessionId])` but no migration creates it.
  `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` emits
  `CREATE UNIQUE INDEX "Conversation_interviewSessionId_key" ON "Conversation"("interviewSessionId")`, so
  the next `migrate dev` will produce migration 12 for it. Either commit that migration or drop the
  declaration.
- `docs/master-note.md` §73 still lists the MCP server, Pipeline/Scoring/Action MCP, the conversational
  interviewer and AI evaluation as "remaining Sprint 5 work". They are implemented
  (`services/ai-service/src/mcp/{pipeline,scoring,action}` — 12 tools — plus `ai/interviewer` and
  `evals/`); [ai.md](ai.md) is the current description. Treat master-note §32–§73 as historical intent.
- The **AI service** was built and booted here as well, with no LLM keys set: `/health` →
  `{"ok":true,"service":"intervue-ai-mcp","transport":"http"}`, so the offline `fake` provider is the
  default path. `/mcp` answers **401** without a token and lists **12 tools** with
  `Authorization: Bearer dev-mcp-token`. It also needs `Accept: application/json, text/event-stream` —
  without that header MCP replies `-32000 Not Acceptable` even when authorized, which looks like a
  broken server. Its `/interviews/:id/*` routes answer with no credentials at all (404 for an unknown
  id, not 401): that is bug #26, confirmed here rather than only read from the source.
- The **whole compose stack** came up on this machine: `postgres`, `redis`, `backend`, `ai-service`,
  `hr-dashboard`, `candidate-portal`. Ports answer as documented — `/api/health` 200 on 3000, dashboard
  3002 (307 to `/sign-in` when signed out, as intended), candidate portal 3003 (`Your interview ·
  Intervue AI`), ai-service `/health` on 3100. Only `marketing` was left out (it runs under `pnpm dev`,
  not compose).

## Product decisions already made

| Question | Decision | Where it lives |
|---|---|---|
| Can recruiters open the application review screen? | Yes. Every role can read it (`interview:review`). Recording the first decision still needs `interview:evaluate`; replacing one needs `decision:override`. | `services/backend/src/auth/role-permission.ts`, `apps/hr-dashboard/src/lib/roles.ts` |
| Product name | Keep **Intervue AI**. | — |
| Voice interviews | Will be built. Plan written; marked "Coming soon" on pricing. | [voice-interviews-plan.md](voice-interviews-plan.md) |
| Dashboard on phones | Not a full mobile app, but every screen must fit and look good at 375–390 px. | [frontend.md](frontend.md) |

## Next work, in suggested order

1. **Bug #24 (High):** deleting a pipeline cascades into its published versions. Block or archive instead.
   Reproduced both ways — see the re-check above: 200 + a published job with a null snapshot when nothing
   references the version, `400 Foreign key constraint failed` once an interview does.
2. **Bug #25 (Medium):** invite, candidate and recruiter interview routes declare no permission.
3. Remaining open bugs #26–#30 ([bug-list.md](bug-list.md)).
4. **Voice interviews**, following the 4-day schedule in [voice-interviews-plan.md](voice-interviews-plan.md).
5. Gaps listed in [walkthrough.md](walkthrough.md) §7 (per-organization settings, file storage, faster image builds).
6. **Bug #31 (Medium):** the backend e2e suite cannot pass — its seeding call is session-guarded. Worth
   fixing before touching the internal capability routes, since it is the only e2e coverage they have.

**Open question for the product owner:** should recruiters also be able to record the *first*
decision? Today only owner and admin can (`interview:evaluate`).

## Running it on a new machine

Requirements: Docker, Node 20+ with pnpm, Python 3 (for the demo seed). No LLM keys are needed;
the AI service falls back to its offline `fake` provider.

```sh
git clone https://github.com/Shinzo27/intervue-ai && cd intervue-ai
pnpm install
docker compose -f infra/compose/docker-compose.yml up -d --build   # cold build ~7-10 min
python3 infra/postman/run_collection.py                             # seeds an org, job and candidates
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

Machine-specific notes:

- If Docker Desktop is installed alongside the engine, builds may fail on the `desktop-linux`
  context. Add `--context default` (`docker --context default compose ...`).
- Postgres shell: `docker exec -it intervue-postgres-1 psql -U intervue -d intervue_dev`.
  Table names are PascalCase and need quotes (`select * from "Application";`).
- Stop anything already listening on **:3000** before `compose up`. If a locally-run API (or any other
  process) holds the port, the build and the Postgres/Redis containers all come up fine and then the
  backend container fails at the last step with `ports are not available: exposing port TCP
  0.0.0.0:3000 ... address already in use`. The fix is `lsof -nP -iTCP:3000 -sTCP:LISTEN` to find it,
  kill it, then `docker start intervue-backend-1` — no rebuild needed.
- On macOS only `python3` exists (there is no `python` on a clean PATH), which is what the run recipes
  above use.

## Checks to run before committing

```sh
pnpm --filter backend lint      # generates the Prisma client first; check-only (lint:fix to fix)
pnpm --filter backend test      # unit tests
pnpm --filter hr-dashboard lint
pnpm --filter candidate-portal lint
python3 infra/postman/run_collection.py   # full API run against the live stack
```

Backend e2e tests (`pnpm --filter backend test:e2e`) need the database running, and currently fail 6/6
before any assertion: the spec seeds through `POST /interviews`, which is session-guarded now and answers
403 to the test app. That is bug #31, not a setup problem on your machine.

## Conventions

- Commits use Conventional Commits (`feat(scope): ...`, `fix(...)`, `docs: ...`), one logical
  change per commit, authored as **Shinzo27**, with no `Co-Authored-By` trailer.
- Keep [bug-list.md](bug-list.md) current: move fixed bugs to the Fixed table with the commit hash.
- Update this file when a milestone lands or a decision is made.
