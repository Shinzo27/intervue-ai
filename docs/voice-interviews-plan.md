# Voice interviews: plan

_Status (2026-12-04): **all 4 days done**; Firefox and Safari not yet tested, Lighthouse not yet run (checklist in [status.md](status.md#checks-still-to-run))._ Voice interviews ship in the
**Screening + Voice** plan. This document is the plan they were built from, with what each day delivered.

## What we're building

A candidate opens the same interview link and can **talk instead of type**. The AI interviewer reads each
question aloud; the candidate answers by speaking; their answer is transcribed, shown back for a quick
check, and then goes through exactly the same scoring, decision and audit flow as a typed answer.

Recruiters choose per job whether interviews are **text only**, **voice**, or **candidate's choice**.
On the review screen, voice answers show their transcript, marked as spoken.

### Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Real-time speech-to-speech, or turn-based? | **Turn-based** for v1: record answer → transcribe → existing text pipeline → speak the reply. | Reuses the interviewer agent, scoring, decisions and audit unchanged. Real-time voice (OpenAI Realtime over WebRTC) is a v2 upgrade on the same UI. |
| Which speech providers? | Transcription: OpenAI (`gpt-4o-mini-transcribe`) or Groq (`whisper-large-v3-turbo`). Speech: OpenAI TTS (`gpt-4o-mini-tts`). A `fake` provider for tests and offline demos. | Both keys are already configured for the LLM; same provider-registry pattern as `services/ai-service/src/llm`. |
| Do we store the audio? | **No, transcripts only** in v1. Audio is streamed to the provider and discarded. | There is no object storage yet (see walkthrough "Known gaps"), and not keeping candidate voice recordings is the simpler privacy position. Recording storage is a v2 option behind consent. |
| How is a spoken answer scored? | As text, from the transcript, saved as `AnswerType.TRANSCRIPT` (already in the schema). The scoring prompt is told it's a transcript, so filler words and disfluencies aren't penalised. | Fair to speakers; no new scoring model. |
| Can the candidate fall back to typing? | **Always**, on every question. | Accessibility (deaf/hard-of-hearing candidates, speech differences), broken mics, noisy rooms. |
| MCQ questions? | Stay tap-to-choose, with the question read aloud. | Transcribing "the second one" adds error for no gain. |

## Architecture

```
candidate-portal                       ai-service                         backend
  mic (MediaRecorder, webm/opus)
     │  POST /api/interview/:id/voice/transcribe  (same-origin proxy)
     └──────────────────────────────► /interviews/:id/transcribe ──► STT provider
                                         returns { text, durationMs }
  candidate confirms / edits text
     │  existing chat/stream turn, with { mode: "voice" }
     └──────────────────────────────► interviewer agent (unchanged) ───► answers saved as TRANSCRIPT
  reply text ◄──────────────────────── SSE (unchanged)
     │  POST /api/interview/:id/voice/speak { text }
     └──────────────────────────────► /interviews/:id/speak ──────► TTS provider
  <audio> plays the reply ◄────────── audio/mpeg stream
```

- **Auth** is the candidate invite token, exactly as for chat; the speech routes check that the interview is in progress.
- **Limits:** max 3 minutes and 10 MB per answer; per-interview rate limit on transcribe/speak; spend logged on the interview like LLM usage.
- **Failure:** if transcription or speech fails, the portal says so and drops to typing for that turn. The interview never blocks on audio.

## Work by area

### Backend (`services/backend`)
1. `JobPosting.interviewMode` enum `TEXT | VOICE | CHOICE`, default `TEXT` (migration).
2. Accept `TRANSCRIPT` answers on the candidate answer route; store `{ mode: "voice", durationMs, provider }` in `Message.metadata`.
3. Audit events: `interview.voice_consent_given`, `answer.transcribed` (provider and duration, never the audio).
4. Expose `interviewMode` on the candidate's interview payload and in the job create/update DTOs.

### AI service (`services/ai-service`)
1. `src/speech/`: `SpeechProvider` interface (`transcribe(audio, mime)`, `synthesize(text, voice)`), with `openai`, `groq` (transcribe only) and `fake` adapters; env `STT_PROVIDER`, `TTS_PROVIDER`, `TTS_VOICE`.
2. HTTP routes `POST /interviews/:id/transcribe` (multipart) and `POST /interviews/:id/speak` (streams `audio/mpeg`).
3. Scoring prompt: add "this answer is a speech transcript" when `type === TRANSCRIPT`.
4. Tests: fake-provider round trip, size/duration limits, provider failure → typed fallback.

### Candidate portal (`apps/candidate-portal`)
1. **Before the interview:** a mic check screen with a consent line ("Your answers are transcribed; audio isn't stored"), a live input-level meter, and "Use text instead".
2. **Each question:** the interviewer's message plays aloud (with a replay button; the text stays on screen as captions); a large record button with timer, waveform and stop; then the transcript appears in the composer to confirm, edit or re-record.
3. States: listening, transcribing (spinner), speaking, mic blocked (instructions per browser), offline.
4. Keyboard: Space toggles recording when the composer isn't focused; everything also reachable by Tab. Respects `prefers-reduced-motion` for the waveform.
5. Same-origin proxy routes `api/interview/[id]/voice/{transcribe,speak}`, like the existing chat proxy.

### HR dashboard (`apps/hr-dashboard`)
1. Job form: "Interview mode" radio (Text / Voice / Candidate's choice) with a one-line explanation each.
2. Review screen: a "Spoken" badge on transcript answers and the answer duration; transcript tab marks voice turns.
3. Job list and detail show the mode.

### Marketing (`apps/marketing`)
Keep the **Screening + Voice** plan, but its copy must match what ships: "turn-based voice interviews with
transcripts; candidates can always type". Until it ships, voice is marked "Coming soon".

## Day 1 — done (2026-12-02)

`services/ai-service/src/speech/`:

- `provider.ts` — `SpeechProvider` contract (`transcribe`, `synthesize`), the MIME allowlist and the
  offline `fake` adapter: a **deterministic transcript** keyed by a hash of the audio, and a hand-written
  **16-bit PCM WAV** tone (no audio dependency). Text that cannot be spoken and empty recordings are
  refused with a 400 rather than silently producing nothing.
- `openai-speech-provider.ts` — `gpt-4o-mini-transcribe` + `gpt-4o-mini-tts`; `groq-speech-provider.ts`
  — `whisper-large-v3-turbo` transcription only, and `synthesize` refuses with 501 instead of pretending.
- `factory.ts` — `STT_PROVIDER` (`fake|openai|groq`), `TTS_PROVIDER` (`fake|openai`), `TTS_VOICE`, plus
  per-provider model overrides. A provider that needs a key and has none fails **at boot**
  (`config/env.ts:assertSpeechConfig`), not on a candidate's first answer.
- `http.ts` — mounted on the interview router *after* its invite-token middleware, so both routes inherit
  the chat rule (`X-Interview-Token` must belong to the interview in the path) and additionally require
  the interview to be `IN_PROGRESS`:
  - `POST /interviews/:id/transcribe` — multipart field `audio`, 10 MB cap, MIME allowlist.
    `401` no/unknown token, `403` wrong interview's token, `409` not in progress, `413` too large,
    `415` not audio, `422`-free JSON `{ ok, transcript: { text, durationMs, provider, model, mime, bytes } }`.
  - `POST /interviews/:id/speak` — `{ text, voice? }` → audio bytes with `Content-Type`,
    `Content-Length`, `Cache-Control: no-store` and `X-Speech-Provider`/`X-Speech-Model`. 2000-character
    cap; a provider rate limit passes through as `429`, an unsupported capability as `501`.

**Verified on the live stack** (fake provider, no keys): a real 2.5 s webm/opus file (`ffmpeg`, 14,781
bytes) posted to `/transcribe` returned a transcript with `bytes: 14781`; `/speak` returned
`audio/wav`, 71,724 bytes, which `ffprobe` decodes as `pcm_s16le, mono, 16 kHz, 2.24 s`. No token → 401,
unknown token → 401, a text file → 415. Tests: 25 new cases, ai-service suite **102/102** (was 77).

Deliberate additions to the plan: one dependency (`multer`, for multipart), and the size/MIME/in-progress
guards landed here rather than on day 4, because a route that decodes audio with no ceiling is the kind of
thing that should never exist for a day. Duration caps, per-interview rate limits and spend logging stay
on day 4, where the plan puts them.

## Day 2 — done (2026-12-02)

- **Schema, migration 14** (`20261202183000_voice_interview_mode`): `InterviewMode` (`TEXT | VOICE |
  CHOICE`) on `JobPosting`, default `TEXT` so every existing posting keeps its behaviour; and
  `Answer.metadata` (JSONB) for spoken provenance.
- **Contract:** `interviewMode` on job create/update (validated enum), returned by the job endpoints,
  and on the candidate payload (`job.interviewMode`) so the portal can choose mic check, the
  "your choice" prompt, or text-only before the first question.
- **Transcript answers:** the internal answer DTO takes `type` (`TEXT | TRANSCRIPT`) and `metadata`, and
  `submitAnswer` persists them. Before this, every answer was rewritten to `TRANSCRIPT` after the fact,
  which made the review screen call a typed answer "spoken" — that blanket rewrite is gone.
- **Audit:** `interview.voice_consent_given` (`POST /interviews/access/:token/voice-consent`, idempotent:
  a second visit is not a second consent, and `409` unless the interview is in progress) and
  `answer.transcribed` (written when a `TRANSCRIPT` answer lands, carrying provider and duration, never
  the audio).
- **Dashboard:** interview-mode radio in the new-job dialog, a mode column in the job list, a badge on
  the job page, and a "Spoken · 12s · openai" line on transcript answers in the review screen.

Deviation from this plan, recorded: the provenance lives on `Answer.metadata` rather than
`Message.metadata`. The review screen reads answers, and the badge has to be beside the answer — putting
the provenance on the chat message would have meant a second query and matching on text.

## Day 3 — done in code (2026-12-03)

- **Proxies** (the ai-service has no CORS): `POST /api/interview/:id/voice/transcribe` (multipart, forwards
  `X-Interview-Token`) and `POST /api/interview/:id/voice/speak` (returns the audio bytes and their type).
- **`src/components/voice.tsx`:**
  - `MicCheck` — the consent line ("your answers are transcribed… the audio isn't stored"), a real
    permission request, a **live input meter** so a muted system input is visible before the first
    question, "Sounds good — start", and "Type instead" beside it. It calls
    `POST /interviews/access/:token/voice-consent` so the consent is an audit fact, not UI state. It
    renders on the intro **and** in chat, because a refresh lands mid-interview and a voice candidate
    must not silently lose the record button.
  - `RecordButton` — MediaRecorder with the browser's best MIME (webm/opus, mp4 for Safari), a live
    `Stop · 0:42` timer, **Space** to start/stop *only when the composer isn't focused*, upload, and the
    transcript placed in the composer for the candidate to confirm, edit or re-record. Every failure
    ends with "type this answer instead".
  - `ListenButton` — speaks the interviewer's question, tries autoplay for the newest one, and stays as
    the replay path. An autoplay refusal is deliberately silent: the question is on screen as text.
- **Typing never goes away:** the composer is unchanged, and a job in `TEXT` mode renders none of this.

**Verified:** in a browser — the intro and chat mic-check card with its consent copy, "Turn on
microphone" → the ready state with "Sounds good — start", the chat controls (`Listen`, `Speak`,
"Press Space to record"), and a live recording timer (`Stop · 0:02`); a mid-interview refresh resumes the
chat with progress intact. Through the portal's own proxies with a real 2.5 s webm: `/voice/transcribe`
returned a transcript (14,781 bytes) and `/voice/speak` returned a 2.24 s WAV.

**Not yet verified — and this is the day's remaining gap:** a *real microphone's* blob reaching the
transcript in-browser, plus Firefox and Safari. This machine has no input device, and a synthetic
`AudioContext` stream records zero bytes — which, usefully, exercised the new "that recording was too
short to transcribe" path. The day-3 "done when" (a full interview by voice on three browsers, desktop
and phone) needs a real mic; nothing in the code is waiting on it.

**Real-microphone check (2026-12-04, Chrome on Linux, USB microphone):** a 3 s `MediaRecorder` capture
produced 42,800 bytes of `audio/webm;codecs=opus` with a live signal. Through the portal: Turn on
microphone → Sounds good → Start interview → Speak → Stop → `/voice/transcribe` 200 → transcript in the
composer → Send answer, with `/voice/speak` 200 for the question.

It found a real bug that every earlier check missed, because those checks posted audio to the speech
routes directly: **a spoken answer was stored as `TEXT`**. The portal sent only the text, so the "Spoken"
badge and the `answer.transcribed` audit event never happened. Fixed in `18df874` (the portal marks a
recorded draft; the chat routes and the interviewer agent pass `TRANSCRIPT` with `{ mode, durationMs,
provider }`). Re-run with the real mic: the answer is `TRANSCRIPT`, `durationMs: 3883`,
`answer.transcribed` written, and the review API returns it. The transcript instruction for the scoring
prompt (day 1, item 3) had not landed either; added in `be9bbfc`.

**Still unverified:** Firefox and Safari (desktop and phone). Firefox is installed on this machine but
needs a separate automation path; Safari needs macOS or iOS.

## Day 4 — done (2026-12-04)

- **Limits** (`services/ai-service/src/speech/http.ts`): per-interview sliding windows, 30 transcriptions
  and 60 read-alouds per 10 minutes, answering `429` with `Retry-After` before the upload is read. A
  transcript over 3 minutes (plus 5 s grace) is `413`; the portal stops recording at 3:00 and warns from
  2:30. The limiter is in memory per instance; Redis is the upgrade if the ai-service is scaled out.
- **Spend:** every paid provider call writes a `speech.usage` audit event on the interview (provider,
  model, bytes and duration, or characters). Fire-and-forget; the `fake` provider is not logged.
- **Accessibility:** axe-core 4.13 (the engine behind Lighthouse's accessibility audit) on every voice
  state — intro and mic check, level meter, chat with voice controls, recording, transcript in the
  composer — at 1280 px and 390 px: **0 violations**, after giving the chat an `h1` and the answer area a
  landmark. Lighthouse itself wasn't run: the browser tool was held by another session, and downloading
  the Lighthouse CLI was not allowed.
- **Mic denied:** with no microphone access, "Turn on microphone" shows the blocked message, "Type
  instead" hides the record button, and the interview completes with three `TEXT` answers.
- **API runner:** `run_collection.py` covers voice consent, speak (audio back), transcribe, no token
  (401) and a non-audio file (415): **61/61**.
- **Pricing:** "Coming soon" removed; the Screening + Voice copy says what ships.
- **Fixes found on the way:** spoken answers stored as `TEXT` (`18df874`) and the missing transcript
  scoring instruction (`be9bbfc`), both from the real-microphone check.

Not verified: Firefox and Safari, desktop and phone. A Postman-app request for the multipart
transcribe route wasn't added; the runner covers it.

## Schedule (4 days)

| Day | Goal | Done when |
|---|---|---|
| 1 | ✅ **done** — speech providers in ai-service, transcribe/speak routes, fake provider, tests | A webm file posted to `/transcribe` returns text; `/speak` returns playable audio; tests green |
| 2 | ✅ **done** — backend: `interviewMode`, TRANSCRIPT answers, audit events, migration; dashboard job form + review badges | A job set to Voice exposes it to the portal; a TRANSCRIPT answer scores and shows "Spoken" in review |
| 3 | ✅ **done; verified with a real microphone on Chrome** — portal voice UI: mic check, record/confirm loop, playback, all fallbacks | A full interview completes by voice on Chrome, Firefox and Safari (desktop and phone) — Chrome desktop verified 2026-12-04; Firefox and Safari still open |
| 4 | ✅ **done** — hardening and launch: limits, rate limiting, cost logging, accessibility pass, docs, pricing copy, Postman collection | Lighthouse a11y 100 on the voice screens (not yet run; axe shows 0 violations; steps in [status.md](status.md#checks-still-to-run)); interview completes with the mic denied (typed fallback); `run_collection.py` green with the new voice routes |

## Risks

| Risk | Mitigation |
|---|---|
| Safari's MediaRecorder produces `audio/mp4`, not webm | Send the recorded MIME type; both providers accept mp4/m4a. Test on iOS on day 3. |
| Transcription errors penalise the candidate | Candidate confirms or edits the transcript before submitting; scoring prompt knows it's speech. |
| Accents and speech differences | Typing is always available; the transcription provider is recorded on the answer so issues can be traced. |
| Cost per interview grows | TTS only for interviewer turns (short); spend logged per interview; per-organization caps later. |
| Recording consent | No audio stored in v1; explicit consent line before the mic opens, logged as an audit event. |

## Out of scope for v1

Real-time speech-to-speech, storing or replaying candidate audio, video, voice-based identity checks, and
languages other than English.
