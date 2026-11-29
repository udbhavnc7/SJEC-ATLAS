import { useCallback, useEffect, useState } from 'react';
import {
  isSpeechSynthesisSupported,
  listSynthesisVoices,
} from '../services/voiceRecognition';
import { resolveSynthesisLanguage } from '../engines/voice/languageRegistry';
import type { VoiceLanguageCode } from '../engines/voice/languageRegistry';

export interface UseVoiceSynthesisReturn {
  supported: boolean;
  speaking: boolean;
  speak: (text: string, language?: VoiceLanguageCode) => void;
  cancel: () => void;
}

export function useVoiceSynthesis(): UseVoiceSynthesisReturn {
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const supported = isSpeechSynthesisSupported();

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => setVoices(listSynthesisVoices());
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
  }, [supported]);

  const cancel = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore.
    }
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string, language: VoiceLanguageCode = 'en') => {
      if (!supported || !text.trim()) return;
      const resolved = resolveSynthesisLanguage(language, voices);
      const tag =
        resolved === 'en'
          ? 'en-IN'
          : resolved === 'hi'
            ? 'hi-IN'
            : resolved === 'ml'
              ? 'ml-IN'
              : resolved === 'kok'
                ? 'hi-IN'
                : 'en-IN';

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = tag;
        const voice = voices.find((candidate) =>
          candidate.lang.toLowerCase().startsWith(tag.toLowerCase().split('-')[0])
        );
        if (voice) utterance.voice = voice;
        utterance.onstart = () => setSpeaking(true);
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeaking(false);
      }
    },
    [supported, voices]
  );

  return { supported, speaking, speak, cancel };
}
