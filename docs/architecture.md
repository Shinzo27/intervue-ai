# Architecture

How the services fit together, how an interview moves from invite to audited decision, and how
auth works. Routes are listed in [api.md](api.md), tables in [database.md](database.md), the MCP
tools and scoring rules in [ai.md](ai.md), and the role-by-role flow in
[walkthrough.md](walkthrough.md).

## Services

| Service | Port | Stack | Role |
|---|---|---|---|
| `services/backend` | 3000 | NestJS 11, Prisma 7, Better Auth, BullMQ | The only service that touches Postgres. REST API under `/api`, auth, RBAC, interview runtime, decisions, audit, notification queues. |
| `services/ai-service` | 3100 | Express 5, MCP SDK, OpenAI/Groq clients | Conversational interviewer, two-model scoring, MCP server with 12 tools. No database access. |
| `apps/hr-dashboard` | 3002 | Next.js | Recruiter console. Calls the backend directly with the session cookie. |
| `apps/candidate-portal` | 3003 | Next.js | Account-less interview UI. Calls only its own same-origin proxies. |
| `apps/marketing` | 3001 | Next.js | Public landing page. |
| Postgres | 5432 | — | All data (`services/backend/prisma/schema.prisma`). |
| Redis | 6379 | — | BullMQ queues. |

Everything runs from `infra/compose/docker-compose.yml`; the backend container runs
`prisma migrate deploy` before it starts.

```text
 Recruiter browser                     Candidate browser
        │ session cookie                      │ same origin only
        ▼                                     ▼
 ┌──────────────┐                 ┌────────────────────────────┐
 │ hr-dashboard │                 │ candidate-portal           │
 │   :3002      │                 │   :3003                    │
 └──────┬───────┘                 │ /api/backend/[...path] ────┼──┐
        │                         │ /api/interview/:id/start,  │  │
        │                         │   chat, chat/stream ─────┐ │  │
        │                         └──────────────────────────┼─┘  │
        │ /api/*                                             │    │ /api/interviews/access/:token/*
        ▼                                                    ▼    ▼
 ┌─────────────────────────────┐   Internal <secret>   ┌──────────────────────┐
 │ backend :3000               │◄──────────────────────│ ai-service :3100     │
 │ /api/auth/* (Better Auth)   │   /api/internal/*     │ /interviews/:id/...  │
 │ /api/* (session/token)      │                       │ /mcp  (Bearer token) │
 │ /api/internal/*             │                       └──────────┬───────────┘
 └──────┬───────────────┬──────┘                                  │
        │ Prisma        │ BullMQ                                  │ LLM calls
        ▼               ▼                                         ▼
   ┌──────────┐    ┌─────────┐                             OpenAI / Groq / fake
   │ Postgres │    │  Redis  │──► workers: invitation email,
   └──────────┘    └─────────┘    completion email (Resend or dev log)
```

## How the services talk

| From | To | How | Auth |
|---|---|---|---|
| hr-dashboard | backend | `fetch(${NEXT_PUBLIC_API_URL}/...)` with credentials; CORS allows `FRONTEND_URL` origins | Better Auth session cookie |
| candidate-portal browser | portal server | `/api/backend/[...path]` (GET/POST) and `/api/interview/:id/{start,chat,chat/stream}` | The invite token: in the backend path, and in `X-Interview-Token` for the interviewer routes |
| portal server | backend | Forwards to `BACKEND_URL` (`http://backend:3000/api`). No cookies or `Authorization` forwarded. | Token in path (`/interviews/access/:token`) |
| portal server | ai-service | Forwards to `AI_SERVICE_URL` (`http://ai-service:3100`). ai-service has no CORS, so the browser never calls it. | `X-Interview-Token: <inviteToken>`, checked against the backend; it must belong to the interview in the path |
| ai-service | backend | `BackendClient` → `BACKEND_INTERNAL_URL` (`/api/internal`) | `Authorization: Internal <INTERNAL_SERVICE_SECRET>` |
| MCP clients | ai-service | `POST /mcp` (Streamable HTTP, stateless) or stdio (`pnpm --filter ai-service dev:stdio`) | `Bearer <MCP_HTTP_TOKEN>`; open when unset |
| backend | Redis | BullMQ queues `candidate-invitation` and `interview-completion` (`REDIS_HOST`, `REDIS_PORT`) | — |

ai-service is stateless. Every read and write it makes goes through `/api/internal/*`, and the
backend owns all state transitions (question, stage and interview pointers).

### MCP tools

Registered in `services/ai-service/src/mcp/`. Each tool calls the backend internal API.

| Group | File | Tools |
|---|---|---|
| Pipeline (read) | `mcp/pipeline/pipeline.tools.ts` | `get_current_interview_state`, `get_current_question`, `get_stage_questions`, `get_question_details`, `get_interview_progress` |
| Scoring | `mcp/scoring/scoring.tools.ts` | `evaluate_answer`, `get_application_scores` |
| Action | `mcp/action/action.tools.ts` | `advance_interview`, `complete_interview`, `create_decision`, `request_human_review`, `create_audit_event` |

Action tools check `mcp/action/permissions.ts` before calling the backend (see "AI actor" below).

### Queues

| Queue | Enqueued by | Worker | Sends |
|---|---|---|---|
| `candidate-invitation` | `ApplicationService.inviteCandidate` | `CandidateInvitationProcessor` | Invite email with `<portal>/interview/<inviteToken>` |
| `interview-completion` | `InterviewNotificationsService.notifyCompletion`, called when the last answer completes the interview or when `/internal/interviews/:id/complete` completes it | `InterviewCompletionProcessor` | Recruiter email with score and review link |

Delivery goes through `NotificationTransport` (`notifications/notification-transport.ts`): Resend
when `RESEND_API_KEY` is set, otherwise a dev transport.

## Interview lifecycle

| # | Step | Who | Route / code | What changes |
|---|---|---|---|---|
| 1 | Build pipeline | Recruiter | `/api/pipelines`, `/stages`, `/questions` | Draft `Pipeline` → `PipelineStage` → `Question` → options, rubric criteria |
| 2 | Publish job | Recruiter | `POST /api/job-postings/:id/publish` | Draft pipeline is deep-copied into a `PipelineVersion` (`pipelines/pipeline-snapshot.ts`); job is pinned to it and becomes `PUBLISHED` |
| 3 | Invite | Recruiter | `POST /api/applications/invite` | New `Candidate` + `Application` (`INVITED`, 32-byte hex `inviteToken`, expires in 7 days); invitation job queued |
| 4 | Create interview | Recruiter (dashboard does it right after invite) | `POST /api/interviews` | `InterviewSession` (`NOT_STARTED`) and one `InterviewStage` per frozen stage; `currentStageId` = first stage |
| 5 | Open link | Candidate | `GET /api/interviews/access/:token` | Nothing; returns state and `interviewId` |
| 6 | Start | Candidate | `POST /api/interviews/access/:token/start`, then ai-service `POST /interviews/:id/start` | Session `IN_PROGRESS`, application `STARTED`; AI asks the first question |
| 7 | Answer turns | Candidate ↔ AI | ai-service `POST /interviews/:id/chat[/stream]` | Per turn: ensure `Conversation`, store `Message(CANDIDATE)`, submit `Answer` for the current `QuestionVersion` (backend advances pointers), store `Message(ASSISTANT)` with the next question verbatim from the snapshot |
| 8 | Evaluate | ai-service (async, after the reply) | `ScoringOrchestrator.scoreAnswer` | One `AIEvaluation` per model; then `Score` + `CriterionScore` upsert. See below |
| 9 | Complete | Backend, on the last answer | `InterviewsService.submitAnswer`; ai-service then calls `POST /api/internal/interviews/:id/complete` (idempotent) | Session and application `COMPLETED`; completion email queued once |
| 10 | Decision | AI (`create_decision` MCP tool) or a human with `interview:evaluate` | `POST /api/internal/applications/:id/decision` or `POST /api/interviews/:id/decision` | One `Decision` per application (PASS/FAIL); application `DECIDED`; audit event |
| 11 | Override | Human with `decision:override` | `POST /api/interviews/:id/decision/override` | `DecisionOverride` row (previous, new, reason, who); `Decision.outcome` updated; audit event |
| 12 | Audit | Anyone with `audit:view` | `GET /api/audit` | Reads `AuditLog` (`USER` / `AI` / `SYSTEM`) |

The interviewer agent (`ai/interviewer/agent.ts`) never invents questions and never moves a
pointer itself. A message that arrives after completion is stored in the transcript but not
scored or attached to a question.

### Scoring with one or two models

Configured by `LLM_PROVIDER` (`fake` | `openai` | `groq`, default `fake`) and
`LLM_SECONDARY_PROVIDER` (`none` | `openai` | `groq`). Startup fails if the two resolve to the
same model.

| Setup | Result |
|---|---|
| One model | Its score is written directly. |
| Two models, gap ≤ 20 percentage points | Scores are averaged; criteria merged per criterion. |
| Two models, gap > 20 points | Primary's score is written, the answer is flagged `needsHumanReview`, and the disagreement is audited. |
| Question has no rubric criteria | Each evaluation is marked `FAILED` with `QUESTION_HAS_NO_RUBRIC`; no score is written. |

The AI decision tool compares the application's total score against a pass threshold (default
70%, `mcp/action/decision.ts`).

## Auth model

### Users and organizations (Better Auth)

`services/backend/src/auth/auth.ts` configures Better Auth with email/password and the
organization plugin. Organization roles are `owner`, `admin`, `recruiter`, `interviewer`
(`auth/permissions.ts`); those Better Auth roles only control Better Auth's own organization,
member and invitation actions. The session carries `activeOrganizationId`, and every business
query is scoped to it.

### App permission matrix

App routes use a separate matrix, `ROLE_PERMISSIONS` in
`services/backend/src/config/role-permission.ts`, keyed by the member's role.
`PermissionsGuard` loads the session and the active member, then requires every permission named
in `@RequirePermissions`.

| Permission | owner | admin | recruiter | interviewer |
|---|:--:|:--:|:--:|:--:|
| `jobs:create` / `update` / `publish` / `view` | ✓ | ✓ | ✓ | |
| `jobs:delete` | ✓ | ✓ | | |
| `pipeline:create` / `update` | ✓ | ✓ | ✓ | |
| `pipeline:delete` | ✓ | ✓ | | |
| `pipeline:view` | ✓ | ✓ | ✓ | ✓ |
| `candidate:view` | ✓ | ✓ | ✓ | ✓ |
| `candidate:invite` / `interview:manage` | ✓ | ✓ | ✓ | |
| `interview:review` | ✓ | ✓ | ✓ | ✓ |
| `interview:evaluate` | ✓ | ✓ | | ✓ |
| `decision:override` | ✓ | ✓ | ✓ | |
| `audit:view` | ✓ | ✓ | ✓ | |

`jobs:close` exists in the enum but no role holds it and no route uses it.
Managing the organization (owner) and its members and invitations (owner, admin) is not in this
matrix: those are Better Auth's `/api/auth/organization/*` endpoints, gated by the roles in
`services/backend/src/auth/permissions.ts`.

### Candidate

Candidates have no account. The invite token on `Application` is the credential. The portal
uses `/api/interviews/access/:token`, guarded by `interviews/guards/candidate-token.guard.ts`,
which resolves the token to one application and its interview and rejects expired links. The
caller never supplies an interview id or organization id.

### AI actor

ai-service is not a user. It authenticates to the backend with the shared
`INTERNAL_SERVICE_SECRET` and acts through MCP tools that declare capabilities. The capability
table in `services/ai-service/src/mcp/action/permissions.ts` is deny-by-default:

| Granted | Never granted |
|---|---|
| `pipeline:read`, `scoring:read`, `scoring:write`, `interview:advance`, `interview:complete`, `decision:recommend`, `review:request`, `audit:write` | `decision:override` (listed in `FORBIDDEN_CAPABILITIES`) |

A tool can also be scoped to an organization; a resource from another organization is rejected
with `ORG_MISMATCH`. Every AI state change is audited with `actorType: AI` and the tool,
capability and trace id in `metadata`. Only a human with `decision:override` can change a
decision once it exists.
