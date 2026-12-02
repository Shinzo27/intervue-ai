/**
 * Capabilities checked by PermissionsGuard on the app's own routes.
 *
 * Managing the organization, its members and invitations is not here: those
 * are Better Auth's /api/auth/organization/* endpoints, gated by the roles in
 * auth/permissions.ts.
 */
export enum Permission {
  JOBS_CREATE = 'jobs:create',
  JOBS_UPDATE = 'jobs:update',
  JOBS_DELETE = 'jobs:delete',
  JOBS_VIEW = 'jobs:view',
  JOBS_PUBLISH = 'jobs:publish',
  JOBS_CLOSE = 'jobs:close',

  PIPELINE_CREATE = 'pipeline:create',
  PIPELINE_UPDATE = 'pipeline:update',
  PIPELINE_DELETE = 'pipeline:delete',
  PIPELINE_VIEW = 'pipeline:view',

  CANDIDATE_VIEW = 'candidate:view',

  /** Add candidates and applications, and send interview invitations. */
  CANDIDATE_INVITE = 'candidate:invite',

  /**
   * Create an interview session and drive it from the staff side (start it,
   * submit answers, write conversation messages). Candidates use their invite
   * token instead; interviewers read and evaluate but don't run interviews.
   */
  INTERVIEW_MANAGE = 'interview:manage',

  /**
   * Read an application's review aggregate: answers, scores, every AI
   * evaluation and the decision. Every role can read scores; recording the
   * first decision still needs INTERVIEW_EVALUATE.
   */
  INTERVIEW_REVIEW = 'interview:review',

  INTERVIEW_EVALUATE = 'interview:evaluate',

  /**
   * Replace a persisted hiring decision with a different outcome.
   *
   * Deliberately distinct from INTERVIEW_EVALUATE: scoring an interview and
   * overriding a hiring decision are different levels of authority, and
   * master-note §44 gives the override to "Recruiter/Admin". Holding
   * `decision:override` is what makes a human override legitimate — the AI
   * actor can never hold it (see ai-service action/permissions.ts).
   */
  DECISION_OVERRIDE = 'decision:override',

  /**
   * Read the organization's audit trail (human + AI actions). Compliance and
   * debugging surface: who did what, when, and whether it was a human or the
   * AI actor.
   */
  AUDIT_VIEW = 'audit:view',
}
