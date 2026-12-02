export const ROLES = [
  { value: "owner", label: "Owner", description: "Everything, including the organization itself" },
  { value: "admin", label: "Admin", description: "Manages members, publishes, reviews and decides" },
  { value: "recruiter", label: "Recruiter", description: "Runs jobs and pipelines, invites candidates, decides" },
  { value: "interviewer", label: "Interviewer", description: "Reviews and evaluates interviews" },
] as const;

export type Role = (typeof ROLES)[number]["value"];

export function roleLabel(role: string): string {
  return ROLES.find((r) => r.value === role)?.label ?? role;
}

/** Mirrors config/role-permission.ts in the backend (see docs/walkthrough.md section 2). */
export const PERMISSION_MATRIX: { capability: string; roles: Role[] }[] = [
  { capability: "Manage the organization", roles: ["owner"] },
  { capability: "Manage members", roles: ["owner", "admin"] },
  { capability: "Create, edit, publish and close jobs", roles: ["owner", "admin", "recruiter"] },
  { capability: "Delete jobs and pipelines", roles: ["owner", "admin"] },
  { capability: "Build pipelines", roles: ["owner", "admin", "recruiter"] },
  { capability: "View pipelines and candidates", roles: ["owner", "admin", "recruiter", "interviewer"] },
  { capability: "Invite candidates and run interviews", roles: ["owner", "admin", "recruiter"] },
  { capability: "Open the review screen (scores and AI evaluations)", roles: ["owner", "admin", "recruiter", "interviewer"] },
  { capability: "Record the first decision", roles: ["owner", "admin", "recruiter", "interviewer"] },
  { capability: "Override decisions", roles: ["owner", "admin", "recruiter"] },
  { capability: "View the audit trail", roles: ["owner", "admin", "recruiter"] },
];

export function canManageMembers(role: string | undefined): boolean {
  return role === "owner" || role === "admin";
}

/** `interview:evaluate`: records the first pass/fail decision. */
export function canRecordDecision(role: string | undefined): boolean {
  return role === "owner" || role === "admin" || role === "recruiter" || role === "interviewer";
}

/** `decision:override`: replaces a recorded decision. */
export function canOverrideDecision(role: string | undefined): boolean {
  return role === "owner" || role === "admin" || role === "recruiter";
}
