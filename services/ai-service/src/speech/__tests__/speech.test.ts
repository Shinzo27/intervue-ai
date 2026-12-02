import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import type { InterviewerAgent } from '../../ai/interviewer/agent.js';
import { createInterviewRouter } from '../../ai/interviewer/http.js';
import { buildSpeechProviders } from '../factory.js';
import {
  MAX_AUDIO_BYTES,
  SpeechProviderError,
  SpeechUnsupportedError,
  buildWavTone,
  createFakeSpeechProvider,
  isAcceptedAudioMime,
  type SpeechProvider,
} from '../provider.js';

/**
 * Voice day 1: the speech providers and the two speech routes.
 *
 * The routes are exercised through the same invite-token middleware as chat,
 * so these tests double as the check that audio can never be decoded for an
 * interview the caller's token does not own.
 */

const TOKENS: Record<string, string> = {
  'token-a': 'interview-a',
  'token-b': 'interview-b',
};

const STATUSES: Record<string, string> = {
  'interview-a': 'IN_PROGRESS',
  'interview-b': 'IN_PROGRESS',
  'interview-done': 'COMPLETED',
};

const verify = async (token: string) => {
  const interviewId = TOKENS[token];
  if (!interviewId) {
    throw Object.assign(new Error('Invalid candidate token'), { status: 401 });
  }
  return { interviewId };
};

const agent = {
  start: async () => ({ reply: 'Hello' }),
  handleCandidateMessage: async () => ({ reply: 'Next question' }),
} as unknown as InterviewerAgent;

let server: Server;
let base: string;
let stt: SpeechProvider;
let tts: SpeechProvider;

function listen(speech?: Parameters<typeof createInterviewRouter>[2]): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(createInterviewRouter(agent, verify, speech));
  server = app.listen(0);
  return new Promise((resolve) => server.once('listening', resolve));
}

before(async () => {
  stt = createFakeSpeechProvider();
  tts = createFakeSpeechProvider();
  await listen({
    stt,
    tts,
    getInterviewStatus: async (interviewId) => STATUSES[interviewId] ?? 'NOT_STARTED',
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

function audioForm(bytes: Uint8Array, type = 'audio/webm;codecs=opus'): FormData {
  const form = new FormData();
  form.append('audio', new Blob([bytes], { type }), 'answer.webm');
  return form;
}

async function transcribe(
  interviewId: string,
  body: FormData | string,
  token?: string,
  contentType?: string,
) {
  return fetch(`${base}/interviews/${interviewId}/transcribe`, {
    method: 'POST',
    headers: {
      ...(token ? { 'X-Interview-Token': token } : {}),
      ...(contentType ? { 'Content-Type': contentType } : {}),
    },
    body,
  });
}

async function speak(interviewId: string, payload: unknown, token?: string) {
  return fetch(`${base}/interviews/${interviewId}/speak`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Interview-Token': token } : {}),
    },
    body: JSON.stringify(payload),
  });
}

describe('fake speech provider', () => {
  it('transcribes deterministically, without a key', async () => {
    const audio = Buffer.alloc(4096, 7);
    const first = await stt.transcribe({ data: audio, mime: 'audio/webm' });
    const second = await stt.transcribe({ data: audio, mime: 'audio/webm' });

    assert.equal(first.text, second.text);
    assert.ok(first.text.length > 20);
    assert.equal(first.provider, 'fake');
    assert.equal(first.model, 'fake-transcriber');
    assert.equal(typeof first.durationMs, 'number');
  });

  it('refuses an empty recording', async () => {
    await assert.rejects(
      () => stt.transcribe({ data: Buffer.alloc(0), mime: 'audio/webm' }),
      (error: unknown) => error instanceof SpeechProviderError && error.status === 400,
    );
  });

  it('synthesises a WAV a browser can play', async () => {
    const result = await tts.synthesize({ text: 'Explain the difference between SQL and NoSQL.' });
    const audio = result.audio;

    assert.equal(result.mime, 'audio/wav');
    assert.ok(audio.length > 44);
    assert.equal(audio.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(audio.subarray(8, 12).toString('ascii'), 'WAVE');
    assert.equal(audio.readUInt16LE(20), 1, 'PCM');
    assert.equal(audio.readUInt16LE(22), 1, 'mono');
    assert.equal(audio.readUInt32LE(24), 16_000, 'sample rate');
    assert.equal(audio.readUInt16LE(34), 16, 'bits per sample');
    assert.equal(audio.readUInt32LE(40), audio.length - 44, 'data chunk length');
  });

  it('produces the same audio for the same text, and more for a longer one', async () => {
    const short = await tts.synthesize({ text: 'One question.' });
    const shortAgain = await tts.synthesize({ text: 'One question.' });
    const long = await tts.synthesize({
      text: 'A much longer question that keeps going so the clip has to be longer than the first one by a clear margin.',
    });

    assert.deepEqual(short.audio, shortAgain.audio);
    assert.ok(long.audio.length > short.audio.length);
  });

  it('refuses to speak nothing', async () => {
    await assert.rejects(
      () => tts.synthesize({ text: '   ' }),
      (error: unknown) => error instanceof SpeechProviderError && error.status === 400,
    );
  });

  it('rejects a non-audio MIME type', () => {
    assert.equal(isAcceptedAudioMime('audio/webm;codecs=opus'), true);
    assert.equal(isAcceptedAudioMime('AUDIO/MP4'), true);
    assert.equal(isAcceptedAudioMime('text/plain'), false);
    assert.equal(isAcceptedAudioMime('application/json'), false);
  });

  it('builds a WAV with the requested duration', () => {
    const wav = buildWavTone({ seconds: 2, sampleRate: 16_000 });
    assert.equal(wav.length, 44 + 2 * 16_000 * 2);
  });
});

describe('speech provider factory', () => {
  it('defaults to the offline fake providers', () => {
    const providers = buildSpeechProviders({ STT_PROVIDER: 'fake', TTS_PROVIDER: 'fake' });
    assert.equal(providers.stt.name, 'fake');
    assert.equal(providers.tts.name, 'fake');
  });

  it('fails at construction when a key is promoted but missing', () => {
    assert.throws(
      () => buildSpeechProviders({ STT_PROVIDER: 'groq', TTS_PROVIDER: 'fake' }),
      /GROQ_API_KEY is required/,
    );
    assert.throws(
      () => buildSpeechProviders({ STT_PROVIDER: 'fake', TTS_PROVIDER: 'openai' }),
      /OPENAI_API_KEY is required/,
    );
  });

  it('builds a groq transcriber that refuses to speak', async () => {
    const providers = buildSpeechProviders({
      STT_PROVIDER: 'groq',
      TTS_PROVIDER: 'fake',
      GROQ_API_KEY: 'gsk_test_key_that_is_long_enough_to_pass',
    });
    assert.equal(providers.stt.name, 'groq');
    await assert.rejects(
      () => providers.stt.synthesize({ text: 'anything' }),
      (error: unknown) => error instanceof SpeechUnsupportedError && error.status === 501,
    );
    assert.equal(providers.tts.name, 'fake');
  });
});

describe('POST /interviews/:id/transcribe', () => {
  it('needs the candidate token, and never decodes audio without it', async () => {
    const res = await transcribe('interview-a', audioForm(Buffer.alloc(1024, 1)));
    assert.equal(res.status, 401);
  });

  it("refuses another interview's token", async () => {
    const res = await transcribe('interview-a', audioForm(Buffer.alloc(1024, 1)), 'token-b');
    assert.equal(res.status, 403);
  });

  it('returns the transcript for the interview the token owns', async () => {
    const res = await transcribe('interview-a', audioForm(Buffer.alloc(2048, 3)), 'token-a');
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      transcript: { text: string; provider: string; mime: string; bytes: number };
    };
    assert.equal(body.ok, true);
    assert.ok(body.transcript.text.length > 20);
    assert.equal(body.transcript.provider, 'fake');
    // busboy hands the part's MIME type without parameters
    assert.ok(body.transcript.mime.startsWith('audio/webm'));
    assert.equal(body.transcript.bytes, 2048);
  });

  it('rejects a non-audio part with 415', async () => {
    const res = await transcribe(
      'interview-a',
      audioForm(new TextEncoder().encode('not audio'), 'text/plain'),
      'token-a',
    );
    assert.equal(res.status, 415);
  });

  it('rejects a recording over the size cap with 413', async () => {
    const res = await transcribe(
      'interview-a',
      audioForm(new Uint8Array(MAX_AUDIO_BYTES + 1024)),
      'token-a',
    );
    assert.equal(res.status, 413);
  });

  it('answers 400 when no audio part is sent', async () => {
    const res = await transcribe('interview-a', new FormData(), 'token-a');
    assert.equal(res.status, 400);
  });

  it('refuses audio for an interview that is no longer running', async () => {
    const res = await transcribe('interview-done', audioForm(Buffer.alloc(1024, 1)), 'token-a');
    // The token belongs to another interview, so 403 comes first — that is the
    // point: the token check must not become an existence oracle.
    assert.equal(res.status, 403);
  });
});

describe('POST /interviews/:id/speak', () => {
  it('needs the candidate token', async () => {
    const res = await speak('interview-a', { text: 'Hello' });
    assert.equal(res.status, 401);
  });

  it('returns playable audio', async () => {
    const res = await speak('interview-a', { text: 'Explain the difference between SQL and NoSQL.' }, 'token-a');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'audio/wav');
    assert.equal(res.headers.get('x-speech-provider'), 'fake');
    const audio = Buffer.from(await res.arrayBuffer());
    assert.equal(audio.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.ok(audio.length > 44);
  });

  it('rejects empty text', async () => {
    const res = await speak('interview-a', { text: '   ' }, 'token-a');
    assert.equal(res.status, 400);
  });

  it('rejects text over the cap', async () => {
    const res = await speak('interview-a', { text: 'x'.repeat(2001) }, 'token-a');
    assert.equal(res.status, 400);
  });
});

describe('speech routes when the interview is not running', () => {
  let ownServer: Server;
  let ownBase: string;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use(
      createInterviewRouter(agent, async () => ({ interviewId: 'interview-done' }), {
        stt,
        tts,
        getInterviewStatus: async () => 'COMPLETED',
      }),
    );
    ownServer = app.listen(0);
    await new Promise((resolve) => ownServer.once('listening', resolve));
    ownBase = `http://127.0.0.1:${(ownServer.address() as AddressInfo).port}`;
  });

  after(() => {
    ownServer.close();
  });

  it('409 on transcribe', async () => {
    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(1024)], { type: 'audio/webm' }), 'a.webm');
    const res = await fetch(`${ownBase}/interviews/interview-done/transcribe`, {
      method: 'POST',
      headers: { 'X-Interview-Token': 'token-done' },
      body: form,
    });
    assert.equal(res.status, 409);
  });

  it('409 on speak', async () => {
    const res = await fetch(`${ownBase}/interviews/interview-done/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Interview-Token': 'token-done' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(res.status, 409);
  });
});

describe('speech routes when the provider fails', () => {
  let ownServer: Server;
  let ownBase: string;

  const failing: SpeechProvider = {
    name: 'failing',
    sttModel: 'failing',
    ttsModel: null,
    async transcribe() {
      throw new SpeechProviderError('upstream is down', 502);
    },
    async synthesize() {
      throw new SpeechProviderError('rate limited', 429);
    },
  };

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use(
      createInterviewRouter(agent, async () => ({ interviewId: 'interview-a' }), {
        stt: failing,
        tts: failing,
        getInterviewStatus: async () => 'IN_PROGRESS',
      }),
    );
    ownServer = app.listen(0);
    await new Promise((resolve) => ownServer.once('listening', resolve));
    ownBase = `http://127.0.0.1:${(ownServer.address() as AddressInfo).port}`;
  });

  after(() => {
    ownServer.close();
  });

  it('502 with the provider message on transcribe', async () => {
    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(512)], { type: 'audio/webm' }), 'a.webm');
    const res = await fetch(`${ownBase}/interviews/interview-a/transcribe`, {
      method: 'POST',
      headers: { 'X-Interview-Token': 'token-a' },
      body: form,
    });
    assert.equal(res.status, 502);
    const body = (await res.json()) as { error: { message: string } };
    assert.match(body.error.message, /upstream is down/);
  });

  it('passes a provider rate limit through as 429 on speak', async () => {
    const res = await fetch(`${ownBase}/interviews/interview-a/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Interview-Token': 'token-a' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(res.status, 429);
  });
});
