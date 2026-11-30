/** Public base URL of the candidate portal (used to build interview links). */
export const CANDIDATE_PORTAL_URL =
  process.env.NEXT_PUBLIC_CANDIDATE_PORTAL_URL ?? "http://localhost:3003";

export function interviewLink(inviteToken: string): string {
  return `${CANDIDATE_PORTAL_URL}/interview/${inviteToken}`;
}

/** Where an invited teammate accepts (the same link the invitation email carries). */
export function invitationLink(invitationId: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/accept-invitation/${invitationId}`;
}
