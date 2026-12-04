# API reference

Every HTTP route in `services/backend` and `services/ai-service`, taken from the controllers.
For how the services fit together see [architecture.md](architecture.md); for the tables behind
these routes see [database.md](database.md).

## Conventions

- **Base URL:** `http://localhost:3000/api`. `main.ts` sets the global prefix `api`, so every
  path below starts with `/api`. Swagger UI is at `/api/docs`.
- **Response envelope:** a global interceptor wraps results as `{ "success": true, "data": … }`.
  Internal routes marked `@ApiResponseFormat()` return the raw payload instead (all of
  `/api/internal/*`).
- **Validation:** a global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`, so unknown
  body fields are rejected with 400.
- **Tenant scope:** session routes read the organization from the session's
  `activeOrganizationId` (`getAuthContext` in `auth/utils/session.ts`), never from the request.
  A record from another organization reads as 404.
- **CORS:** origins come from `FRONTEND_URL` (comma-separated), with credentials.

### Auth types

| Label | How it works | Where it is enforced |
|---|---|---|
| **Session** | Better Auth session cookie. `@thallesp/nestjs-better-auth` registers a global guard, so every route needs a session unless it is marked `@Public()` / `@AllowAnonymous()`. | Global guard; `getAuthContext` also requires an active organization. |
| **Session + permission** | Session, plus `PermissionsGuard` checks the member's role against `ROLE_PERMISSIONS` in `services/backend/src/config/role-permission.ts`. | `@UseGuards(PermissionsGuard)` + `@RequirePermissions(...)` |
| **Token in path** | Candidate invite token in the URL (`/interviews/access/:token`), the only candidate credential. Rejects unknown and expired tokens; finished interviews stay readable so the portal can show the completed state and transcript. No session needed. | `interviews/guards/candidate-token.guard.ts` |
| **Internal** | `Authorization: Internal <INTERNAL_SERVICE_SECRET>`. Used only by ai-service. | `internal/guards/internal-service.guard.ts` |
| **None** | Public. | `@AllowAnonymous()` |

A route under `PermissionsGuard` with no `@RequirePermissions` only needs a session with an
active organization; the guard returns `true` when no permission is declared. Every staff route on
jobs, pipelines, candidates, applications and interviews declares one, and
`src/auth/route-permissions.spec.ts` fails if a new route on the candidate, application or
interview controllers doesn't.

## Better Auth — `/api/auth/*`

Mounted by `AuthModule.forRoot({ auth })` from `services/backend/src/auth/auth.ts`. Email and
password sign-up/sign-in, sessions, and the **organization plugin** (create organization, set
active organization, members, invitations, active member). Organization roles are `owner`,
`admin`, `recruiter`, `interviewer`. The dashboard's client uses `baseURL: <API_URL>/auth`.
These routes come from the library, not from a controller in this repo — see the Better Auth docs
for the exact paths.

## Backend routes

### App and health

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| GET | `/api` | Session | — | Hello string (`AppController`). |
| GET | `/api/health` | None | — | Health check. |
| GET | `/api/me` | Session | — | Current user profile from the session. |

### Pipelines — `PipelinesController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/pipelines` | Session + permission | `pipeline:create` | Create a draft pipeline. |
| GET | `/api/pipelines` | Session + permission | `pipeline:view` | List the organization's pipelines. |
| GET | `/api/pipelines/:id` | Session + permission | `pipeline:view` | Get one pipeline with its draft stages. |
| POST | `/api/pipelines/:id/publish` | Session + permission | `pipeline:update` | Freeze the draft into a new `PipelineVersion` (v1, v2, …). |
| GET | `/api/pipelines/:id/versions` | Session + permission | `pipeline:view` | List published versions with stage, question and job counts. |
| PATCH | `/api/pipelines/:id` | Session + permission | `pipeline:update` | Update the draft pipeline. |
| DELETE | `/api/pipelines/:id` | Session + permission | `pipeline:delete` | Delete a never-published pipeline no job uses; 409 otherwise. |

### Pipeline stages — `PipelineStagesController`

Draft stages only. Published versions are not edited through these routes.

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/pipelines/:pipelineId/stages` | Session + permission | `pipeline:update` | Add a stage. |
| GET | `/api/pipelines/:pipelineId/stages` | Session + permission | `pipeline:view` | List stages. |
| GET | `/api/pipelines/:pipelineId/stages/:stageId` | Session + permission | `pipeline:view` | Get one stage. |
| PATCH | `/api/pipelines/:pipelineId/stages/:stageId` | Session + permission | `pipeline:update` | Update a stage. |
| DELETE | `/api/pipelines/:pipelineId/stages/:stageId` | Session + permission | `pipeline:update` | Delete a stage. |

### Questions, options, rubrics — `QuestionsController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/stages/:stageId/questions` | Session + permission | `pipeline:update` | Add a question to a draft stage. |
| GET | `/api/stages/:stageId/questions` | Session + permission | `pipeline:view` | List questions. |
| GET | `/api/stages/:stageId/questions/:questionId` | Session + permission | `pipeline:view` | Get one question. |
| PATCH | `/api/stages/:stageId/questions/:questionId` | Session + permission | `pipeline:update` | Update a question. |
| DELETE | `/api/stages/:stageId/questions/:questionId` | Session + permission | `pipeline:update` | Delete a question. |
| POST | `/api/stages/:stageId/questions/:questionId/options` | Session + permission | `pipeline:update` | Add an MCQ option. |
| GET | `/api/stages/:stageId/questions/:questionId/options` | Session + permission | `pipeline:view` | List options. |
| GET | `/api/stages/:stageId/questions/:questionId/options/:optionId` | Session + permission | `pipeline:view` | Get one option. |
| PATCH | `/api/stages/:stageId/questions/:questionId/options/:optionId` | Session + permission | `pipeline:update` | Update an option. |
| DELETE | `/api/stages/:stageId/questions/:questionId/options/:optionId` | Session + permission | `pipeline:update` | Delete an option. |
| POST | `/api/stages/:stageId/questions/:questionId/rubrics` | Session + permission | `pipeline:update` | Add a rubric criterion. |
| GET | `/api/stages/:stageId/questions/:questionId/rubrics` | Session + permission | `pipeline:view` | List rubric criteria. |
| GET | `/api/stages/:stageId/questions/:questionId/rubrics/:rubricId` | Session + permission | `pipeline:view` | Get one criterion. |
| PATCH | `/api/stages/:stageId/questions/:questionId/rubrics/:rubricId` | Session + permission | `pipeline:update` | Update a criterion. |
| DELETE | `/api/stages/:stageId/questions/:questionId/rubrics/:rubricId` | Session + permission | `pipeline:update` | Delete a criterion. |

### Job postings — `JobPostingsController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/job-postings` | Session + permission | `jobs:create` | Create a draft job. |
| GET | `/api/job-postings` | Session + permission | `jobs:view` | List jobs. |
| GET | `/api/job-postings/:jobPostingId` | Session + permission | `jobs:view` | Get a job. Draft → draft pipeline with stages; published → frozen `pipelineVersion` plus the source pipeline's id, name and status. |
| PATCH | `/api/job-postings/:jobPostingId` | Session + permission | `jobs:update` | Update a draft job (409 once published). |
| DELETE | `/api/job-postings/:jobPostingId` | Session + permission | `jobs:delete` | Delete a draft job (409 once published). |
| POST | `/api/job-postings/:jobPostingId/publish` | Session + permission | `jobs:publish` | Publish a draft job; freezes its pipeline into a version and pins the job to it. |
| POST | `/api/job-postings/:jobPostingId/close` | Session + permission | `jobs:close` | Close a published job (`CLOSED`): new invites and applications are refused, interviews in progress can finish. 409 unless `PUBLISHED`. |

### Candidates — `CandidateController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/candidates` | Session + permission | `candidate:invite` | Create a candidate. |
| GET | `/api/candidates` | Session + permission | `candidate:view` | List candidates. |
| GET | `/api/candidates/:id` | Session + permission | `candidate:view` | Get one candidate. |

### Applications — `ApplicationController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/applications` | Session + permission | `candidate:invite` | Create an application directly. |
| GET | `/api/applications` | Session + permission | `candidate:view` | List applications. |
| GET | `/api/applications/:id` | Session + permission | `candidate:view` | Get one application. |
| GET | `/api/applications/:id/review` | Session + permission | `interview:review` | Review aggregate: frozen questions, answers, scores with criteria, every AI evaluation, decision and override history. |
| POST | `/api/applications/invite` | Session + permission | `candidate:invite` | Invite a candidate to a published job: creates candidate + application with a 7-day `inviteToken` and queues the invitation email. |

### Interviews (recruiter) — `InterviewsController`

All routes run `PermissionsGuard`; only the decision routes declare a permission.

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| POST | `/api/interviews` | Session + permission | `candidate:invite` | Create the `InterviewSession` for an application (`{ applicationId }`), one `InterviewStage` per frozen stage. |
| POST | `/api/interviews/:interviewId/start` | Session + permission | `interview:manage` | Start the interview (`NOT_STARTED` → `IN_PROGRESS`). |
| GET | `/api/interviews/:interviewId/current` | Session + permission | `interview:review` | Current stage and question. |
| POST | `/api/interviews/:interviewId/answers` | Session + permission | `interview:manage` | Submit an answer to the current question; advances question/stage/interview. |
| POST | `/api/interviews/:interviewId/answers/:answerId/evaluate` | Session + permission | `interview:evaluate` | Score one answer with the backend's built-in `mock-evaluator-v1` (length-based, not an LLM). 409 if the question already has a score: the mock never replaces the ai-service's two-model score, while the ai-service's upsert does replace a mock score. |
| POST | `/api/interviews/:interviewId/conversation` | Session + permission | `interview:manage` | Create the conversation for the interview. |
| POST | `/api/interviews/:interviewId/conversation/messages` | Session + permission | `interview:manage` | Append a message. |
| GET | `/api/interviews/:interviewId/conversation` | Session + permission | `interview:review` | Full conversation with messages. |
| POST | `/api/interviews/:interviewId/decision` | Session + permission | `interview:evaluate` | Record the first decision from persisted scores (`{ outcome: PASS \| FAIL }`). |
| POST | `/api/interviews/:interviewId/decision/override` | Session + permission | `decision:override` | Replace the decision; writes a `DecisionOverride` row and an audit event. |

### Interviews (candidate) — `CandidateInterviewController`

Public; the token in the path is the credential and resolves to exactly one interview.

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| GET | `/api/interviews/access/:token` | Token in path | — | Interview state behind the token: job, candidate, status, current stage, `interviewId`. |
| POST | `/api/interviews/access/:token/start` | Token in path | — | Start the interview behind the token. |
| GET | `/api/interviews/access/:token/transcript` | Token in path | — | The candidate's own transcript (restores the chat after a refresh). |

### Audit — `AuditController`

| Method | Path | Auth | Permission | Purpose |
|---|---|---|---|---|
| GET | `/api/audit?limit=&actorType=` | Session + permission | `audit:view` | Audit events for the active organization, optionally filtered by `USER`/`AI`/`SYSTEM`. |

### Internal (ai-service only) — `InternalController`

All routes are `@Public()` for the session guard and protected by `InternalServiceGuard`
(`Authorization: Internal <INTERNAL_SERVICE_SECRET>`). ai-service reaches them through
`BACKEND_INTERNAL_URL` (`http://backend:3000/api/internal` in compose).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/internal/interviews/:id/state` | Interview, application, stage and question pointers. |
| GET | `/api/internal/interviews/:id/current-question` | The current frozen question. |
| GET | `/api/internal/interviews/:id/stages/:stageVersionId/questions` | Questions of one frozen stage. |
| GET | `/api/internal/interviews/:id/questions/:questionVersionId` | One frozen question with options and rubric. |
| GET | `/api/internal/interviews/:id/progress` | Answered / total counts. |
| GET | `/api/internal/interviews/:id/transcript` | Conversation transcript. |
| POST | `/api/internal/interviews/:id/conversation` | Create the conversation if missing (idempotent). |
| POST | `/api/internal/interviews/:id/messages` | Append a message. |
| POST | `/api/internal/interviews/:id/answers` | Submit an answer to the current question; backend advances pointers. |
| POST | `/api/internal/evaluations` | Create a `PENDING` `AIEvaluation` for one model. |
| PATCH | `/api/internal/evaluations/:id/complete` | Mark an evaluation `COMPLETED` with score and result. |
| PATCH | `/api/internal/evaluations/:id/fail` | Mark an evaluation `FAILED` with the error. |
| POST | `/api/internal/scores` | Upsert a `Score` and its `CriterionScore` rows. |
| GET | `/api/internal/applications/:id/score-summary` | Total and max score for an application. |
| GET | `/api/internal/answers/:id/context` | Scoring context for an answer (question, rubric, answer text). |
| GET | `/api/internal/applications/:id/scores` | All scores for an application. |
| POST | `/api/internal/interviews/:id/complete` | Complete an `IN_PROGRESS` interview and queue the recruiter notification; returns `alreadyCompleted: true` if it is already done. |
| POST | `/api/internal/applications/:id/decision` | Create the AI decision; sets `DECIDED` and writes an `AI` audit event. |
| POST | `/api/internal/audit-events` | Append an audit event. |
| GET | `/api/internal/audit/:organizationId?limit=` | Audit events for an organization. |
| POST | `/api/internal/candidate/validate` | Resolve a candidate invite token (`{ token }`) to its `applicationId` and `interviewId`; 401 for unknown or expired tokens. The ai-service interviewer routes call it. |

## ai-service routes

Port 3100 (`MCP_HTTP_PORT`). Started with `pnpm --filter ai-service dev` (HTTP mode). The
candidate portal reaches the interviewer routes through its own same-origin proxies under
`/api/interview/:id/...`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | None | Health probe. |
| POST | `/interviews/:id/start` | `X-Interview-Token` | Opening turn. Idempotent: re-asks the current question if the conversation already exists. |
| POST | `/interviews/:id/chat` | `X-Interview-Token` | One candidate turn (`{ content }`), JSON reply. |
| POST | `/interviews/:id/chat/stream` | `X-Interview-Token` | Same turn as SSE: `start` → `delta` → `done` (or `error`). |
| POST | `/interviews/access/:token/voice-consent` | Token in path | Records that the candidate agreed to transcription; idempotent, `409` unless the interview is `IN_PROGRESS`. Writes `interview.voice_consent_given` with `audioStored: false`. |
| POST | `/api/interview/:id/voice/transcribe` | Portal proxy → the ai-service route below; multipart `audio`. |
| POST | `/api/interview/:id/voice/speak` | Portal proxy → the ai-service route below; answers with the audio bytes. |
| POST | `/interviews/:id/transcribe` | `X-Interview-Token` | Voice answer: `multipart/form-data` field `audio` (webm, ogg, mp4/m4a, mp3, wav; 10 MB cap) → `{ ok, transcript: { text, durationMs, provider, model, mime, bytes } }`. `409` unless the interview is `IN_PROGRESS`, `413` too large or longer than 3 minutes, `415` not audio, `429` after 30 transcriptions per interview in 10 minutes (`Retry-After`). Nothing is stored. |
| POST | `/interviews/:id/speak` | `X-Interview-Token` | Voice question: `{ text (≤2000 chars), voice? }` → audio bytes (`Content-Type`, `Content-Length`, `X-Speech-Provider`); `409` unless in progress, `501` when the configured provider cannot speak, `429` after 60 read-alouds per interview in 10 minutes (`Retry-After`) or when the provider rate-limits. |
| POST | `/mcp` | `Bearer <MCP_HTTP_TOKEN>` (open if unset) | MCP Streamable HTTP endpoint, stateless. 12 tools; see [ai.md](ai.md). |
| GET | `/mcp` | `Bearer <MCP_HTTP_TOKEN>` | Returns 405 (stateless mode). |

The interviewer routes are mounted before the MCP bearer check and take the candidate's invite token
in `X-Interview-Token` instead. `transcribe` and `speak` are voice-interview routes
([voice-interviews-plan.md](voice-interviews-plan.md)); with `STT_PROVIDER`/`TTS_PROVIDER` left at
`fake` they work offline — a deterministic transcript and a real 16 kHz mono WAV. The ai-service resolves it through
`POST /api/internal/candidate/validate`: no token or an unknown or expired one is 401, a token for a
different interview is 403, and the interview id in the path grants nothing on its own.

Each paid speech call writes a `speech.usage` audit event on the interview (`actorType: SYSTEM`,
`entityType: InterviewSession`) with the provider, model and bytes and duration (transcribe) or
characters (speak), never the audio or the text. The offline `fake` provider is not logged. The rate
limits are counted in memory per ai-service instance.

## Postman

The collection is `infra/postman/Intervue_AI.postman_collection.json`. It runs the whole chain:
health → auth → organization → pipeline → stages → questions → rubrics → job publish → invite →
interview runtime → internal surface. To run it against a live backend on `localhost:3000`
(stdlib Python, no Postman needed):

```sh
python3 infra/postman/run_collection.py
```

`docs/api-smoke.http` has a few requests for editor HTTP clients.
