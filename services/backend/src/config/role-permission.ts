import { Permission } from '../auth/enums/permission.enum';
import { Role } from '../auth/enums/roles.enum';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  [Role.OWNER]: [
    Permission.JOBS_CREATE,
    Permission.JOBS_UPDATE,
    Permission.JOBS_DELETE,
    Permission.JOBS_PUBLISH,
    Permission.JOBS_CLOSE,
    Permission.JOBS_VIEW,

    Permission.PIPELINE_CREATE,
    Permission.PIPELINE_UPDATE,
    Permission.PIPELINE_DELETE,
    Permission.PIPELINE_VIEW,

    Permission.CANDIDATE_VIEW,
    Permission.CANDIDATE_INVITE,
    Permission.INTERVIEW_MANAGE,

    Permission.INTERVIEW_REVIEW,
    Permission.INTERVIEW_EVALUATE,

    Permission.DECISION_OVERRIDE,

    // Compliance surface: who (human or AI) did what in this organization.
    Permission.AUDIT_VIEW,
  ],

  [Role.ADMIN]: [
    Permission.JOBS_CREATE,
    Permission.JOBS_UPDATE,
    Permission.JOBS_DELETE,
    Permission.JOBS_PUBLISH,
    Permission.JOBS_CLOSE,
    Permission.JOBS_VIEW,

    Permission.PIPELINE_CREATE,
    Permission.PIPELINE_UPDATE,
    Permission.PIPELINE_DELETE,
    Permission.PIPELINE_VIEW,

    Permission.CANDIDATE_VIEW,
    Permission.CANDIDATE_INVITE,
    Permission.INTERVIEW_MANAGE,

    Permission.INTERVIEW_REVIEW,
    Permission.INTERVIEW_EVALUATE,

    Permission.DECISION_OVERRIDE,
    Permission.AUDIT_VIEW,
  ],

  [Role.RECRUITER]: [
    Permission.JOBS_CREATE,
    Permission.JOBS_UPDATE,
    Permission.JOBS_PUBLISH,
    Permission.JOBS_CLOSE,
    Permission.JOBS_VIEW,

    Permission.PIPELINE_CREATE,
    Permission.PIPELINE_UPDATE,
    Permission.PIPELINE_VIEW,

    Permission.CANDIDATE_VIEW,
    Permission.CANDIDATE_INVITE,
    Permission.INTERVIEW_MANAGE,

    // Recruiters own the hiring decision (§44): they read the scores behind
    // it, record the first decision, and may override one.
    Permission.INTERVIEW_REVIEW,
    Permission.INTERVIEW_EVALUATE,
    Permission.DECISION_OVERRIDE,

    Permission.AUDIT_VIEW,
  ],

  [Role.INTERVIEWER]: [
    Permission.PIPELINE_VIEW,

    Permission.CANDIDATE_VIEW,

    Permission.INTERVIEW_REVIEW,
    Permission.INTERVIEW_EVALUATE,
  ],
};
