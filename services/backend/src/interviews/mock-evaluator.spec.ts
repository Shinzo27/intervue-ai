import { ConflictException } from '@nestjs/common';
import { InterviewsService } from './interviews.service';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * `POST /interviews/:id/answers/:answerId/evaluate` runs the built-in
 * length-based `mock-evaluator-v1`. Scores are unique per application and
 * question, and the ai-service writes the real score, so the mock must refuse
 * a scored question instead of failing on the unique index or overwriting it
 * (bug #27).
 */

const answer = {
  id: 'answer-1',
  content: 'A reasonably detailed answer about databases and transactions.',
  questionVersionId: 'qv-1',
  questionVersion: {
    rubricCriteria: [{ id: 'rc-1', name: 'Depth', maxScore: 5 }],
  },
  interviewSession: { id: 'interview-1', applicationId: 'app-1' },
};

function build(existingScore: { id: string } | null) {
  const tx = {
    aIEvaluation: {
      create: jest.fn(() => ({ id: 'eval-1' })),
      update: jest.fn((args: { data: object }) => ({
        id: 'eval-1',
        ...args.data,
      })),
    },
    score: { create: jest.fn(() => ({ id: 'score-1' })) },
    criterionScore: { createMany: jest.fn() },
  };

  const prisma = {
    answer: { findFirst: jest.fn(() => answer) },
    aIEvaluation: { findFirst: jest.fn(() => null) },
    score: { findUnique: jest.fn(() => existingScore) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };

  const service = new InterviewsService(
    prisma as unknown as PrismaService,
    {} as ConstructorParameters<typeof InterviewsService>[1],
  );

  return { service, prisma, tx };
}

describe('InterviewsService.evaluateAnswer (mock evaluator)', () => {
  it('refuses with 409 when the question already has a score', async () => {
    const { service, prisma, tx } = build({ id: 'score-from-ai' });

    await expect(
      service.evaluateAnswer('interview-1', 'answer-1', 'org-1'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.score.findUnique).toHaveBeenCalledWith({
      where: {
        applicationId_questionVersionId: {
          applicationId: 'app-1',
          questionVersionId: 'qv-1',
        },
      },
      select: { id: true },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.score.create).not.toHaveBeenCalled();
  });

  it('scores an unscored question and labels the evaluation as the mock', async () => {
    const { service, tx } = build(null);

    await service.evaluateAnswer('interview-1', 'answer-1', 'org-1');

    expect(tx.aIEvaluation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ model: 'mock-evaluator-v1' }),
      }),
    );
    expect(tx.score.create).toHaveBeenCalledTimes(1);
  });
});
