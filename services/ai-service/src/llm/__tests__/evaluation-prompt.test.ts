import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEvaluationPrompt, type EvaluationRequest } from '../provider.js';

/**
 * Spoken answers are scored from their transcript, so the evaluator is told
 * not to penalise how speech reads on the page (voice-interviews-plan.md).
 */
const base = {
  question: 'Explain SQL vs NoSQL.',
  questionType: 'MULTI_LINE',
  options: [],
  rubricCriteria: [{ id: 'rc-1', name: 'Depth', description: null, maxScore: 5 }],
  answerType: 'TEXT',
  answerContent: 'um so SQL is relational and uh NoSQL trades consistency',
} as unknown as EvaluationRequest;

describe('buildEvaluationPrompt', () => {
  it('tells the evaluator a transcript is speech and not to penalise delivery', () => {
    const prompt = buildEvaluationPrompt({ ...base, answerType: 'TRANSCRIPT' });
    assert.match(prompt, /transcript of the candidate speaking/);
    assert.match(prompt, /do not penalise filler words/);
  });

  it('keeps typed answers as plain free text', () => {
    const prompt = buildEvaluationPrompt(base);
    assert.match(prompt, /The answer is free text\./);
    assert.doesNotMatch(prompt, /transcript of the candidate speaking/);
  });

  it('keeps the MCQ instruction for multiple-choice questions', () => {
    const prompt = buildEvaluationPrompt({ ...base, questionType: 'MCQ', answerType: 'TRANSCRIPT' });
    assert.match(prompt, /restate\/justify the chosen option/);
  });
});
