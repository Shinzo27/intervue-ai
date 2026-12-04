import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { InterviewerAgent, type InterviewerDeps } from '../interviewer/agent.js';
import { readSpokenAnswer } from '../interviewer/http.js';

/**
 * A voice answer has to reach the backend as a TRANSCRIPT with its provenance,
 * or review shows it as typed and no `answer.transcribed` audit event is
 * written. Found with a real microphone on 2026-12-04: every spoken answer
 * was stored as TEXT.
 */

describe('readSpokenAnswer', () => {
  it('is undefined for a typed turn', () => {
    assert.equal(readSpokenAnswer({ content: 'typed' }), undefined);
    assert.equal(readSpokenAnswer(undefined), undefined);
  });

  it('reads the voice marker and its provenance', () => {
    assert.deepEqual(
      readSpokenAnswer({ content: 'x', mode: 'voice', voice: { durationMs: 4210.6, provider: 'openai' } }),
      { durationMs: 4211, provider: 'openai' },
    );
  });

  it('bounds what it accepts instead of trusting it', () => {
    assert.deepEqual(
      readSpokenAnswer({ mode: 'voice', voice: { durationMs: -5, provider: '<script>' } }),
      { durationMs: null, provider: null },
    );
    assert.deepEqual(
      readSpokenAnswer({ mode: 'voice', voice: { durationMs: Number.POSITIVE_INFINITY } }),
      { durationMs: null, provider: null },
    );
    assert.deepEqual(readSpokenAnswer({ mode: 'voice' }), { durationMs: null, provider: null });
  });
});

describe('InterviewerAgent answer type', () => {
  const STOP = new Error('stop after submitAnswer');

  function agentCapturing(submitted: unknown[]) {
    const client = {
      ensureConversation: async () => undefined,
      getInterviewState: async () => ({
        interview: { id: 'interview-1', status: 'IN_PROGRESS' },
        stage: { id: 'stage-1' },
        question: { id: 'qv-1' },
        progress: {},
      }),
      appendMessage: async () => undefined,
      submitAnswer: async (_id: string, dto: unknown) => {
        submitted.push(dto);
        throw STOP;
      },
    };
    return new InterviewerAgent({ client } as unknown as InterviewerDeps);
  }

  it('submits a spoken answer as TRANSCRIPT with its provenance', async () => {
    const submitted: unknown[] = [];
    await assert.rejects(
      agentCapturing(submitted).handleCandidateMessage('interview-1', 'spoken words', 't', {
        durationMs: 4200,
        provider: 'fake',
      }),
      STOP,
    );
    assert.deepEqual(submitted, [
      {
        questionId: 'qv-1',
        content: 'spoken words',
        type: 'TRANSCRIPT',
        metadata: { mode: 'voice', durationMs: 4200, provider: 'fake' },
      },
    ]);
  });

  it('submits a typed answer as TEXT', async () => {
    const submitted: unknown[] = [];
    await assert.rejects(
      agentCapturing(submitted).handleCandidateMessage('interview-1', 'typed words', 't'),
      STOP,
    );
    assert.deepEqual(submitted, [{ questionId: 'qv-1', content: 'typed words', type: 'TEXT' }]);
  });
});
