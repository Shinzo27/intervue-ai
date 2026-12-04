# Bug list

_As of 2026-12-04._ Bugs found while bringing the stack up, during the 4-day frontend redesign, while
writing the API, architecture and database docs, on the second-machine re-check, and while testing voice
with a real microphone. **None are open** and **33 are fixed**. Each fixed entry names the commit that
fixed it.

Severity: **High** blocks running, building or using a core flow, or breaks a stated guarantee · **Medium** wrong behaviour with a workaround · **Low** cosmetic, tooling or docs.

## Open

None. Two things are deliberately left as they are:

- `PipelineVersionStatus.ARCHIVED`, `InterviewSessionStatus.ABANDONED` and `InterviewStageStatus.SKIPPED`
  are still never set. Each names a planned state (superseded version, timed-out interview, skipped
  stage); removing them would mean recreating the Postgres enum types, so they stay as reserved values.
- `pnpm install` warns about an unmet peer dependency (`@better-auth/drizzle-adapter` wants
  `drizzle-orm@^0.45.2`; `0.41.0` is installed). It has no visible effect today.

## Fixed

| # | Severity | Area | Bug | Fix | Commit |
|---|---|---|---|---|---|
| 1 | High | Backend / Docker | Backend container crash-looped: `Cannot find module dist/main`. `prisma.config.ts` widens the TypeScript root, so the build emits to `dist/src/main`. | Docker `CMD` and `start:prod` point to `dist/src/main`. | `51cf1d9` |
| 2 | High | AI service | Service refused to start without OpenAI/Groq keys, contradicting the docs. Compose passes unset keys as empty strings, which failed validation. | Blank `OPENAI_API_KEY` / `GROQ_API_KEY` / `MCP_HTTP_TOKEN` are treated as unset, so the offline `fake` provider boots. | `51cf1d9` |
| 3 | Medium | Tooling | `pnpm demo:seed` (`run_collection.py`) read the backend `.env` from a hard-coded `E:/Projects/…` path and crashed on Linux. | Secret resolved from the env var, then the repo-relative `.env`, then the compose default. | `51cf1d9` |
| 4 | High | Dashboard | No sign-up or create-organization screen, though the README demo starts with "sign up, create an organization". | `/sign-up`, `/sign-in` and a 3-step `/onboarding`; signed-out users and users with no organization are routed there. | `2d5a921` |
| 5 | Medium | Frontend tooling | `pnpm lint` crashed in `hr-dashboard` and `candidate-portal`: lint script but no ESLint config (the portal didn't have ESLint installed). | Added configs and dependencies; fixed the 8 errors and 3 warnings this surfaced. Both apps lint with 0 problems. | `2da406b` |
| 6 | Medium | Frontend | Pages set state synchronously inside effects (`react-hooks/set-state-in-effect`): cascading re-renders. | Shared `useResource` hook; all pages load through it. | `8b5c2f8`, `2da406b` |
| 7 | Medium | Frontend build | Turbopack's `next/font/google` loader failed in the candidate portal ("queries have exactly one entry"), and builds needed network access to Google Fonts. | Fonts self-hosted via `@fontsource-variable` and `next/font/local`; builds work offline. | `4398268` |
| 8 | Medium | Dashboard | Candidate interview links were hard-coded to `http://localhost:3003`. | Built from `NEXT_PUBLIC_CANDIDATE_PORTAL_URL` (default unchanged). | `8b5c2f8` |
| 9 | Low | Dashboard | Internal links used `<a href>` (full page reloads); sign-out used `window.location`. | `next/link` and the router. | `2d5a921`, `2da406b` |
| 10 | Low | Dashboard | Navigation used Unicode glyphs (◱ ▤ ⑃) as icons, with no accessible names when collapsed. | Lucide icons; tooltips and `aria-label`s in the collapsed sidebar. | `b1d2109` |
| 11 | Low | UI kit (redesign) | Tab strip scrolled vertically because triggers overlapped the list border. | Baseline drawn as an inset shadow. | `ccbff75` |
| 12 | Low | UI kit (redesign) | Stepper hid step labels on phones with `display: none`, so screen readers heard only "1, 2, 3". | Labels visually hidden but still announced. | `2d5a921` |
| 13 | Medium | Permissions | `RECRUITER` couldn't open the application review screen: it required `interview:evaluate`, which recruiters don't hold, though they own the decision. | New `interview:review` permission for reading scores, held by every role; recording the first decision still needs `interview:evaluate`. | `4562610` |
| 14 | Medium | Backend API | `GET /job-postings/:id` returned `pipeline: null` for published jobs even when `pipelineId` was set. | Returns the pipeline's id, name and status; questions still come only from the frozen version. | `3bcc206` |
| 15 | Medium | Backend tooling | Backend lint reported 1,902 errors because the Prisma client wasn't generated; with it, 162 real problems remained. | `lint` and `test` run `prisma generate`; test-only rule relaxations; remaining errors fixed; 15 empty generated specs removed. Lint 0 problems, 45/45 unit tests. | `2c423c8`, `1e81620`, `8ce2d91` |
| 16 | Medium | Backend tooling | The backend `lint` script ran `eslint --fix`, so linting rewrote source files. | `lint` is check-only; `lint:fix` applies fixes. | `2c423c8` |
| 17 | Medium | Auth / Team | No invitation emails and no accept-invitation page, so invited teammates stayed pending forever. | Better Auth sends invitations through the notification transport (Resend or logged); `/accept-invitation/:id` handles sign-in/sign-up, accept and decline; Team screen can copy the link. | `846808e` |
| 18 | Low | Backend API | `GET /applications` had no review flags or decision. | Each row carries `review`: flagged answer count, `needsHumanReview`, decision and whether it was overridden. Dashboard adds a "Needs review" filter and badge. | `c5388a9` |
| 19 | Low | Tooling | `infra/postman/update_collection.py` read from `C:/Users/…` and wrote to `E:/Projects/…`. | Optional source argument; writes next to itself; re-runs replace folders instead of duplicating. | `beb2c61` |
| 20 | Low | Docs | `docs/api.md`, `docs/architecture.md` and `docs/database.md` were empty but linked from the README. | Written from the code. | `8f36a6d` |
| 21 | Medium | Backend API | Recording a decision left the application `COMPLETED` instead of `DECIDED`. | Decision, `DECIDED` status and `decidedAt` are written in one transaction (human and AI paths). | `9328091`, `3ff6d03` |
| 22 | Medium | Audit | A decision recorded by a person wrote no audit event. | `DECISION_CREATED` with `actorType: USER` in the same transaction. | `9328091` |
| 23 | Medium | Permissions | Better Auth's org roles let a recruiter invite people, change roles and rename the organization by calling Better Auth directly; admins could update or delete the organization. | Roles aligned with the app matrix: owners manage the organization, owners and admins manage members and invitations. Recruiter calls now return 403. | `d474552` |
| 24 | High | Pipelines | `DELETE /api/pipelines/:id` hard-deleted the pipeline and its published versions cascaded with it: a published job was left with no frozen snapshot, or the delete failed with a raw foreign-key error once an interview existed. | The delete answers 409 if the pipeline has a published version or a job attached, before touching anything. Checked live. | `fdaa663` |
| 25 | Medium | Permissions | Invite, candidate and staff interview routes declared no permission, so any member, interviewers included, could invite candidates and submit answers. | New `candidate:invite` and `interview:manage` (owner, admin, recruiter); reads need `candidate:view` / `interview:review`. A spec fails if a route on these controllers declares nothing. Interviewer invite and answer return 403 live. | `5355fc0` |
| 26 | Medium | AI service | The interviewer routes (`/interviews/:id/start`, `chat`, `chat/stream`) took no credential; the interview id was the only capability. | Each request carries the invite token in `X-Interview-Token`, resolved through `POST /internal/candidate/validate`: missing or unknown token 401, another interview's token 403. The portal sends and forwards it. | `5139869` |
| 27 | Medium | Scoring | The backend mock evaluator used `score.create` and failed on the unique `(applicationId, questionVersionId)` when the ai-service had already scored that question. | It answers 409 for a scored question, so it can neither crash nor overwrite a model score. | `a2e6330` |
| 28 | Low | Backend API | Dead legacy routes: `GET /candidates/entry`, `POST /candidates/entry/start` (unreachable for candidates) and `POST /interviews/applications/:id` (created nothing). | Removed, with the Postman requests that called them. | `b55dbc4` |
| 29 | Low | Auth | Two `CandidateTokenGuard`s with different rules. | The Bearer one guarded only the removed routes; deleted. One guard remains. | `f208818` |
| 30 | Low | Code health | Unused or unchecked permissions, statuses and a model. | `organization:manage` / `members:manage` dropped (Better Auth enforces those); `jobs:close` + `CLOSED` wired up as "Close job"; MCQ answers stored as `OPTION`; `ConversationSession` dropped. Three reserved statuses kept (see above). | `7400034`, `1b87b01`, `c728245`, `36a653d` |
| 31 | Medium | Backend tooling | `pnpm --filter backend test:e2e` failed 6/6 with 403 before any assertion: it seeded through a session-guarded route. | Seeds through `InterviewsService`; 6/6 pass. | `d457487` |

| 32 | Medium | Voice | With a real microphone every spoken answer was stored as `TEXT`: the portal posted only the text, the chat route dropped the rest, and the interviewer agent submitted `{ questionId, content }` — so the backend's `TRANSCRIPT` + provenance support was never reached, review never showed "Spoken", and no `answer.transcribed` event was written. | The whole voice review story was silently inert; only the transcript itself arrived. | Mark a recorded draft with its duration and provider in the portal (cleared if the box is emptied), read and bound it in the chat routes, and submit `TRANSCRIPT` from the agent. `18df874` |
| 33 | Low | Scoring | The evaluation prompt never said an answer was a speech transcript, so filler words and disfluencies could be scored against the candidate. | Voice answers could be marked down for how they were spoken rather than what they said. | Add the "this answer is a speech transcript" instruction to the prompt when the answer type is `TRANSCRIPT`, with a test. `be9bbfc` |

## How to verify

- Stack: `docker compose -f infra/compose/docker-compose.yml up --build`, then
  `python3 infra/postman/run_collection.py` (61/61 on 2026-12-04) and
  `python3 services/ai-service/scripts/test_interviewer.py` (all pass). If port 3000 is taken, publish
  the backend elsewhere and set `INTERVUE_API_URL`; see [status.md](status.md).
- Backend: `pnpm --filter backend lint` (0 problems), `pnpm --filter backend test` (18 suites, 110
  tests), `pnpm --filter backend test:e2e` (6/6; needs Postgres and Redis reachable).
- AI service: `pnpm --filter ai-service test` (119 tests).
- Frontend lint: `pnpm --filter hr-dashboard lint`, `candidate-portal`, `marketing`, `@repo/ui`. All pass with 0 problems.
