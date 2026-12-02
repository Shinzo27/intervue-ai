import { ConflictException, NotFoundException } from '@nestjs/common';
import { JobPostingsService } from './job-postings.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ROLE_PERMISSIONS } from '../config/role-permission';
import { Permission } from '../auth/enums/permission.enum';
import { Role } from '../auth/enums/roles.enum';

/** `POST /job-postings/:id/close` moves a published job to CLOSED (bug #30). */
function build(job: { id: string; status: string } | null) {
  const prisma = {
    jobPosting: {
      findFirst: jest.fn(() => job),
      update: jest.fn((args: { where: { id: string }; data: object }) => ({
        id: args.where.id,
        ...args.data,
      })),
    },
  };
  return {
    service: new JobPostingsService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('JobPostingsService.close', () => {
  it('closes a published job', async () => {
    const { service, prisma } = build({ id: 'job-1', status: 'PUBLISHED' });

    await expect(service.close('org-1', 'job-1')).resolves.toMatchObject({
      status: 'CLOSED',
    });
    expect(prisma.jobPosting.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-1', organizationId: 'org-1' },
      }),
    );
  });

  it.each(['DRAFT', 'CLOSED'])('refuses a %s job with 409', async (status) => {
    const { service, prisma } = build({ id: 'job-1', status });

    await expect(service.close('org-1', 'job-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.jobPosting.update).not.toHaveBeenCalled();
  });

  it('returns 404 for a job in another organization', async () => {
    const { service } = build(null);

    await expect(service.close('org-2', 'job-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('is granted to the roles that publish jobs', () => {
    for (const role of [Role.OWNER, Role.ADMIN, Role.RECRUITER]) {
      expect(ROLE_PERMISSIONS[role]).toContain(Permission.JOBS_CLOSE);
    }
    expect(ROLE_PERMISSIONS[Role.INTERVIEWER]).not.toContain(
      Permission.JOBS_CLOSE,
    );
  });
});
