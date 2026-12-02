import { createHash } from 'node:crypto';

/**
 * Speech contracts for the voice interview (voice-interviews-plan.md, day 1).
 *
 * Two capabilities, deliberately separate because they do not have the same
 * providers: speech-to-text (transcribe a recorded answer) and text-to-speech
 * (read the interviewer's question aloud). `groq` can transcribe but not
 * speak, so an adapter is allowed to implement one side and refuse the other.
 *
 * The fake provider is not a stub that throws: it produces a real WAV that a
 * browser can play and a plausible transcript, so the whole portal works
 * offline and every test is deterministic without an API key.
 */

/** Server-side cap from the plan (day-1 transport limit; duration/rate limits land on day 4). */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/**
 * Browsers send `audio/webm;codecs=opus` on Chrome, `audio/mp4` on Safari and
 * `audio/ogg` on Firefox, so the parameter has to be stripped before matching
 * and the original value kept for the provider.
 */
export const ACCEPTED_AUDIO_MIME = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
] as const;

export function normalizeMime(mime: string): string {
  return mime.split(';')[0]!.trim().toLowerCase();
}

export function isAcceptedAudioMime(mime: string): boolean {
  return (ACCEPTED_AUDIO_MIME as readonly string[]).includes(normalizeMime(mime));
}

export interface TranscriptionRequest {
  data: Buffer;
  /** The recorded MIME type, parameters included — providers receive it verbatim. */
  mime: string;
}

export interface TranscriptionResult {
  text: string;
  provider: string;
  model: string;
  /** Null when the provider does not report it; the portal shows a timer instead. */
  durationMs: number | null;
}

export interface SynthesisRequest {
  text: string;
  voice?: string;
}

export interface SynthesisResult {
  audio: Buffer;
  mime: string;
  provider: string;
  model: string;
}

/** Thrown when a provider is configured for a capability it does not have. */
export class SpeechUnsupportedError extends Error {
  readonly status = 501;
}

/**
 * A provider or transport failure. `status` is an HTTP status the route can
 * answer with: 502 by default (an upstream failed), 429 when a provider rate
 * limits us.
 */
export class SpeechProviderError extends Error {
  constructor(
    message: string,
    readonly status: number = 502,
  ) {
    super(message);
  }
}

export interface SpeechProvider {
  readonly name: string;
  readonly sttModel: string | null;
  readonly ttsModel: string | null;
  transcribe(request: TranscriptionRequest): Promise<TranscriptionResult>;
  synthesize(request: SynthesisRequest): Promise<SynthesisResult>;
}

/**
 * Deterministic offline transcripts. Keyed by a hash of the audio bytes so the
 * same recording always transcribes to the same answer — a portal demo that
 * returned random text would be impossible to reason about.
 */
const FAKE_TRANSCRIPTS = [
  'I would start by clarifying the requirements, then shape the schema so the hot paths are indexed and writes stay idempotent under retries.',
  'In my last project I built an order-processing service on Node.js and PostgreSQL with a BullMQ queue and an outbox table, which kept delivery reliable at around two thousand requests per second.',
  'The trade-off is consistency against availability: I would keep the relational store for the transactional path and add a search index for the read-heavy queries.',
];

function hashBytes(data: Buffer): number {
  let h = 5381;
  for (let i = 0; i < data.length; i++) {
    h = (h * 33) ^ data[i]!;
  }
  return Math.abs(h >>> 0);
}

function hashText(text: string): number {
  return hashBytes(Buffer.from(text, 'utf8'));
}

/**
 * 16-bit PCM mono WAV. Written by hand rather than adding an audio dependency:
 * the only thing the fake provider needs is bytes a browser will play.
 */
export function buildWavTone(options: {
  seconds: number;
  sampleRate?: number;
  frequency?: number;
}): Buffer {
  const sampleRate = options.sampleRate ?? 16_000;
  const frequency = options.frequency ?? 220;
  const seconds = Math.max(0.2, Math.min(30, options.seconds));
  const sampleCount = Math.round(sampleRate * seconds);
  const dataBytes = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);

  const fadeSamples = Math.round(sampleRate * 0.02);
  for (let i = 0; i < sampleCount; i++) {
    // Fade in and out so the clip does not click, and pulse per 0.3s so it
    // reads as speech-like cadence rather than a held tone.
    const fadeIn = Math.min(1, i / fadeSamples);
    const fadeOut = Math.min(1, (sampleCount - i) / fadeSamples);
    const envelope = Math.min(fadeIn, fadeOut) * 0.2;
    const pulse = Math.sin((i / sampleRate) * Math.PI * 2 * 2) > -0.2 ? 1 : 0.25;
    const sample = Math.sin((i / sampleRate) * Math.PI * 2 * frequency) * envelope * pulse;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}

/** Offline provider: deterministic transcript, playable WAV. No API key. */
export function createFakeSpeechProvider(): SpeechProvider {
  return {
    name: 'fake',
    sttModel: 'fake-transcriber',
    ttsModel: 'fake-speaker',

    async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
      if (request.data.length === 0) {
        throw new SpeechProviderError('The recording was empty', 400);
      }
      const hash = hashBytes(request.data);
      const text = FAKE_TRANSCRIPTS[hash % FAKE_TRANSCRIPTS.length]!;
      // webm/opus at the recorder's default bitrate is ~16 kB per second; good
      // enough for a fake, and it keeps the number proportional to the clip.
      const durationMs = Math.max(250, Math.round((request.data.length / 16_000) * 1000));
      return { text, provider: 'fake', model: 'fake-transcriber', durationMs };
    },

    async synthesize(request: SynthesisRequest): Promise<SynthesisResult> {
      const words = request.text.trim().split(/\s+/).filter(Boolean).length;
      if (words === 0) {
        throw new SpeechProviderError('Nothing to speak', 400);
      }
      const frequency = 180 + (hashText(request.text) % 80);
      const audio = buildWavTone({
        seconds: Math.min(8, Math.max(0.6, words * 0.28)),
        frequency,
      });
      return { audio, mime: 'audio/wav', provider: 'fake', model: 'fake-speaker' };
    },
  };
}
