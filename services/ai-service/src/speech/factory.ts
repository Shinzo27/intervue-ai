import {
  createFakeSpeechProvider,
  type SpeechProvider,
} from './provider.js';
import { createOpenAiSpeechProvider } from './openai-speech-provider.js';
import { createGroqSpeechProvider } from './groq-speech-provider.js';

/**
 * Selects the speech adapters from environment configuration, mirroring
 * `llm/factory.ts`: one registry, one place to add a provider, and a boot-time
 * failure instead of a call-time surprise.
 */

export interface SpeechEnv {
  STT_PROVIDER: 'fake' | 'openai' | 'groq';
  TTS_PROVIDER: 'fake' | 'openai';
  TTS_VOICE?: string;
  OPENAI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENAI_STT_MODEL?: string;
  OPENAI_TTS_MODEL?: string;
  GROQ_STT_MODEL?: string;
}

export interface SpeechProviders {
  stt: SpeechProvider;
  tts: SpeechProvider;
}

export function buildSpeechProviders(env: SpeechEnv): SpeechProviders {
  const openai = (): SpeechProvider =>
    createOpenAiSpeechProvider({
      apiKey: requireKey(env.OPENAI_API_KEY, 'OPENAI_API_KEY', env.STT_PROVIDER),
      sttModel: env.OPENAI_STT_MODEL,
      ttsModel: env.OPENAI_TTS_MODEL,
      voice: env.TTS_VOICE,
    });

  let stt: SpeechProvider;
  switch (env.STT_PROVIDER) {
    case 'openai':
      stt = openai();
      break;
    case 'groq':
      stt = createGroqSpeechProvider({
        apiKey: requireKey(env.GROQ_API_KEY, 'GROQ_API_KEY', 'groq'),
        sttModel: env.GROQ_STT_MODEL,
      });
      break;
    default:
      stt = createFakeSpeechProvider();
  }

  let tts: SpeechProvider;
  switch (env.TTS_PROVIDER) {
    case 'openai':
      tts = openai();
      break;
    default:
      tts = createFakeSpeechProvider();
  }

  return { stt, tts };
}

function requireKey(value: string | undefined, name: string, provider: string): string {
  if (!value) {
    throw new Error(`${name} is required when the speech provider is "${provider}"`);
  }
  return value;
}

/** One boot-log line so an operator can see which side is real and which is offline. */
export function describeSpeech(providers: SpeechProviders): string {
  return `stt=${providers.stt.name}:${providers.stt.sttModel ?? '-'} tts=${providers.tts.name}:${
    providers.tts.ttsModel ?? '-'
  }`;
}
