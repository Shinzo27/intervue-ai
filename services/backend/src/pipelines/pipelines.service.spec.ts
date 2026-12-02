import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PipelinesService } from './pipelines.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PipelinesService', () => {
  let service: PipelinesService;
  const prisma = {
    pipeline: {
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PipelinesService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<PipelinesService>(PipelinesService);
  });

  describe('remove', () => {
    const pipeline = (versions: number, jobPostings: number) => ({
      id: 'p1',
      organizationId: 'org1',
      _count: { versions, jobPostings },
    });

    it('deletes a pipeline that was never published or used by a job', async () => {
      prisma.pipeline.findFirst.mockResolvedValue(pipeline(0, 0));

      await expect(service.remove('org1', 'p1')).resolves.toEqual({
        message: 'Pipeline deleted successfully',
      });
      expect(prisma.pipeline.delete).toHaveBeenCalledWith({
        where: { id: 'p1' },
      });
    });

    it('refuses to delete a pipeline with published versions', async () => {
      prisma.pipeline.findFirst.mockResolvedValue(pipeline(1, 0));

      await expect(service.remove('org1', 'p1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.pipeline.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete a pipeline a job is attached to', async () => {
      prisma.pipeline.findFirst.mockResolvedValue(pipeline(0, 2));

      await expect(service.remove('org1', 'p1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.pipeline.delete).not.toHaveBeenCalled();
    });

    it('returns 404 for a pipeline in another organization', async () => {
      prisma.pipeline.findFirst.mockResolvedValue(null);

      await expect(service.remove('org2', 'p1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
