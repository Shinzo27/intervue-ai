# Database

One Postgres database, owned by `services/backend`. The schema is
`services/backend/prisma/schema.prisma` (Prisma 7, `@prisma/adapter-pg`). ai-service never
connects to it; it goes through `/api/internal/*` (see [architecture.md](architecture.md)).
Routes that read and write these tables are in [api.md](api.md).

## Model groups

| Group | Models | Notes |
|---|---|---|
| Auth (Better Auth) | `User`, `Session`, `Account`, `Verification` | Table names mapped to lowercase (`user`, `session`, …). `Session.activeOrganizationId` is the tenant for every business query. |
| Organization (Better Auth plugin) | `Organization`, `Member`, `Invitation` | `Member.role` is a string: `owner` / `admin` / `recruiter` / `interviewer`. |
| Pipeline drafts | `Pipeline`, `PipelineStage`, `Question`, `QuestionOption`, `RubricCriterion` | Editable template. |
| Pipeline versions (frozen) | `PipelineVersion`, `PipelineStageVersion`, `QuestionVersion`, `QuestionOptionVersion`, `RubricCriterionVersion` | Deep copy made at publish. Never updated. |
| Jobs | `JobPosting` | Points at a draft `Pipeline` and, once published, a `PipelineVersion`. |
| Candidates and applications | `Candidate`, `Application` | `Application` holds the invite token. |
| Interview runtime | `InterviewSession`, `InterviewStage`, `Answer` | One session per application, one stage row per frozen stage. |
| Conversation | `Conversation`, `Message`, `ConversationSession` | `Conversation` (per interview) is the one the code uses. `ConversationSession` (per application) is in the schema but no code reads or writes it. |
| Evaluation and scores | `AIEvaluation`, `Score`, `CriterionScore` | One `AIEvaluation` per model per answer; one `Score` per application and question. |
| Decisions | `Decision`, `DecisionOverride` | One decision per application; overrides keep history. |
| Audit | `AuditLog` | Who did what, typed `USER` / `AI` / `SYSTEM`. |

Ids: Better Auth tables use string ids it generates; pipeline and job tables use `cuid()`;
candidate, application, interview, scoring, decision and audit tables use `uuid()`.

## Key relations

```text
Organization ─┬─ Member ── User
              ├─ Pipeline ─┬─ PipelineStage ── Question ─┬─ QuestionOption
              │            │                             └─ RubricCriterion
              │            └─ PipelineVersion ── PipelineStageVersion ── QuestionVersion ─┬─ QuestionOptionVersion
              │                     ▲                                                     └─ RubricCriterionVersion
              ├─ JobPosting ────────┘ (pipelineVersionId, set on publish)
              │      └─ Application ── Candidate (1:1)
              │             ├─ InterviewSession ─┬─ InterviewStage ──► PipelineStageVersion
              │             │                    ├─ Answer ──► QuestionVersion
              │             │                    │     └─ AIEvaluation
              │             │                    └─ Conversation ── Message
              │             ├─ Score ──► QuestionVersion
              │             │     └─ CriterionScore ──► RubricCriterionVersion
              │             └─ Decision ── DecisionOverride ──► User (overriddenBy)
              └─ AuditLog
```

| Relation | Constraint |
|---|---|
| `Application.candidateId` | `@unique`: each invite creates its own `Candidate` row. |
| `Application.inviteToken` | `@unique`; `tokenExpiresAt` is required. |
| `InterviewSession.applicationId`, `Decision.applicationId` | `@unique`: one interview and one decision per application. |
| `Conversation.interviewSessionId` | `@unique`: one transcript per interview. |
| `Score` | `@@unique([applicationId, questionVersionId])`. |
| `CriterionScore` | `@@unique([scoreId, rubricCriterionVersionId])`. |
| `PipelineVersion` | `@@unique([pipelineId, version])`; versions count up from 1. |
| Stage / question / option order | `@@unique([parentId, order])` on both draft and version tables. |
| `Answer.questionVersionId` | `onDelete: Restrict`: a question version with answers cannot be deleted. |
| `InterviewStage.pipelineStageVersionId` | Restrict (default): a stage version used by an interview cannot be deleted. |
| `Application.currentStageVersionId` / `currentQuestionVersionId` | Pointers the backend moves as answers come in; cleared on completion. |
| `InterviewSession.currentStageId` | Pointer to the current `InterviewStage`; cleared on completion. |

Most child tables cascade on delete from their parent (stages, questions, answers, scores,
evaluations, messages, overrides, audit rows under an organization).

## Published pipeline versions are immutable

Publishing (`POST /api/pipelines/:id/publish` or `POST /api/job-postings/:id/publish`) runs
`services/backend/src/pipelines/pipeline-snapshot.ts`, which copies the draft stages, questions,
options and rubric criteria into the `*Version` tables in one transaction. After that:

- No code updates a `PipelineVersion`, `PipelineStageVersion` or `QuestionVersion` row. Editing
  the draft only changes the draft tables.
- A published job is pinned to its `pipelineVersionId`. `PATCH` and `DELETE` on a job return 409
  unless it is `DRAFT`.
- Interviews, answers, scores and criterion scores reference the version rows, so a review
  always shows the exact question and rubric the candidate was asked.
- Publishing again creates v2; jobs pinned to v1 keep v1.

`PipelineVersion` cascades from `Pipeline` in the schema, so `DELETE /api/pipelines/:id` guards it:
the delete returns 409 if the pipeline has any published version or any job attached. Only a
pipeline that was never published and isn't used by a job can be deleted.

## Enums

| Enum | Values | Used on |
|---|---|---|
| `JobPostingStatus` | `DRAFT`, `PUBLISHED`, `CLOSED` | `JobPosting.status` |
| `PipelineStatus` | `ACTIVE`, `INACTIVE` | `Pipeline.status` |
| `PipelineVersionStatus` | `PUBLISHED`, `ARCHIVED` | `PipelineVersion.status` |
| `QuestionType` | `SINGLE_LINE`, `MULTI_LINE`, `MCQ` | `Question.type`, `QuestionVersion.type` |
| `ApplicationStatus` | `INVITED`, `STARTED`, `IN_PROGRESS`, `COMPLETED`, `DECIDED` | `Application.status` |
| `InterviewSessionStatus` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `ABANDONED` | `InterviewSession.status` |
| `InterviewStageStatus` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED` | `InterviewStage.status` |
| `AnswerType` | `TEXT`, `OPTION`, `TRANSCRIPT` | `Answer.type`: `TRANSCRIPT` for answers from the AI interviewer; staff-submitted answers are `OPTION` for MCQ questions and `TEXT` otherwise |
| `MessageRole` | `CANDIDATE`, `ASSISTANT` | `Message.role` |
| `EvaluationStatus` | `PENDING`, `COMPLETED`, `FAILED` | `AIEvaluation.status` |
| `DecisionOutcome` | `PASS`, `FAIL` | `Decision.outcome`, `DecisionOverride.previousOutcome` / `newOutcome` |
| `AuditActorType` | `USER`, `AI`, `SYSTEM` | `AuditLog.actorType` |

`CLOSED` is set by `POST /api/job-postings/:id/close`. No code currently sets `ARCHIVED`, `ABANDONED` or `SKIPPED`.

## Migrations and the Prisma client

Config is `services/backend/prisma.config.ts` (schema, migrations folder, seed command) and
`DATABASE_URL` from `services/backend/.env` (see `.env.example`). Migrations live in
`services/backend/prisma/migrations/`.

The backend `package.json` has no `migrate` or `generate` script, only `seed`. Run Prisma
directly from `services/backend`:

| Task | Command |
|---|---|
| Start Postgres + Redis | `pnpm dev:infra` (repo root) |
| Apply migrations and create a new one after editing the schema | `pnpm exec prisma migrate dev` (add `--name <change>` for a new migration) |
| Apply migrations only (CI / prod) | `pnpm exec prisma migrate deploy` |
| Regenerate the Prisma client | `pnpm exec prisma generate` |
| Seed demo data | `pnpm seed` (runs `ts-node prisma/seed.ts`) |
| Browse data | `pnpm exec prisma studio` |

In Docker the backend image runs `prisma migrate deploy` before starting
(`services/backend/Dockerfile`). The Prisma client is not generated on install;
`pnpm --filter backend lint` and `test` generate it first, and `pnpm --filter backend generate`
does it on its own (run it after changing the schema).
