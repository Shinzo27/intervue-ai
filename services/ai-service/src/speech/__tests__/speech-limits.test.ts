import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import type { InterviewerAgent } from '../../ai/interviewer/agent.js';
import { createInterviewRouter } from '../../ai/interviewer/http.js';
import { createFakeSpeechProvider, type SpeechProvider } from '../provider.js';
import { MAX_ANSWER_MS, WindowLimiter, type SpeechRouteDeps, type SpeechUsage } from '../http.js';

/**
 * Voice day 4: per-interview rate limits, the 3-minute answer cap and spend
 * logging on the speech routes.
 */

const verify = async (token: string) => {
  const interviewId = ({ 'token-a': 'interview-a', 'token-b': 'interview-b' } as Record<string, string>)[token];
  if (!interviewId) throw Object.assign(new Error('Invalid candidate token'), { status: 401 });
  return { interviewId };
};
const agent = {} as InterviewerAgent;

let server: Server | undefined;

async function start(deps: Partial<SpeechRouteDeps>) {
  const app = express();
  app.use(express.json());
  app.use(
    createInterviewRouter(agent, verify, {
      stt: createFakeSpeechProvider(),
      tts: createFakeSpeechProvider(),
      getInterviewStatus: async () => 'IN_PROGRESS',
      ...deps,
    }),
  );
  server = app.listen(0);
  await new Promise((resolve) => server!.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(() => {
  server?.close();
  server = undefined;
});

function transcribe(base: string, interviewId = 'interview-a', token = 'token-a') {
  const form = new FormData();
  form.append('audio', new Blob([new Uint8Array(4096).fill(7)], { type: 'audio/webm' }), 'a.webm');
  return fetch(`${base}/interviews/${interviewId}/transcribe`, {
    method: 'POST',
    headers: { 'X-Interview-Token': token },
    body: form,
  });
}

function speak(base: string, text = 'Tell me about a project.') {
  return fetch(`${base}/interviews/interview-a/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Interview-Token': 'token-a' },
    body: JSON.stringify({ text }),
  });
}

describe('WindowLimiter', () => {
  it('allows max hits per window, then reports when the oldest expires', () => {
    const limiter = new WindowLimiter();
    assert.deepEqual(limiter.take('k', 2, 1000, 0), { ok: true });
    assert.deepEqual(limiter.take('k', 2, 1000, 100), { ok: true });
    assert.deepEqual(limiter.take('k', 2, 1000, 200), { ok: false, retryAfterMs: 800 });
    assert.deepEqual(limiter.take('k', 2, 1000, 1000), { ok: true });
  });
});

describe('speech rate limits', () => {
  it('answers 429 with Retry-After once an interview uses its transcriptions', async () => {
    let clock = 0;
    const base = await start({ limits: { transcribePerWindow: 2, windowMs: 60_000 }, now: () => clock });

    assert.equal((await transcribe(base)).status, 200);
    assert.equal((await transcribe(base)).status, 200);
    const limited = await transcribe(base);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '60');

    clock = 60_000;
    assert.equal((await transcribe(base)).status, 200, 'the window slides');
  });

  it('counts each interview separately', async () => {
    const base = await start({ limits: { transcribePerWindow: 1 } });
    assert.equal((await transcribe(base, 'interview-a', 'token-a')).status, 200);
    assert.equal((await transcribe(base, 'interview-a', 'token-a')).status, 429);
    assert.equal((await transcribe(base, 'interview-b', 'token-b')).status, 200);
  });

  it('limits read-alouds separately from recordings', async () => {
    const base = await start({ limits: { speakPerWindow: 1, transcribePerWindow: 5 } });
    assert.equal((await speak(base)).status, 200);
    assert.equal((await speak(base)).status, 429);
    assert.equal((await transcribe(base)).status, 200);
  });
});

describe('3-minute answer cap', () => {
  function sttReporting(durationMs: number): SpeechProvider {
    const fake = createFakeSpeechProvider();
    return {
      ...fake,
      transcribe: async (req) => ({ ...(await fake.transcribe(req)), durationMs }),
    };
  }

  it('refuses a transcript longer than 3 minutes with 413', async () => {
    const base = await start({ stt: sttReporting(MAX_ANSWER_MS + 30_000) });
    assert.equal((await transcribe(base)).status, 413);
  });

  it('accepts an answer right at the limit', async () => {
    const base = await start({ stt: sttReporting(MAX_ANSWER_MS) });
    assert.equal((await transcribe(base)).status, 200);
  });
});

describe('speech usage', () => {
  it('records one entry per provider call, without the audio or text', async () => {
    const usage: [string, SpeechUsage][] = [];
    const base = await start({ recordUsage: (id, u) => void usage.push([id, u]) });

    await transcribe(base);
    await speak(base, 'Twelve chars');
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(usage.length, 2);
    assert.equal(usage[0]![0], 'interview-a');
    assert.equal(usage[0]![1].kind, 'transcribe');
    assert.equal(usage[0]![1].bytes, 4096);
    assert.equal(usage[1]![1].kind, 'speak');
    assert.equal(usage[1]![1].characters, 12);
    assert.ok(!('text' in usage[1]![1]));
  });

  it('never fails the request when recording usage fails', async () => {
    const base = await start({
      recordUsage: async () => {
        throw new Error('backend down');
      },
    });
    assert.equal((await transcribe(base)).status, 200);
    assert.equal((await speak(base)).status, 200);
  });

  it('is not recorded for a refused request', async () => {
    const usage: SpeechUsage[] = [];
    const base = await start({ limits: { transcribePerWindow: 0 }, recordUsage: (_i, u) => void usage.push(u) });
    assert.equal((await transcribe(base)).status, 429);
    assert.equal(usage.length, 0);
  });
});
