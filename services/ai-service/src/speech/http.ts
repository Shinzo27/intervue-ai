import type { Request, Response, Router } from 'express';
import multer from 'multer';
import {
  MAX_AUDIO_BYTES,
  SpeechProviderError,
  SpeechUnsupportedError,
  isAcceptedAudioMime,
  type SpeechProvider,
} from './provider.js';

/**
 * Speech routes for the candidate portal (voice-interviews-plan.md, day 1).
 *
 * Mounted on the interview router, after its invite-token middleware, so both
 * routes inherit the same rule as chat: the interview id is not a credential
 * and `X-Interview-Token` must belong to the interview in the path.
 *
 * Both routes also require the interview to be IN_PROGRESS — a recording cannot
 * be transcribed for an interview that was never started or is already done.
 */

/** The statuses the backend reports for an interview. */
export type InterviewStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED' | string;

/** One provider call, for spend tracking. Never the audio or the text itself. */
export interface SpeechUsage {
  kind: 'transcribe' | 'speak';
  provider: string;
  model: string;
  /** transcribe: bytes uploaded and the audio length when the provider reports it. */
  bytes?: number;
  durationMs?: number | null;
  /** speak: characters synthesised (TTS is billed per character). */
  characters?: number;
}

export interface SpeechLimits {
  /** Transcriptions per interview per window (re-records count). */
  transcribePerWindow: number;
  /** Read-alouds per interview per window (replays count). */
  speakPerWindow: number;
  windowMs: number;
}

export const DEFAULT_SPEECH_LIMITS: SpeechLimits = {
  transcribePerWindow: 30,
  speakPerWindow: 60,
  windowMs: 10 * 60 * 1000,
};

/** The plan's per-answer cap; the portal stops recording here. */
export const MAX_ANSWER_MS = 3 * 60 * 1000;
/** Slack for encoder padding and the portal's stop arriving a moment late. */
const ANSWER_GRACE_MS = 5_000;

export interface SpeechRouteDeps {
  stt: SpeechProvider;
  tts: SpeechProvider;
  /** Resolves the interview's status; reject with `{ status: 404 }` when unknown. */
  getInterviewStatus: (interviewId: string) => Promise<InterviewStatus>;
  /**
   * Called after every successful provider call so spend is tracked per
   * interview. Fire-and-forget: a failure here never fails the candidate's
   * request.
   */
  recordUsage?: (interviewId: string, usage: SpeechUsage) => Promise<void> | void;
  limits?: Partial<SpeechLimits>;
  /** Clock for the rate limiter; tests pass a fake one. */
  now?: () => number;
}

/**
 * Sliding-window counter per key. In memory, so each ai-service instance
 * counts on its own: with N replicas a candidate can make up to N times the
 * limit. Enough to stop a runaway client or a stuck replay loop; a shared
 * store (Redis) is the upgrade if the service is ever scaled out.
 */
export class WindowLimiter {
  private readonly hits = new Map<string, number[]>();

  take(key: string, max: number, windowMs: number, now: number): { ok: true } | { ok: false; retryAfterMs: number } {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      this.hits.set(key, recent);
      return { ok: false, retryAfterMs: windowMs - (now - recent[0]!) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.prune(windowMs, now);
    return { ok: true };
  }

  private prune(windowMs: number, now: number) {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= windowMs)) this.hits.delete(key);
    }
  }
}

/** The portal caps a single answer at 2000 characters; the dashboard renders the same cut. */
export const MAX_SPEAK_CHARS = 2000;

class UnsupportedAudioTypeError extends Error {
  readonly status = 415;
}

function asArrayValue(value: unknown): string {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : '';
  return typeof value === 'string' ? value : '';
}

/** Maps anything thrown by multer or a provider onto a status this API documents. */
function errorResponse(res: Response, error: unknown, fallback = 'Could not process the audio') {
  if (error instanceof SpeechUnsupportedError) {
    res.status(501).json({ ok: false, error: { message: error.message } });
    return;
  }
  if (error instanceof SpeechProviderError) {
    res.status(error.status).json({ ok: false, error: { message: error.message } });
    return;
  }
  if (error instanceof UnsupportedAudioTypeError) {
    res.status(415).json({
      ok: false,
      error: { message: 'Unsupported audio type; send webm, ogg, mp4/m4a, mp3 or wav' },
    });
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `Recording exceeds ${MAX_AUDIO_BYTES} bytes`
        : error.message;
    res.status(status).json({ ok: false, error: { message } });
    return;
  }
  const status = (error as { status?: number })?.status;
  res
    .status(typeof status === 'number' && status >= 400 && status <= 599 ? status : 502)
    .json({ ok: false, error: { message: error instanceof Error ? error.message : fallback } });
}

export function mountSpeechRoutes(router: Router, deps: SpeechRouteDeps): void {
  const limits = { ...DEFAULT_SPEECH_LIMITS, ...deps.limits };
  const now = deps.now ?? Date.now;
  const limiter = new WindowLimiter();

  /** Runs before the upload is read, so a client over its limit costs nothing. */
  const rateLimit =
    (kind: 'transcribe' | 'speak') => (req: Request, res: Response, next: () => void) => {
      const interviewId = asArrayValue(req.params.id);
      const max = kind === 'transcribe' ? limits.transcribePerWindow : limits.speakPerWindow;
      const verdict = limiter.take(`${kind}:${interviewId}`, max, limits.windowMs, now());
      if (!verdict.ok) {
        res.setHeader('Retry-After', String(Math.ceil(verdict.retryAfterMs / 1000)));
        res.status(429).json({
          ok: false,
          error: {
            message:
              kind === 'transcribe'
                ? 'Too many recordings for this interview in a short time. Wait a moment, or type your answer.'
                : 'Too many read-alouds for this interview in a short time. The question is on screen as text.',
          },
        });
        return;
      }
      next();
    };

  function record(interviewId: string, usage: SpeechUsage) {
    if (!deps.recordUsage) return;
    Promise.resolve()
      .then(() => deps.recordUsage!(interviewId, usage))
      .catch((error: unknown) => {
        console.error(
          `[speech] could not record usage for ${interviewId}:`,
          error instanceof Error ? error.message : error,
        );
      });
  }

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_AUDIO_BYTES, files: 1, fields: 4 },
    fileFilter: (_req, file, callback) => {
      if (!isAcceptedAudioMime(file.mimetype)) {
        callback(new UnsupportedAudioTypeError(`Unsupported audio type: ${file.mimetype}`));
        return;
      }
      callback(null, true);
    },
  });

  /** Shared guard: the interview must exist and still be in progress. */
  async function requireInProgress(
    interviewId: string,
    res: Response,
  ): Promise<boolean> {
    let status: InterviewStatus;
    try {
      status = await deps.getInterviewStatus(interviewId);
    } catch (error) {
      errorResponse(res, error, 'Could not read the interview');
      return false;
    }
    if (status !== 'IN_PROGRESS') {
      res.status(409).json({
        ok: false,
        error: { message: `The interview is ${status.toLowerCase().replaceAll('_', ' ')}, so audio cannot be processed` },
      });
      return false;
    }
    return true;
  }

  /**
   * Multer reports its limits and MIME rejections through a callback, not by
   * throwing, so they are translated here: without this the framework's default
   * handler answers 500 for a recording that is merely too large.
   */
  const withUpload = (req: Request, res: Response, next: () => void) => {
    upload.single('audio')(req, res, (error: unknown) => {
      if (error) {
        errorResponse(res, error, 'Could not read the recording');
        return;
      }
      next();
    });
  };

  /**
   * POST /interviews/:id/transcribe
   *
   * multipart/form-data, one `audio` part. Returns the transcript for the
   * candidate to confirm or edit; nothing is stored — the portal posts the
   * confirmed text through the normal chat turn, which records it as a
   * TRANSCRIPT answer.
   */
  router.post(
    '/interviews/:id/transcribe',
    rateLimit('transcribe'),
    withUpload,
    async (req: Request, res: Response) => {
      const interviewId = asArrayValue(req.params.id);
      if (!interviewId) {
        res.status(400).json({ ok: false, error: { message: 'interviewId is required' } });
        return;
      }

      const file = req.file;
      if (!file || file.size === 0) {
        res.status(400).json({
          ok: false,
          error: { message: 'Send the recording as a multipart field named "audio"' },
        });
        return;
      }

      if (!(await requireInProgress(interviewId, res))) return;

      try {
        const result = await deps.stt.transcribe({ data: file.buffer, mime: file.mimetype });
        // The provider was paid for this call whatever happens next.
        record(interviewId, {
          kind: 'transcribe',
          provider: result.provider,
          model: result.model,
          bytes: file.size,
          durationMs: result.durationMs,
        });
        if (result.durationMs !== null && result.durationMs > MAX_ANSWER_MS + ANSWER_GRACE_MS) {
          res.status(413).json({
            ok: false,
            error: { message: 'Answers are limited to 3 minutes. Record a shorter answer, or type it.' },
          });
          return;
        }
        res.json({
          ok: true,
          transcript: {
            text: result.text,
            durationMs: result.durationMs,
            provider: result.provider,
            model: result.model,
            mime: file.mimetype,
            bytes: file.size,
          },
        });
      } catch (error) {
        errorResponse(res, error, 'Could not transcribe the recording');
      }
    },
  );

  /**
   * POST /interviews/:id/speak
   *
   * JSON `{ text, voice? }` → audio bytes for the interviewer's question. The
   * portal plays this and keeps the text on screen as captions, so a failed
   * synthesis degrades to the existing text-only interview.
   */
  router.post('/interviews/:id/speak', rateLimit('speak'), async (req: Request, res: Response) => {
    const interviewId = asArrayValue(req.params.id);
    if (!interviewId) {
      res.status(400).json({ ok: false, error: { message: 'interviewId is required' } });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      res.status(400).json({ ok: false, error: { message: 'text is required' } });
      return;
    }
    if (text.length > MAX_SPEAK_CHARS) {
      res.status(400).json({
        ok: false,
        error: { message: `text exceeds ${MAX_SPEAK_CHARS} characters` },
      });
      return;
    }

    if (!(await requireInProgress(interviewId, res))) return;

    try {
      const result = await deps.tts.synthesize({
        text,
        voice: typeof req.body?.voice === 'string' ? req.body.voice : undefined,
      });
      record(interviewId, {
        kind: 'speak',
        provider: result.provider,
        model: result.model,
        characters: text.length,
      });
      res.status(200);
      res.setHeader('Content-Type', result.mime);
      res.setHeader('Content-Length', String(result.audio.length));
      // Audio is per-request and derived from the question; never cache it.
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Speech-Provider', result.provider);
      res.setHeader('X-Speech-Model', result.model);
      res.end(result.audio);
    } catch (error) {
      errorResponse(res, error, 'Could not synthesise speech');
    }
  });
}
