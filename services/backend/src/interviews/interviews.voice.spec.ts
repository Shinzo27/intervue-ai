import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { InterviewsService } from './interviews.service';
import { PrismaService } from '../prisma/prisma.service';
import { InterviewNotificationsService } from '../queue/interview-notifications.service';

/**
 * Day 2 of the voice plan: a job's interview mode reaches the candidate, a
 * spoken answer is stored as TRANSCRIPT with its provenance, and the candidate's
 * consent is an audit row that is written once.
 */

describe('InterviewsService — voice', () => {
  let service: InterviewsService;

  const prisma = {
    interviewSession: { findFirst: jest.fn(), findUnique: jest.fn() },
    questionVersion: { findUnique: jest.fn(), findFirst: jest.fn() },
    answer: { findFirst: jest.fn(), create: jest.fn() },
    application: {
      findFirst: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    auditLog: { findFirst: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  };

  const notifications = { interviewCompleted: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InterviewsService,
        { provide: PrismaService, useValue: prisma },
        { provide: InterviewNotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get<InterviewsService>(InterviewsService);
  });

  describe('accessInterview', () => {
    const application = (interviewMode: 'TEXT' | 'VOICE' | 'CHOICE') => ({
      id: 'app1',
      candidate: { firstName: 'Ada', lastName: 'Lovelace' },
      jobPosting: {
        title: 'Backend Developer',
        interviewMode,
        pipelineVersion: { stages: [] },
      },
    });

    it("exposes the job's interview mode to the portal", async () => {
      prisma.application.findFirst.mockResolvedValue(application('VOICE'));
      prisma.interviewSession.findUnique.mockResolvedValue({
        id: 'int1',
        status: 'IN_PROGRESS',
        currentStage: null,
      });

      const result = await service.accessInterview('token');

      expect(result.job).toEqual({
        title: 'Backend Developer',
        interviewMode: 'VOICE',
      });
    });
  });

  describe('submitAnswer', () => {
    const interview = {
      id: 'int1',
      applicationId: 'app1',
      status: 'IN_PROGRESS',
      currentStage: { id: 'stage1', pipelineStageVersionId: 'psv1' },
    };
    const question = {
      id: 'q1',
      order: 1,
      type: 'MULTI_LINE',
      pipelineStageVersionId: 'psv1',
    };

    beforeEach(() => {
      prisma.interviewSession.findFirst.mockResolvedValue(interview);
      prisma.questionVersion.findUnique.mockResolvedValue(question);
      // Stops the progression at "next question in this stage", which keeps the
      // assertion focused on how the answer row was written.
      prisma.questionVersion.findFirst.mockResolvedValue({
        id: 'q2',
        order: 2,
      });
      prisma.answer.findFirst.mockResolvedValue(null);
      prisma.answer.create.mockImplementation(
        ({ data }: { data: unknown }) => data,
      );
      prisma.application.update.mockResolvedValue({});
      prisma.interviewSession.findUnique.mockResolvedValue({
        id: 'int1',
        application: { organizationId: 'org1' },
      });
      // The transaction callback runs against the same mocked client.
      prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
        fn(prisma),
      );
    });

    it('stores a typed answer as TEXT', async () => {
      await service.submitAnswer(
        'int1',
        { questionId: 'q1', content: 'typed reply' },
        'org1',
      );

      expect(prisma.answer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'TEXT',
            content: 'typed reply',
          }),
        }),
      );
    });

    it('stores a confirmed transcript as TRANSCRIPT with its provenance', async () => {
      await service.submitAnswer(
        'int1',
        {
          questionId: 'q1',
          content: 'spoken reply, confirmed',
          type: 'TRANSCRIPT',
          metadata: { mode: 'voice', durationMs: 4200, provider: 'fake' },
        },
        'org1',
      );

      expect(prisma.answer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'TRANSCRIPT',
            content: 'spoken reply, confirmed',
            metadata: { mode: 'voice', durationMs: 4200, provider: 'fake' },
          }),
        }),
      );
    });
  });

  describe('recordVoiceConsent', () => {
    const interview = {
      id: 'int1',
      status: 'IN_PROGRESS',
      applicationId: 'app1',
      application: { id: 'app1', candidateId: 'cand1', organizationId: 'org1' },
    };

    it('writes one audit row naming the candidate', async () => {
      prisma.interviewSession.findFirst.mockResolvedValue(interview);
      prisma.auditLog.findFirst.mockResolvedValue(null);
      prisma.auditLog.create.mockResolvedValue({
        id: 'audit1',
        createdAt: new Date('2026-12-02T10:00:00Z'),
      });

      const result = await service.recordVoiceConsent('int1', 'org1');

      expect(result.recorded).toBe(true);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'interview.voice_consent_given',
            entityType: 'InterviewSession',
            entityId: 'int1',
            actorType: 'SYSTEM',
            actorId: 'cand1',
            metadata: expect.objectContaining({ audioStored: false }),
          }),
        }),
      );
    });

    it('is idempotent — a second visit is not a second consent', async () => {
      prisma.interviewSession.findFirst.mockResolvedValue(interview);
      prisma.auditLog.findFirst.mockResolvedValue({
        id: 'audit1',
        createdAt: new Date('2026-12-02T10:00:00Z'),
      });

      const result = await service.recordVoiceConsent('int1', 'org1');

      expect(result.recorded).toBe(false);
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('refuses consent for an interview that is not running', async () => {
      prisma.interviewSession.findFirst.mockResolvedValue({
        ...interview,
        status: 'COMPLETED',
      });

      await expect(
        service.recordVoiceConsent('int1', 'org1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses an interview in another organization', async () => {
      prisma.interviewSession.findFirst.mockResolvedValue(null);

      await expect(
        service.recordVoiceConsent('int1', 'org2'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
