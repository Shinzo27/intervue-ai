import { InterviewsService } from './interviews.service';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Staff-submitted answers record what kind of answer they are: the chosen
 * option for a multiple-choice question, text otherwise (bug #30: OPTION was
 * never set). The transaction is cut short after the answer is created; the
 * type it was created with is what this spec checks.
 */
const STOP = new Error('stop after answer.create');

function build(questionType: 'MCQ' | 'SINGLE_LINE' | 'MULTI_LINE') {
  const create = jest.fn(() => {
    throw STOP;
  });

  const prisma = {
    interviewSession: {
      findFirst: jest.fn(() => ({
        id: 'interview-1',
        status: 'IN_PROGRESS',
        currentStage: { id: 'stage-1', pipelineStageVersionId: 'psv-1' },
      })),
    },
    questionVersion: {
      findUnique: jest.fn(() => ({
        id: 'qv-1',
        type: questionType,
        pipelineStageVersionId: 'psv-1',
      })),
    },
    answer: { findFirst: jest.fn(() => null) },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) =>
      fn({ answer: { create } }),
    ),
  };

  const service = new InterviewsService(
    prisma as unknown as PrismaService,
    {} as ConstructorParameters<typeof InterviewsService>[1],
  );

  return { service, create };
}

describe('InterviewsService.submitAnswer answer type', () => {
  it.each([
    ['MCQ', 'OPTION'],
    ['SINGLE_LINE', 'TEXT'],
    ['MULTI_LINE', 'TEXT'],
  ] as const)('stores a %s answer as %s', async (questionType, expected) => {
    const { service, create } = build(questionType);

    await expect(
      service.submitAnswer(
        'interview-1',
        { questionId: 'qv-1', content: 'B' },
        'org-1',
      ),
    ).rejects.toBe(STOP);

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: expected }),
    });
  });
});
