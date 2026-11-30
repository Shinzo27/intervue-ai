import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

const statement = {
  ...defaultStatements,
} as const;

export const ac = createAccessControl(statement);

export const owner = ac.newRole({
  ...defaultStatements,
});

// These roles gate Better Auth's own /api/auth/organization/* endpoints and
// must match the app matrix in config/role-permission.ts: only owners manage
// the organization itself (organization:manage), owners and admins manage
// members and invitations (members:manage), and nobody else does either.

export const admin = ac.newRole({
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
});

export const recruiter = ac.newRole({});

export const interviewer = ac.newRole({});
