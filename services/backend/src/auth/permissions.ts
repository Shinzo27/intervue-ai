import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

const statement = {
  ...defaultStatements,
} as const;

export const ac = createAccessControl(statement);

export const owner = ac.newRole({
  ...defaultStatements,
});

// These roles gate Better Auth's own /api/auth/organization/* endpoints, the
// only place organization and member management happens: only owners manage
// the organization itself, owners and admins manage members and invitations,
// and nobody else does either. The app's other capabilities are in
// config/role-permission.ts.

export const admin = ac.newRole({
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
});

export const recruiter = ac.newRole({});

export const interviewer = ac.newRole({});
