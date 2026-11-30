/**
 * Browser feature detection for the Web Speech APIs.
 *
 * These APIs are non-standard and unevenly supported; every function here
 * returns a honest boolean rather than throwing.
 */

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

export type SpeechRecognitionFactory = () => SpeechRecognitionLike | null;

export type SpeechRecognitionErrorCode =
  | 'aborted'
  | 'audio_capture'
  | 'language_not_supported'
  | 'network'
  | 'no_speech'
  | 'permission_denied'
  | 'service_unavailable'
  | 'start_failed'
  | 'unknown';

const RECOGNITION_ERROR_CODES: Record<string, SpeechRecognitionErrorCode> = {
  aborted: 'aborted',
  'audio-capture': 'audio_capture',
  'language-not-supported': 'language_not_supported',
  network: 'network',
  'no-speech': 'no_speech',
  'not-allowed': 'permission_denied',
  'service-not-allowed': 'service_unavailable',
};

export function normalizeSpeechRecognitionError(error: string): SpeechRecognitionErrorCode {
  if (Object.values(RECOGNITION_ERROR_CODES).includes(error as SpeechRecognitionErrorCode)) {
    return error as SpeechRecognitionErrorCode;
  }
  return RECOGNITION_ERROR_CODES[error] ?? 'unknown';
}

export function getSpeechRecognitionErrorMessage(error: string): string {
  const code = normalizeSpeechRecognitionError(error);
  const messages: Record<SpeechRecognitionErrorCode, string> = {
    aborted: 'Voice input was stopped.',
    audio_capture: 'No microphone was found. Check the microphone connected to this device.',
    language_not_supported: 'Voice input is not available for this language in this browser. Type your search instead.',
    network: 'The browser voice service could not connect. Check your connection or type your search.',
    no_speech: 'No speech was heard. Try again or type your search.',
    permission_denied: 'Microphone access was blocked. Allow it in browser settings or type your search.',
    service_unavailable: 'The browser voice service is unavailable. Type your search instead.',
    start_failed: 'Voice input could not start. Type your search instead.',
    unknown: 'Voice input could not start. Type your search instead.',
  };
  return messages[code];
}

export function isOnlineForVoice(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function detectSpeechRecognition(): SpeechRecognitionFactory {
  if (typeof window === 'undefined') return () => null;
  const ctor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
  if (!ctor) return () => null;
  return () => {
    try {
      return new ctor();
    } catch {
      return null;
    }
  };
}

export function isSpeechRecognitionSupported(): boolean {
  return detectSpeechRecognition()() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function listSynthesisVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}
