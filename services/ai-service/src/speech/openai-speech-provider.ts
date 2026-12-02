import OpenAI from 'openai';
import {
  SpeechProviderError,
  type SpeechProvider,
  type SynthesisRequest,
  type SynthesisResult,
  type TranscriptionRequest,
  type TranscriptionResult,
  normalizeMime,
} from './provider.js';

/**
 * OpenAI speech adapter: `gpt-4o-mini-transcribe` for speech-to-text and
 * `gpt-4o-mini-tts` for text-to-speech (voice-interviews-plan.md).
 *
 * One client serves both; the models are configurable so a cheaper or newer
 * model can be swapped by environment without touching code.
 */

/** File extension per MIME type, so the provider does not have to sniff. */
function extensionFor(mime: string): string {
  switch (normalizeMime(mime)) {
    case 'audio/webm':
      return 'webm';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a':
      return 'm4a';
    case 'audio/mpeg':
    case 'audio/mp3':
      return 'mp3';
    case 'audio/wav':
    case 'audio/x-wav':
      return 'wav';
    default:
      return 'bin';
  }
}

/** Provider errors carry the HTTP status so a 429 stays a 429. */
function toProviderError(error: unknown): SpeechProviderError {
  if (error instanceof SpeechProviderError) return error;
  const status = (error as { status?: number })?.status;
  const message = error instanceof Error ? error.message : String(error);
  if (typeof status === 'number' && status >= 400 && status <= 599) {
    return new SpeechProviderError(`OpenAI speech request failed: ${message}`, status);
  }
  return new SpeechProviderError(`OpenAI speech request failed: ${message}`, 502);
}

export function createOpenAiSpeechProvider(options: {
  apiKey: string;
  sttModel?: string;
  ttsModel?: string;
  voice?: string;
}): SpeechProvider {
  const client = new OpenAI({ apiKey: options.apiKey });
  const sttModel = options.sttModel ?? 'gpt-4o-mini-transcribe';
  const ttsModel = options.ttsModel ?? 'gpt-4o-mini-tts';

  return {
    name: 'openai',
    sttModel,
    ttsModel,

    async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
      if (request.data.length === 0) {
        throw new SpeechProviderError('The recording was empty', 400);
      }
      try {
        const file = new File([new Uint8Array(request.data)], `answer.${extensionFor(request.mime)}`, {
          type: request.mime,
        });
        const response = await client.audio.transcriptions.create({
          file,
          model: sttModel,
          response_format: 'json',
        });
        const text = typeof response.text === 'string' ? response.text.trim() : '';
        if (!text) {
          throw new SpeechProviderError('Transcription returned no text', 502);
        }
        return { text, provider: 'openai', model: sttModel, durationMs: null };
      } catch (error) {
        throw toProviderError(error);
      }
    },

    async synthesize(request: SynthesisRequest): Promise<SynthesisResult> {
      const text = request.text.trim();
      if (!text) {
        throw new SpeechProviderError('Nothing to speak', 400);
      }
      const voice = (request.voice ?? options.voice ?? 'alloy') as Parameters<
        typeof client.audio.speech.create
      >[0]['voice'];
      try {
        const response = await client.audio.speech.create({
          model: ttsModel,
          voice,
          input: text,
          response_format: 'mp3',
        });
        const audio = Buffer.from(await response.arrayBuffer());
        return { audio, mime: 'audio/mpeg', provider: 'openai', model: ttsModel };
      } catch (error) {
        throw toProviderError(error);
      }
    },
  };
}
