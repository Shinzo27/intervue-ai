import OpenAI from 'openai';
import {
  SpeechProviderError,
  SpeechUnsupportedError,
  type SpeechProvider,
  type SynthesisRequest,
  type SynthesisResult,
  type TranscriptionRequest,
  type TranscriptionResult,
  normalizeMime,
} from './provider.js';

/**
 * Groq speech adapter — transcription only.
 *
 * Groq exposes an OpenAI-compatible `/audio/transcriptions` endpoint
 * (`whisper-large-v3-turbo`), so the same SDK works with a different base
 * URL. It has no text-to-speech, and `synthesize` says so explicitly instead
 * of failing with a network error that would read like an outage.
 */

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

export function createGroqSpeechProvider(options: {
  apiKey: string;
  sttModel?: string;
}): SpeechProvider {
  const client = new OpenAI({
    apiKey: options.apiKey,
    baseURL: 'https://api.groq.com/openai/v1',
  });
  const sttModel = options.sttModel ?? 'whisper-large-v3-turbo';

  return {
    name: 'groq',
    sttModel,
    ttsModel: null,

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
        return { text, provider: 'groq', model: sttModel, durationMs: null };
      } catch (error) {
        if (error instanceof SpeechProviderError) throw error;
        const status = (error as { status?: number })?.status;
        const message = error instanceof Error ? error.message : String(error);
        throw new SpeechProviderError(
          `Groq transcription failed: ${message}`,
          typeof status === 'number' && status >= 400 && status <= 599 ? status : 502,
        );
      }
    },

    async synthesize(_request: SynthesisRequest): Promise<SynthesisResult> {
      throw new SpeechUnsupportedError(
        'Groq provides transcription only; set TTS_PROVIDER to openai or fake',
      );
    },
  };
}
