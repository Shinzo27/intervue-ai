import { randomUUID } from 'node:crypto';
import express, { type Request, type Response, type Router } from 'express';
import type { InterviewerAgent, SpokenAnswer } from './agent.js';
import { mountSpeechRoutes, type SpeechRouteDeps } from '../../speech/http.js';

/**
 * Candidate-facing HTTP surface for the conversational interviewer
 * (master-note §39 §5.3).
 *
 * NOT the MCP transport: the candidate portal talks to this, so it is mounted
 * as a small Express router alongside the Streamable HTTP MCP endpoint, under
 * its own path and before the MCP bearer guard.
 *
 * The interview id in the path is not a credential. Every request carries the
 * candidate's invite token in `X-Interview-Token`; the backend resolves it
 * (rejecting unknown and expired tokens) and the request is refused
 * unless the token's interview is the one in the path.
 */

export const INTERVIEW_TOKEN_HEADER = 'x-interview-token';

/** Resolves an invite token to its interview; throws `{ status: 401 }` when refused. */
export type CandidateTokenVerifier = (
  token: string,
) => Promise<{ interviewId: string | null }>;

/** SSE frames. `type` lets the portal render progress without parsing text. */
type StreamEvent =
  | { type: 'start'; interviewId: string }
  | { type: 'token'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; result: unknown }
  | { type: 'error'; message: string };

/**
 * Reads the voice marker on a chat turn: `{ mode: "voice", voice: { durationMs,
 * provider } }`. Anything else is a typed answer. The values only label the
 * answer for review, so they are bounded rather than trusted.
 */
export function readSpokenAnswer(body: unknown): SpokenAnswer | undefined {
  const b = body as { mode?: unknown; voice?: { durationMs?: unknown; provider?: unknown } } | undefined;
  if (b?.mode !== 'voice') return undefined;
  const d = b.voice?.durationMs;
  const p = b.voice?.provider;
  return {
    durationMs:
      typeof d === 'number' && Number.isFinite(d) && d >= 0 && d <= 60 * 60 * 1000
        ? Math.round(d)
        : null,
    provider: typeof p === 'string' && /^[a-z0-9._-]{1,40}$/i.test(p) ? p : null,
  };
}

export function createInterviewRouter(
  agent: InterviewerAgent,
  verifyToken: CandidateTokenVerifier,
  speech?: SpeechRouteDeps,
): Router {
  const router = express.Router();

  /**
   * Checks the invite token before any handler runs. Mismatched and missing
   * tokens answer the same way regardless of whether the interview exists, so
   * the route can't be used to probe for interview ids.
   */
  router.use('/interviews/:id', async (req: Request, res: Response, next) => {
    const raw = req.headers[INTERVIEW_TOKEN_HEADER];
    const token = (Array.isArray(raw) ? raw[0] : raw)?.trim();

    if (!token) {
      res.status(401).json({ ok: false, error: { message: 'Interview token required' } });
      return;
    }

    try {
      const { interviewId } = await verifyToken(token);
      if (!interviewId || interviewId !== req.params.id) {
        res.status(403).json({
          ok: false,
          error: { message: 'This token does not grant access to this interview' },
        });
        return;
      }
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status === 401 || status === 403) {
        res.status(401).json({
          ok: false,
          error: { message: error instanceof Error ? error.message : 'Invalid interview token' },
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error: { message: 'Could not verify the interview token' },
      });
      return;
    }

    next();
  });

  // Voice routes (plan day 1) share the token rule above: they are mounted
  // after it, so a mismatched token is refused before any audio is decoded.
  if (speech) {
    mountSpeechRoutes(router, speech);
  }

  /**
   * POST /interviews/:id/start — opening turn. Idempotent: on an interview
   * that already has a conversation, the agent re-asks the current question
   * rather than restarting, so a page reload never loses progress.
   */
  router.post('/interviews/:id/start', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const interviewId = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!interviewId) {
      res.status(400).json({ ok: false, error: 'interviewId is required' });
      return;
    }

    try {
      const result = await agent.start(interviewId, randomUUID());
      res.json({ ok: true, traceId: randomUUID(), result });
    } catch (error) {
      const candidate = (error as { status?: number })?.status;
      const status =
        typeof candidate === 'number' && candidate >= 400 && candidate <= 599
          ? candidate
          : 502;
      res.status(status).json({
        ok: false,
        error: {
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  });

  /**
   * POST /interviews/:id/chat — non-streaming turn. Simplest contract for the
   * portal and the one the e2e suite exercises.
   */
  router.post('/interviews/:id/chat', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const interviewId = Array.isArray(rawId) ? rawId[0] : rawId;
    const content = typeof req.body?.content === 'string' ? req.body.content : '';

    if (!interviewId) {
      res.status(400).json({ ok: false, error: 'interviewId is required' });
      return;
    }
    if (!content.trim()) {
      res.status(400).json({ ok: false, error: 'content is required' });
      return;
    }

    try {
      const result = await agent.handleCandidateMessage(
        interviewId,
        content.trim(),
        randomUUID(),
        readSpokenAnswer(req.body),
      );
      res.json({ ok: true, traceId: randomUUID(), result });
    } catch (error) {
      // BackendError.status is 0 for transport failures (no HTTP response
      // reached us) and Express rejects anything outside 100-999. Only trust a
      // real HTTP status; otherwise surface it as 502 Bad Gateway.
      const candidate = (error as { status?: number })?.status;
      const status =
        typeof candidate === 'number' && candidate >= 400 && candidate <= 599
          ? candidate
          : 502;
      res.status(status).json({
        ok: false,
        error: {
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  });

  /**
   * POST /interviews/:id/chat/stream — SSE turn.
   *
   * Frames: `start` → `delta`* → `done`. The agent currently produces its reply
   * in one call, so `delta` may arrive as a single chunk; the event contract is
   * what the portal renders against, and the shape stays valid when token-level
   * streaming is enabled on the provider later.
   */
  router.post('/interviews/:id/chat/stream', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const interviewId = Array.isArray(rawId) ? rawId[0] : rawId;
    const content = typeof req.body?.content === 'string' ? req.body.content : '';

    if (!interviewId || !content.trim()) {
      res.status(400).json({ ok: false, error: 'interviewId and content are required' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event: StreamEvent) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      send({ type: 'start', interviewId });
      const result = await agent.handleCandidateMessage(
        interviewId,
        content.trim(),
        randomUUID(),
        readSpokenAnswer(req.body),
      );
      send({ type: 'delta', text: result.reply });
      send({ type: 'done', result });
    } catch (error) {
      send({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      res.end();
    }
  });

  return router;
}