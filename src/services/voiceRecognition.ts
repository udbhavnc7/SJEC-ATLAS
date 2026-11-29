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
