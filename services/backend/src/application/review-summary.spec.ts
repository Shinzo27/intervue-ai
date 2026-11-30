import { summarizeReview } from './application.service';

const answer = (
  questionVersionId: string,
  ...runs: [string, number | null][]
) => ({
  questionVersionId,
  evaluations: runs.map(([status, score]) => ({ status, score })),
});

describe('summarizeReview (applications list review flags)', () => {
  const scores = [
    { questionVersionId: 'q1', maxScore: 10 },
    { questionVersionId: 'q2', maxScore: 10 },
  ];

  it('flags an answer whose two models disagree by more than 20 points', () => {
    const summary = summarizeReview(null, scores, {
      answers: [
        answer('q1', ['COMPLETED', 9], ['COMPLETED', 4]),
        answer('q2', ['COMPLETED', 7], ['COMPLETED', 6]),
      ],
    });
    expect(summary).toEqual({
      flaggedAnswers: 1,
      needsHumanReview: true,
      decision: null,
    });
  });

  it('flags an answer where every model run failed, but not one still pending', () => {
    const summary = summarizeReview(null, scores, {
      answers: [
        answer('q1', ['FAILED', null], ['FAILED', null]),
        answer('q2', ['PENDING', null]),
      ],
    });
    expect(summary.flaggedAnswers).toBe(1);
  });

  it('reports the decision and whether it was overridden', () => {
    const summary = summarizeReview(
      { outcome: 'PASS', _count: { overrides: 1 } },
      [],
      null,
    );
    expect(summary).toEqual({
      flaggedAnswers: 0,
      needsHumanReview: false,
      decision: { outcome: 'PASS', overridden: true },
    });
  });
});
