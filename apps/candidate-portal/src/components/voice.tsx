"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Spinner } from "@repo/ui/spinner";
import { Mic, MicOff, Play, RotateCcw, Square, Volume2 } from "lucide-react";

/**
 * Voice interview controls (voice-interviews-plan.md, day 3).
 *
 * Three pieces, each independently failable so an interview never blocks on
 * audio: the mic check (consent + permission + level), the record button (record
 * → transcribe → hand the text to the composer for confirmation), and the
 * listen button (the interviewer's question read aloud).
 *
 * Typing is always available. Nothing here removes the text composer; every
 * failure ends with "type this answer instead".
 */

const TOKEN_HEADER = "X-Interview-Token";
/** Browsers differ: Chrome/Firefox record webm/opus, Safari records mp4. */
const PREFERRED_MIME = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

function supportedMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_MIME.find((mime) => MediaRecorder.isTypeSupported(mime));
}

type MicState = "idle" | "requesting" | "ready" | "blocked" | "unsupported";

export function MicCheck({
  token,
  interviewId,
  onReady,
  onUseText,
}: {
  token: string;
  interviewId: string;
  onReady: () => void;
  onUseText: () => void;
}) {
  const [state, setState] = useState<MicState>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function enable() {
    if (!supportedMime()) {
      setState("unsupported");
      setError("This browser can't record audio. You can type your answers instead.");
      return;
    }
    setState("requesting");
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live input meter, so the candidate knows the mic actually works before
      // the first question — the most common failure is a muted system input.
      const context = new AudioContext();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const sample of data) peak = Math.max(peak, Math.abs(sample - 128) / 128);
        setLevel(peak);
        frameRef.current = requestAnimationFrame(tick);
      };
      tick();
      setState("ready");

      // Consent is an audit fact on the backend; recorded once per interview.
      await fetch(`/api/backend/interviews/access/${token}/voice-consent`, {
        method: "POST",
      }).catch(() => undefined);
    } catch {
      setState("blocked");
      setError("We couldn't reach your microphone.");
    }
  }

  function finish() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    onReady();
  }

  return (
    <section
      aria-labelledby="mic-check-heading"
      className="rounded-xl border border-border bg-surface p-5 shadow-sm"
    >
      <h2 id="mic-check-heading" className="flex items-center gap-2 text-base font-semibold">
        <Mic className="size-4" aria-hidden /> Answer with your voice
      </h2>
      <p className="mt-1 text-sm text-muted-fg">
        Your answers are transcribed so the hiring team can read them. The audio itself isn&apos;t
        stored. You can type any answer instead, and switch at any time.
      </p>

      {error && (
        <Alert variant="danger" title={error} className="mt-4">
          {state === "blocked" && (
            <p className="mt-1 text-sm">
              Allow microphone access in your browser&apos;s site settings and reload, or type your
              answers instead.
            </p>
          )}
        </Alert>
      )}

      {state === "ready" ? (
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-sm font-medium">Say a few words to check the level</p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-75 ease-out motion-reduce:transition-none"
                style={{ width: `${Math.min(100, Math.round(level * 140))}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-subtle-fg" role="status" aria-live="polite">
              {level > 0.04 ? "We can hear you." : "Waiting for sound…"}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={finish}>
              <Mic /> Sounds good — start
            </Button>
            <Button variant="ghost" onClick={() => { finish(); onUseText(); }}>
              Type instead
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            onClick={enable}
            loading={state === "requesting"}
            disabled={state === "requesting"}
          >
            <Mic /> Turn on microphone
          </Button>
          <Button variant="ghost" onClick={onUseText} aria-label={`Type my answers instead of speaking`}>
            Type instead
          </Button>
          <span className="text-xs text-subtle-fg">For {interviewId ? "this interview" : ""} only</span>
        </div>
      )}
    </section>
  );
}

type RecordState = "idle" | "recording" | "transcribing";

/** Matches the ai-service cap (MAX_ANSWER_MS): recording stops on its own here. */
const MAX_ANSWER_SECONDS = 180;
/** From here the timer warns that the limit is close. */
const WARN_AT_SECONDS = 150;

/** Where a transcript came from, so the answer can be stored as spoken. */
export interface SpokenInfo {
  durationMs: number | null;
  provider: string | null;
}

export function RecordButton({
  token,
  interviewId,
  disabled,
  onTranscript,
}: {
  token: string;
  interviewId: string;
  disabled?: boolean;
  onTranscript: (text: string, spoken: SpokenInfo) => void;
}) {
  const [state, setState] = useState<RecordState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const start = useCallback(async () => {
    const mime = supportedMime();
    if (!mime) {
      setError("This browser can't record audio — type your answer instead.");
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      const startedAt = performance.now();
      recorder.onstop = async () => {
        const recordedMs = Math.round(performance.now() - startedAt);
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 512) {
          // A tap that produced no audio is the most common recording failure;
          // say so instead of leaving an empty composer.
          setState("idle");
          setSeconds(0);
          setError(
            "That recording was too short to transcribe — speak for a moment longer, or type your answer.",
          );
          return;
        }
        setState("transcribing");
        try {
          const form = new FormData();
          form.append("audio", blob, mime.includes("mp4") ? "answer.m4a" : "answer.webm");
          const res = await fetch(`/api/interview/${interviewId}/voice/transcribe`, {
            method: "POST",
            headers: { [TOKEN_HEADER]: token },
            body: form,
          });
          const body = (await res.json()) as {
            ok?: boolean;
            transcript?: { text: string; durationMs: number | null; provider: string };
            error?: { message: string };
          };
          if (!res.ok || !body.transcript?.text) {
            throw new Error(body.error?.message ?? `Transcription failed (${res.status})`);
          }
          onTranscript(body.transcript.text, {
            // The provider's duration when it reports one, else the recording's own length.
            durationMs: body.transcript.durationMs ?? recordedMs,
            provider: body.transcript.provider ?? null,
          });
        } catch (e) {
          setError(
            e instanceof Error
              ? `${e.message} — type this answer instead; nothing was lost.`
              : "Transcription failed — type this answer instead.",
          );
        } finally {
          setState("idle");
          setSeconds(0);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setState("recording");
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("We couldn't reach your microphone — type your answer instead.");
      setState("idle");
    }
  }, [interviewId, onTranscript, token]);

  // Space toggles recording, but only when the text composer isn't focused
  // (typing a space must never start a recording).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "INPUT" ||
        target?.isContentEditable;
      if (typing || disabled) return;
      event.preventDefault();
      if (state === "recording") stop();
      else if (state === "idle") void start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, start, state, stop]);

  // Stop at the limit rather than let the server refuse a long recording.
  useEffect(() => {
    if (state === "recording" && seconds >= MAX_ANSWER_SECONDS) stop();
  }, [seconds, state, stop]);

  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const nearLimit = state === "recording" && seconds >= WARN_AT_SECONDS;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {state === "recording" ? (
          <Button ref={buttonRef} variant="destructive" onClick={stop} aria-label="Stop recording">
            <Square /> Stop · {mmss}
          </Button>
        ) : (
          <Button
            ref={buttonRef}
            variant="secondary"
            onClick={start}
            disabled={disabled || state === "transcribing"}
            aria-label="Record your answer"
          >
            {state === "transcribing" ? <Spinner /> : <Mic />}
            {state === "transcribing" ? "Transcribing…" : "Speak"}
          </Button>
        )}
        <span className="text-xs text-subtle-fg">
          {nearLimit
            ? `Recording stops at 3:00 — ${MAX_ANSWER_SECONDS - seconds}s left`
            : state === "recording"
            ? "Recording — press Space or Stop when you're done"
            : state === "transcribing"
              ? "Turning your answer into text"
              : "Press Space to record, or type below"}
        </span>
      </div>
      {error && <Alert variant="danger" title={error} />}
    </div>
  );
}

/**
 * Reads the interviewer's question aloud. `autoplay` is attempted for a new
 * question; browsers may refuse without a gesture, in which case the button is
 * the way in — hence it is always rendered.
 */
export function ListenButton({
  token,
  interviewId,
  text,
  autoplay = false,
}: {
  token: string;
  interviewId: string;
  text: string;
  autoplay?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playedFor = useRef<string | null>(null);

  const play = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/interview/${interviewId}/voice/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [TOKEN_HEADER]: token },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: { message: string } };
        throw new Error(body.error?.message ?? `Speech unavailable (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
      setPlaying(true);
    } catch (e) {
      // An autoplay refusal is the browser's policy, not a failure: the Listen
      // button is right there and the question is on screen as text.
      const name = (e as { name?: string })?.name;
      if (name !== "NotAllowedError") {
        setError(e instanceof Error ? e.message : "Speech unavailable");
      }
    } finally {
      setLoading(false);
    }
  }, [interviewId, text, token]);

  useEffect(() => {
    if (!autoplay || playedFor.current === text) return;
    playedFor.current = text;
    void play().catch(() => undefined);
  }, [autoplay, play, text]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  return (
    <div className="mt-2 flex items-center gap-2">
      <Button
        variant="ghost"
        onClick={() => void play()}
        disabled={loading}
        aria-label={playing ? "Replay the question" : "Read the question aloud"}
      >
        {loading ? <Spinner /> : playing ? <RotateCcw /> : <Volume2 />}
        {playing ? "Replay" : loading ? "Preparing…" : "Listen"}
      </Button>
      {playing && <span className="text-xs text-subtle-fg">…or read the text</span>}
      {error && <span className="text-xs text-warning">{error}</span>}
    </div>
  );
}

export function MicOffHint() {
  return (
    <p className="flex items-center gap-1.5 text-xs text-subtle-fg">
      <MicOff className="size-3.5" aria-hidden /> Typing is always available.
    </p>
  );
}

export function ListenIcon() {
  return <Play className="size-3.5" aria-hidden />;
}
