import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import type { InterviewerAgent } from '../interviewer/agent.js';
import {
  createInterviewRouter,
  type CandidateTokenVerifier,
} from '../interviewer/http.js';

/**
 * The interviewer routes must not trust the interview id in the path: the
 * caller proves access with the candidate's invite token (bug #26).
 */

const TOKENS: Record<string, string> = {
  'token-a': 'interview-a',
  'token-b': 'interview-b',
};

const verify: CandidateTokenVerifier = async (token) => {
  if (token === 'token-backend-down') {
    throw Object.assign(new Error('Backend request failed'), { status: 0 });
  }
  const interviewId = TOKENS[token];
  if (!interviewId) {
    throw Object.assign(new Error('Invalid candidate token'), { status: 401 });
  }
  return { interviewId };
};

const calls: string[] = [];
const agent = {
  start: async (interviewId: string) => {
    calls.push(`start:${interviewId}`);
    return { reply: 'Hello' };
  },
  handleCandidateMessage: async (interviewId: string) => {
    calls.push(`chat:${interviewId}`);
    return { reply: 'Next question' };
  },
} as unknown as InterviewerAgent;

let server: Server;
let base: string;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use(createInterviewRouter(agent, verify));
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

function post(path: string, token?: string) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Interview-Token': token } : {}),
    },
    body: JSON.stringify({ content: 'My answer' }),
  });
}

describe('interviewer routes require the candidate token', () => {
  for (const path of ['start', 'chat', 'chat/stream']) {
    it(`${path}: 401 without a token, and the agent never runs`, async () => {
      calls.length = 0;
      const res = await post(`/interviews/interview-a/${path}`);
      assert.equal(res.status, 401);
      assert.deepEqual(calls, []);
    });

    it(`${path}: 403 with another interview's token`, async () => {
      calls.length = 0;
      const res = await post(`/interviews/interview-a/${path}`, 'token-b');
      assert.equal(res.status, 403);
      assert.deepEqual(calls, []);
    });
  }

  it('401 for a token the backend refuses', async () => {
    const res = await post('/interviews/interview-a/chat', 'expired');
    assert.equal(res.status, 401);
  });

  it('502 when the token cannot be checked', async () => {
    const res = await post('/interviews/interview-a/chat', 'token-backend-down');
    assert.equal(res.status, 502);
  });

  it('runs the turn for the interview the token belongs to', async () => {
    calls.length = 0;
    const started = await post('/interviews/interview-a/start', 'token-a');
    assert.equal(started.status, 200);
    const chatted = await post('/interviews/interview-a/chat', 'token-a');
    assert.equal(chatted.status, 200);
    assert.deepEqual(calls, ['start:interview-a', 'chat:interview-a']);
  });
});
