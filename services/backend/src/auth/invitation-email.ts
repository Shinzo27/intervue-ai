import type { NotificationMessage } from '../notifications/notification-transport';

/** Where teammates open the dashboard (same variable the completion emails use). */
export function dashboardUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.RECRUITER_DASHBOARD_URL ?? 'http://localhost:3002').replace(
    /\/+$/,
    '',
  );
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'an owner',
  admin: 'an admin',
  recruiter: 'a recruiter',
  interviewer: 'an interviewer',
};

/** The email Better Auth's organization plugin sends for a new invitation. */
export function invitationEmail(
  data: {
    id: string;
    email: string;
    role: string;
    organization: { name: string };
    inviter: { user: { name: string; email: string } };
  },
  baseUrl: string = dashboardUrl(),
): NotificationMessage {
  const link = `${baseUrl}/accept-invitation/${data.id}`;
  const role = ROLE_LABELS[data.role] ?? data.role;
  const inviter = data.inviter.user.name || data.inviter.user.email;

  return {
    to: data.email,
    subject: `${inviter} invited you to ${data.organization.name} on Intervue AI`,
    text: [
      `${inviter} invited you to join ${data.organization.name} on Intervue AI as ${role}.`,
      '',
      `Accept the invitation: ${link}`,
      '',
      `Sign in or create an account with ${data.email} to accept it. If you weren't expecting this, you can ignore this email.`,
    ].join('\n'),
    meta: { kind: 'organization-invitation', invitationId: data.id },
  };
}
