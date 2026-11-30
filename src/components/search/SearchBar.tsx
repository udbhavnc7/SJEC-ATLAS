import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVoiceRecognition } from '@/hooks/useVoiceRecognition';
import { parseVoiceIntent } from '@/engines/voice/intentParser';
import { parseNlu, type NluResult } from '@/engines/voice/nlu';
import { getSpeechRecognitionErrorMessage, isOnlineForVoice, isSpeechRecognitionSupported } from '@/services/voiceRecognition';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { MessageText } from '@/ui-v2/i18n';
import { VoiceButton } from '@/features/voice/components/VoiceButton';
import { isFeatureEnabled } from '@/config/flags';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (source: 'typed' | 'voice') => void;
  onVoiceTranscript?: (transcript: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  /** Enable the in-bar microphone button. Defaults to true. */
  voiceEnabled?: boolean;
  /** Language used for speech recognition. Defaults to English (India). */
  voiceLanguage?: VoiceLanguageCode;
  /** Optional callback when a voice command is recognised by the legacy keyword parser. */
  onVoiceIntent?: (intent: ReturnType<typeof parseVoiceIntent>) => void;
  /**
   * Optional additive NLU callback. Receives the full transcript result so the
   * page can offer confirmation/disambiguation while the legacy parser keeps
   * driving the search text exactly as before.
   */
  onVoiceNlu?: (result: NluResult) => void;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  onVoiceTranscript,
  placeholder = 'Search rooms, labs, food, departments, staff.',
  autoFocus = false,
  className,
  voiceEnabled = true,
  voiceLanguage = 'en',
  onVoiceIntent,
  onVoiceNlu,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const voiceTranscriptRef = useRef(false);
  const supported = isSpeechRecognitionSupported();
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [online, setOnline] = useState(isOnlineForVoice);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [hasDisclosure, setHasDisclosure] = useState(() => {
    try { return localStorage.getItem('atlas.voice.disclosure.v1') === 'accepted'; } catch { return false; }
  });
  const featureEnabled = isFeatureEnabled('voice');

  const onChangeRef = useRef(onChange);
  const onVoiceTranscriptRef = useRef(onVoiceTranscript);
  const onVoiceIntentRef = useRef(onVoiceIntent);
  const onVoiceNluRef = useRef(onVoiceNlu);
  useEffect(() => {
    onChangeRef.current = onChange;
    onVoiceTranscriptRef.current = onVoiceTranscript;
    onVoiceIntentRef.current = onVoiceIntent;
    onVoiceNluRef.current = onVoiceNlu;
  });

  const { listening, transcript, error, start, stop } = useVoiceRecognition({
    language: voiceLanguage,
    continuous: false,
    onResult: (result) => {
      if (!result.isFinal) return;
      const intent = parseVoiceIntent(result.transcript, voiceLanguage);
      voiceTranscriptRef.current = true;
      onVoiceIntentRef.current?.(intent);
      if (onVoiceNluRef.current) {
        try {
          onVoiceNluRef.current(parseNlu(result.transcript, voiceLanguage));
        } catch {
          // NLU is additive; a parser failure must never block the legacy voice search.
        }
      }
      if (intent.type === 'search' || intent.type === 'navigate') {
        const transcript = intent.query ?? result.transcript;
        if (onVoiceTranscriptRef.current) onVoiceTranscriptRef.current(transcript);
        else onChangeRef.current(transcript);
      } else if (intent.type === 'unknown' && result.transcript.trim()) {
        if (onVoiceTranscriptRef.current) onVoiceTranscriptRef.current(result.transcript);
        else onChangeRef.current(result.transcript);
      }
    },
    onError: (err) => setVoiceError(err),
  });

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const updateOnline = () => setOnline(isOnlineForVoice());
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  // Interim transcript is reflected in the input value below while listening.

  const toggleVoice = () => {
    setVoiceError(null);
    if (listening) {
      stop();
    } else if (hasDisclosure) start();
    else setShowDisclosure(true);
  };

  const acceptDisclosure = () => {
    try { localStorage.setItem('atlas.voice.disclosure.v1', 'accepted'); } catch { /* Consent only persists when storage is available. */ }
    setHasDisclosure(true);
    setShowDisclosure(false);
    start();
  };

  return (
    <div className="relative">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.(voiceTranscriptRef.current ? 'voice' : 'typed');
        }}
        className={cn(
          'relative flex items-center gap-2 rounded-xl border border-subtle bg-surface px-3 min-h-[48px] shadow-sm focus-within:ring-2 focus-within:ring-atlas-accent/40',
          className
        )}
      >
      <Search className="h-5 w-5 text-ink-muted shrink-0" />
      <input
        ref={inputRef}
        type="search"
        value={listening && transcript ? transcript : value}
        onChange={(e) => {
          voiceTranscriptRef.current = false;
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        aria-label="Search SJEC ATLAS"
        className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
      />
      {voiceEnabled && (
        <VoiceButton
          onClick={toggleVoice}
          disabled={!featureEnabled || !supported || !online}
          state={!supported || !online ? 'unsupported' : error ? 'error' : listening ? 'listening' : 'idle'}
          label={listening ? 'Stop voice input' : 'Start voice input'}
          title={!featureEnabled ? 'Voice features are off. Turn them on in Settings.' : !online ? 'Voice input is unavailable offline. Type your search instead.' : !supported ? 'Voice input is not supported in this browser. Type your search instead.' : undefined}
          compact
          className="shrink-0"
        />
      )}
      {value && !listening && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            voiceTranscriptRef.current = false;
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {(voiceError || error) && <span className="sr-only" role="status">{getSpeechRecognitionErrorMessage(voiceError || error || '')}</span>}
      {voiceEnabled && !featureEnabled && <span className="sr-only"><MessageText source="Voice features are off. Turn them on in Settings to use speech." /></span>}
      {voiceEnabled && !online && <span className="sr-only"><MessageText source="Voice input is unavailable offline. Type your search instead." /></span>}
      {showDisclosure && (
        <div className="absolute z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-subtle bg-surface p-4 text-left shadow-xl" role="dialog" aria-label="Microphone permission explanation">
          <p className="text-sm font-semibold text-ink-primary"><MessageText source="Before using the microphone" /></p>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary"><MessageText source="Your browser handles speech recognition. Some browsers send audio to their speech service; SJEC ATLAS does not receive or store microphone audio or transcripts. You can type instead." /></p>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="min-h-9 rounded-lg px-3 text-xs text-ink-secondary hover:bg-elevated" onClick={() => setShowDisclosure(false)}><MessageText source="Cancel" /></button>
            <button type="button" className="min-h-9 rounded-lg bg-atlas-accent px-3 text-xs font-semibold text-white" onClick={acceptDisclosure}><MessageText source="Continue with microphone" /></button>
          </div>
        </div>
      )}
      </form>
      {(voiceError || error) && <p className="mt-2 text-xs text-amber-800 dark:text-amber-200" role="status"><MessageText source={getSpeechRecognitionErrorMessage(voiceError || error || '')} /></p>}
      {voiceEnabled && !featureEnabled && <p className="mt-2 text-xs text-ink-muted"><MessageText source="Voice features are off. Turn them on in Settings to use speech." /></p>}
      {voiceEnabled && !online && <p className="mt-2 text-xs text-ink-muted"><MessageText source="Voice input is unavailable offline. Type your search instead." /></p>}
    </div>
  );
}
