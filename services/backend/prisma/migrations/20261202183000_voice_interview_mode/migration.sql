-- Voice interviews, day 2: how a job's interview may be answered, and where a
-- spoken answer records its provenance.
--
-- InterviewMode defaults to TEXT so every existing posting keeps its current
-- behaviour; CHOICE means the candidate decides per interview. Answer.metadata
-- carries { mode, durationMs, provider } for spoken answers, because the review
-- screen reads answers and the "Spoken" badge needs to be there.

-- CreateEnum
CREATE TYPE "InterviewMode" AS ENUM ('TEXT', 'VOICE', 'CHOICE');

-- AlterTable
ALTER TABLE "Answer" ADD COLUMN "metadata" JSONB;

-- AlterTable
ALTER TABLE "JobPosting" ADD COLUMN "interviewMode" "InterviewMode" NOT NULL DEFAULT 'TEXT';
