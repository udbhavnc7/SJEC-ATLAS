import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { voiceOutputManager, type VoiceOutputResult } from '@/features/voice/tts/VoiceOutputManager';
import { isSpeechSynthesisSupported } from '@/services/voiceRecognition';

export interface VoiceSynthesisOptions {
  fallbackText?: string;
  fallbackLanguage?: VoiceLanguageCode;
  phraseKey?: string;
  rate?: number;
}

export interface UseVoiceSynthesisReturn {
  supported: boolean;
  speaking: boolean;
  lastResult: VoiceOutputResult | null;
  speak: (text: string, language?: VoiceLanguageCode, options?: VoiceSynthesisOptions) => Promise<VoiceOutputResult>;
  cancel: () => void;
}

export function useVoiceSynthesis(): UseVoiceSynthesisReturn {
  const [speaking, setSpeaking] = useState(false);
  const [lastResult, setLastResult] = useState<VoiceOutputResult | null>(null);
  const requestId = useRef(0);
  const supported = isSpeechSynthesisSupported();

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) voiceOutputManager.pause();
      else voiceOutputManager.resume();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const cancel = useCallback(() => {
    requestId.current += 1;
    voiceOutputManager.interrupt();
    setSpeaking(false);
    setLastResult(null);
  }, []);

  const speak = useCallback((
    text: string,
    language: VoiceLanguageCode = 'en',
    options: VoiceSynthesisOptions = {}
  ): Promise<VoiceOutputResult> => {
    if (!text.trim()) return Promise.resolve({ status: 'captions_only' });
    requestId.current += 1;
    const thisRequest = requestId.current;
    setLastResult(null);
    setSpeaking(true);
    return voiceOutputManager.speak({ text, language, ...options }).then((result) => {
      if (thisRequest === requestId.current) {
        setLastResult(result);
        setSpeaking(false);
      }
      return result;
    });
  }, []);

  return { supported, speaking, lastResult, speak, cancel };
}
