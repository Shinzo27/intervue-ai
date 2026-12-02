/**
 * Every staff route must declare the capability it needs. A route with no
 * `@RequirePermissions` passes the guard for any member, which is how
 * interviewers could invite candidates and submit answers (bug #25).
 *
 * The auth modules are mocked because the real ones pull in better-auth's ESM
 * build, which this Jest project does not transform.
 */
jest.mock('./guards/permission.guard', () => ({
  PermissionsGuard: class PermissionsGuard {},
}));

jest.mock('./utils/session', () => ({
  getAuthContext: jest.fn(),
}));

import { PATH_METADATA } from '@nestjs/common/constants';
import { ApplicationController } from '../application/application.controller';
import { CandidateController } from '../candidate/candidate.controller';
import { InterviewsController } from '../interviews/interviews.controller';
import { ROLE_PERMISSIONS } from '../config/role-permission';
import { PermissionsGuard } from './guards/permission.guard';
import { PERMISSIONS_KEY } from './decorators/permissions.decorator';
import { Permission } from './enums/permission.enum';
import { Role } from './enums/roles.enum';

const GUARDS_METADATA = '__guards__';

type Controller = { prototype: object; name: string };

/** Route handlers of a controller: methods that carry a route path. */
function routes(controller: Controller): [string, object][] {
  return Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .map(
      (name) =>
        [
          name,
          (
            Object.getOwnPropertyDescriptor(controller.prototype, name) as {
              value: object;
            }
          ).value,
        ] as [string, object],
    )
    .filter(([, handler]) => Reflect.hasMetadata(PATH_METADATA, handler));
}

function guardsOf(target: object): unknown[] {
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[]) ?? [];
}

describe.each([
  ApplicationController,
  CandidateController,
  InterviewsController,
] as Controller[])('%p route permissions', (controller) => {
  it.each(routes(controller))('%s declares a permission', (_name, handler) => {
    const permissions = Reflect.getMetadata(PERMISSIONS_KEY, handler) as
      | Permission[]
      | undefined;

    expect(permissions?.length).toBeGreaterThan(0);
  });

  it.each(routes(controller))('%s runs PermissionsGuard', (_name, handler) => {
    expect([
      ...guardsOf(controller as unknown as object),
      ...guardsOf(handler),
    ]).toContain(PermissionsGuard);
  });
});

describe('interviewer role', () => {
  it('cannot invite candidates or run interviews', () => {
    const interviewer = ROLE_PERMISSIONS[Role.INTERVIEWER];

    expect(interviewer).not.toContain(Permission.CANDIDATE_INVITE);
    expect(interviewer).not.toContain(Permission.INTERVIEW_MANAGE);
  });

  it.each([Role.OWNER, Role.ADMIN, Role.RECRUITER])(
    '%s can invite candidates and run interviews',
    (role) => {
      expect(ROLE_PERMISSIONS[role]).toEqual(
        expect.arrayContaining([
          Permission.CANDIDATE_INVITE,
          Permission.INTERVIEW_MANAGE,
        ]),
      );
    },
  );
});

describe('hiring decisions', () => {
  it('every role can record the first decision', () => {
    for (const role of Object.values(Role)) {
      expect(ROLE_PERMISSIONS[role]).toContain(Permission.INTERVIEW_EVALUATE);
    }
  });

  it('only owners, admins and recruiters can override one', () => {
    expect(ROLE_PERMISSIONS[Role.RECRUITER]).toContain(
      Permission.DECISION_OVERRIDE,
    );
    expect(ROLE_PERMISSIONS[Role.INTERVIEWER]).not.toContain(
      Permission.DECISION_OVERRIDE,
    );
  });
});
