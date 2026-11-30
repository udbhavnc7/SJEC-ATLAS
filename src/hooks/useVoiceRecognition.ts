import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectSpeechRecognition,
  isSpeechRecognitionSupported,
  normalizeSpeechRecognitionError,
  type SpeechRecognitionLike,
} from '../services/voiceRecognition';
import type { VoiceLanguageCode } from '../engines/voice/languageRegistry';
import { getVoiceLanguage } from '../engines/voice/languageRegistry';

export interface VoiceRecognitionResult {
  transcript: string;
  isFinal: boolean;
  confidence: number;
}

export interface UseVoiceRecognitionOptions {
  language: VoiceLanguageCode;
  continuous?: boolean;
  onResult?: (result: VoiceRecognitionResult) => void;
  onError?: (error: string) => void;
  onEnd?: () => void;
}

export interface UseVoiceRecognitionReturn {
  supported: boolean;
  listening: boolean;
  transcript: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function useVoiceRecognition(
  options: UseVoiceRecognitionOptions
): UseVoiceRecognitionReturn {
  const { language, continuous = false, onResult, onError, onEnd } = options;
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const supported = isSpeechRecognitionSupported();

  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onResultRef.current = onResult;
    onErrorRef.current = onError;
    onEndRef.current = onEnd;
  });

  useEffect(() => {
    if (!supported) return;
    const factory = detectSpeechRecognition();
    const recognition = factory();
    if (!recognition) return;

    recognition.lang = getVoiceLanguage(language).bcp47;
    recognition.continuous = continuous;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let finalTranscript = '';
      let interimTranscript = '';
      let confidence = 0;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
          confidence = Math.max(confidence, result[0].confidence);
        } else {
          interimTranscript += result[0].transcript;
        }
      }
      const text = (finalTranscript || interimTranscript).trim();
      setTranscript(text);
      if (finalTranscript) {
        onResultRef.current?.({ transcript: finalTranscript.trim(), isFinal: true, confidence });
      } else if (interimTranscript) {
        onResultRef.current?.({ transcript: interimTranscript.trim(), isFinal: false, confidence: 0 });
      }
    };

    recognition.onerror = (event) => {
      const normalized = normalizeSpeechRecognitionError(event.error);
      setError(normalized);
      onErrorRef.current?.(normalized);
    };

    recognition.onend = () => {
      setListening(false);
      onEndRef.current?.();
    };

    recognitionRef.current = recognition;
    return () => {
      try {
        recognition.abort();
      } catch {
        // Ignore.
      }
      recognitionRef.current = null;
    };
  }, [supported, language, continuous]);

  const start = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    setError(null);
    setTranscript('');
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError('start_failed');
      onErrorRef.current?.('start_failed');
    }
  }, []);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      // Ignore.
    }
    setListening(false);
  }, []);

  const abort = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.abort();
    } catch {
      // Ignore.
    }
    setListening(false);
  }, []);

  return { supported, listening, transcript, error, start, stop, abort };
}
