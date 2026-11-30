# Bug list

_As of 2026-11-30._ Bugs found while bringing the stack up, during the 4-day frontend redesign, and while
writing the API, architecture and database docs. **8 are open** and **23 are fixed**. Each fixed entry
names the commit that fixed it.

Severity: **High** blocks running, building or using a core flow, or breaks a stated guarantee · **Medium** wrong behaviour with a workaround · **Low** cosmetic, tooling or docs.

## Open

Found on 2026-11-30 while documenting the code; verified against the source, not yet fixed.

| # | Severity | Area | Bug | Impact | Suggested fix |
|---|---|---|---|---|---|
| 24 | High | Pipelines | `DELETE /api/pipelines/:id` hard-deletes the pipeline, and `PipelineVersion` cascades from it. | A published job loses its frozen question snapshot, which breaks "published versions never change". | Refuse to delete a pipeline that has published versions, or archive it instead. |
| 25 | Medium | Permissions | `POST /applications/invite`, the candidate routes and the recruiter interview routes declare no permission, so any member passes. | An interviewer can invite candidates and submit answers. | Add `@RequirePermissions` (e.g. `jobs:publish` or a new `candidates:invite`) to each. |
| 26 | Medium | AI service | The interviewer HTTP routes (`/interviews/:id/start`, `chat`, `chat/stream`) have no authentication; the interview id is the only capability. | Anyone with an interview id can drive that interview. The code marks this "Phase 9". | Require the candidate invite token on these routes. |
| 27 | Medium | Scoring | `POST /interviews/:id/answers/:answerId/evaluate` scores by text length (`mock-evaluator-v1`) and uses `score.create`. | Fails on the unique `(applicationId, questionVersionId)` when the ai-service already scored that question, and the reverse. | Route evaluation through the ai-service, or upsert and mark the mock clearly. |
| 28 | Low | Backend API | `GET /candidates/entry` and `POST /candidates/entry/start` use the candidate-token guard but aren't `@Public()`, so the session guard rejects candidates first. `POST /interviews/applications/:id` creates nothing. | Dead legacy routes; the portal uses `/interviews/access/:token`. | Remove them. |
| 29 | Low | Auth | Two `CandidateTokenGuard`s behave differently: one rejects `COMPLETED`/`DECIDED` applications, the other doesn't. | Easy to guard a new route with the wrong one. | Merge into one guard. |
| 30 | Low | Code health | Unused: permission `jobs:close`; checked by no route: `organization:manage`, `members:manage`, `candidate:view`; never set: statuses `CLOSED`, `ARCHIVED`, `ABANDONED`, `SKIPPED`, `AnswerType.OPTION`; unused model `ConversationSession`. | Misleading when reading the permission matrix and schema. | Remove, or wire them up. |
| 31 | Medium | Backend tooling | `pnpm --filter backend test:e2e` fails 6/6 before a single assertion: `internal.e2e-spec.ts` seeds the scenario through `POST /interviews`, which now calls `getAuthContext` and answers **403** because the test app bootstraps without Better Auth. | The documented pre-commit check cannot pass, so the internal capability surface (the route set ai-service depends on) has no e2e coverage. | Seed the interview through Prisma like the rest of the chain, or boot `AuthModule` with a session fixture. |

**Also noted (not bugs):** `pnpm install` warns about an unmet peer dependency (`@better-auth/drizzle-adapter` wants `drizzle-orm@^0.45.2`; `0.41.0` is installed). It has no visible effect today. Backend e2e tests (`pnpm --filter backend test:e2e`) need a running database and weren't part of this check.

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

## How to verify

- Stack: `docker compose -f infra/compose/docker-compose.yml up --build`, then `python3 infra/postman/run_collection.py`. The last run passed 56/56.
- Backend: `pnpm --filter backend lint` (0 problems) and `pnpm --filter backend test` (12 suites, 45 tests).
- Frontend lint: `pnpm --filter hr-dashboard lint`, `candidate-portal`, `marketing`, `@repo/ui`. All pass with 0 problems.
