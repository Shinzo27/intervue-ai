# Project status

_Last updated: 2026-12-04._ Start here when picking the project up on a new machine. It records
what is done, what is open, and the decisions already made, so no chat history is needed.

## Where things stand

- `main` has all work committed. Check `git status -sb` for whether it is pushed.
- **Frontend redesign: done.** All 4 days of [frontend-redesign-plan.md](frontend-redesign-plan.md)
  are complete and verified (design system in `packages/ui`, dashboard, candidate portal,
  marketing, accessibility and performance passes). Usage guide: [frontend.md](frontend.md).
- **Bugs: 33 fixed, none open.** Details and fixing commits in [bug-list.md](bug-list.md).
- **Checks last run green (2026-12-04):** backend lint 0 problems; backend unit tests 18 suites /
  110 tests; backend e2e 6/6; ai-service tests 119; API runner 61/61 (includes the voice routes);
  dashboard, portal, marketing and `@repo/ui` lint clean.
- **Voice interviews: done** (all 4 days, 2026-12-04). Candidates can answer by voice: the question is
  read aloud, the answer is recorded, transcribed, checked by the candidate and stored as a `TRANSCRIPT`
  with provider and duration; recruiters see "Spoken" in review. Per-interview rate limits, a 3-minute
  cap, spend logged as `speech.usage` audit events, 0 axe violations on every voice state, and typing
  always works (verified with the mic denied). Verified with a real microphone on Chrome; **Firefox and
  Safari are untested and Lighthouse wasn't run** (see [Checks still to run](#checks-still-to-run)). Details in [voice-interviews-plan.md](voice-interviews-plan.md).
- **Docs written:** [api.md](api.md), [architecture.md](architecture.md), [database.md](database.md),
  [walkthrough.md](walkthrough.md), [voice-interviews-plan.md](voice-interviews-plan.md).
  [master-note.md](master-note.md) is historical design intent; §73's "remaining work" is built.

## What changed on 2026-12-02

All eight open bugs (#24–#31) were fixed, each in its own commit, and checked on the live Docker stack:

- **Pipelines:** a pipeline with a published version or an attached job can't be deleted (409).
- **Permissions:** every candidate, application and interview route declares a capability. New
  `candidate:invite` and `interview:manage` (owner, admin, recruiter). Interviewers get 403 on invite
  and answer submission. Unused `organization:manage` / `members:manage` removed; Better Auth enforces
  those.
- **Recruiters record the first decision** (they hold `interview:evaluate` now). See decisions below.
- **AI service:** the interviewer routes need the candidate's invite token in `X-Interview-Token`
  (401 without or unknown, 403 for another interview's token). The portal sends and forwards it.
- **Jobs:** published jobs can be closed (`POST /job-postings/:id/close`, "Close job" on the job page).
- **Database:** two migrations: the missing unique index on `Conversation.interviewSessionId`, and
  dropping the unused `ConversationSession` table. The schema and database have no drift.
- **Cleanup:** dead legacy candidate/interview routes and the duplicate candidate token guard removed;
  MCQ answers stored as `OPTION`; the mock evaluator answers 409 instead of clashing with real scores.
- **Tests:** the backend e2e suite passes again; the scripts take `INTERVUE_API_URL` when port 3000 is busy.

## Product decisions already made

| Question | Decision | Where it lives |
|---|---|---|
| Can recruiters open the application review screen? | Yes. Every role can read it (`interview:review`). | `services/backend/src/config/role-permission.ts`, `apps/hr-dashboard/src/lib/roles.ts` |
| Can recruiters record the first decision? | Yes (decided 2026-12-02). Every role holds `interview:evaluate`; replacing a decision needs `decision:override` (owner, admin, recruiter). | same files |
| Product name | Keep **Intervue AI**. | — |
| Voice interviews | Built (turn-based, transcripts only, typing always available); on the pricing page without "Coming soon". | [voice-interviews-plan.md](voice-interviews-plan.md) |
| Dashboard on phones | Not a full mobile app, but every screen must fit and look good at 375–390 px. | [frontend.md](frontend.md) |

## Next work, in suggested order

1. **Finish the two voice checks that couldn't run on the first PC.** Steps in
   [Checks still to run](#checks-still-to-run) below.
2. Gaps listed in [walkthrough.md](walkthrough.md) §7 (per-organization settings, file storage, faster image builds).
3. Optional: give the three reserved statuses behaviour (`ARCHIVED` for superseded pipeline versions,
   `ABANDONED` for timed-out interviews, `SKIPPED` for skipped stages), or drop them with a migration.

No product questions are open.

## Checks still to run

Two checks from voice Day 4 could not run on the first PC (2026-12-04). Run them on the other PC and
record the result here and in [voice-interviews-plan.md](voice-interviews-plan.md).

### 1. Voice on Firefox and Safari (not yet tested)

Only Chrome with a real microphone has been tested. Safari records `audio/mp4` instead of
`audio/webm`; the transcribe route accepts it, but no real Safari recording has gone through.
Firefox is untested too.

For each of Firefox desktop, Safari on macOS and Safari on iPhone, start a fresh candidate invite and:

- [ ] The voice consent checkbox and "Start interview" work.
- [ ] "Listen" reads the question aloud.
- [ ] Recording asks for the mic, the timer runs, and stopping puts the transcript in the answer box.
- [ ] Sending stores the answer as spoken: "Spoken" shows in the dashboard review, and the API
      returns `type: TRANSCRIPT` with `metadata.durationMs` and `metadata.provider`.
- [ ] The warning shows at 2:30 and recording stops by itself at 3:00.
- [ ] With the mic blocked in the browser's site settings, the blocked message shows and the interview
      can be finished by typing.

Safari needs HTTPS or `localhost` for the microphone. To test from an iPhone, open the portal through
an HTTPS tunnel, or use the Safari simulator on a Mac.

### 2. Lighthouse accessibility audit (not yet run)

On the first PC, Lighthouse could not be downloaded, and the browser tool's Chrome was held by another
session. axe-core 4.13 (the engine Lighthouse's accessibility score uses) was run instead: **0 violations**
on all five voice states (consent, question, recording, transcript ready, mic blocked) at 1280 px
and 390 px. Lighthouse itself should still be run once.

- [ ] In Chrome DevTools > Lighthouse, run Accessibility (and Best practices) on the candidate
      interview page in the question state and the transcript-ready state, desktop and mobile.
- [ ] Target: Accessibility 100. Fix anything below that and note the scores here.

Or from the command line, with the portal running:
`npx lighthouse http://localhost:3003/interview/<token> --only-categories=accessibility,best-practices --view`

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
- **Port 3000 in use.** If another process holds :3000, the backend container fails at the last step
  with `address already in use`. Either stop that process (`lsof -nP -iTCP:3000 -sTCP:LISTEN`) and
  `docker start intervue-backend-1`, or publish the backend elsewhere with an override file kept
  outside the repo:

  ```yaml
  # port-override.yml
  services:
    backend:
      ports: !override
        - "3010:3000"
  ```

  `docker compose -f infra/compose/docker-compose.yml -f port-override.yml up -d`, then run the scripts
  with `INTERVUE_API_URL=http://localhost:3010`. The dashboard in the browser still calls :3000, so
  this is for API testing only.
- On macOS only `python3` exists (there is no `python` on a clean PATH), which is what the run recipes
  above use.
- **Backend e2e needs Redis on `localhost:6379`**, and the compose stack deliberately doesn't publish it:
  with no host Redis the interview-completion queue hangs and the happy-path test dies at its 120 s
  timeout with BullMQ `ECONNREFUSED` noise. Start any Redis on 6379 (`docker run -d -p 6379:6379
  redis:7-alpine`) or `pnpm dev:infra`, and check `nc -z localhost 6379` before blaming the suite.
- The Docker containers can lag the working tree: they run the image built at the last `--build`, so a
  green `pnpm --filter backend test` and a stale container can disagree. `docker compose -f
  infra/compose/docker-compose.yml up -d --build backend ai-service` before testing the API by hand.

## Migrations

`prisma migrate dev` refuses to run in a non-interactive shell. To add a migration there: make the
schema change, then from `services/backend` run
`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` against the
dev database, save the output as `prisma/migrations/<timestamp>_<name>/migration.sql`, and apply it with
`prisma migrate deploy`. Running the same diff again should print an empty migration. The compose
Postgres doesn't publish 5432; use `pnpm dev:infra` (it does) or the container's IP.

## Checks to run before committing

```sh
pnpm --filter backend lint      # generates the Prisma client first; check-only (lint:fix to fix)
pnpm --filter backend test      # unit tests
pnpm --filter ai-service test
pnpm --filter hr-dashboard lint
pnpm --filter candidate-portal lint
python3 infra/postman/run_collection.py              # full API run against the live stack
python3 services/ai-service/scripts/test_interviewer.py   # interviewer + token checks, live stack
```

Backend e2e tests (`pnpm --filter backend test:e2e`) need Postgres and Redis reachable
(`DATABASE_URL`, `REDIS_HOST`, `INTERNAL_SERVICE_SECRET`). `pnpm dev:infra` publishes both ports.

## Conventions

- Commits use Conventional Commits (`feat(scope): ...`, `fix(...)`, `docs: ...`), one logical
  change per commit, authored as **Shinzo27**, with no `Co-Authored-By` trailer.
- Keep [bug-list.md](bug-list.md) current: move fixed bugs to the Fixed table with the commit hash.
- Update this file when a milestone lands or a decision is made.
