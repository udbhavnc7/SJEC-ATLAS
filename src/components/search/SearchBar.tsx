import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVoiceRecognition } from '@/hooks/useVoiceRecognition';
import { parseVoiceIntent } from '@/engines/voice/intentParser';
import { isSpeechRecognitionSupported } from '@/services/voiceRecognition';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  /** Enable the in-bar microphone button. Defaults to true. */
  voiceEnabled?: boolean;
  /** Language used for speech recognition. Defaults to English (India). */
  voiceLanguage?: VoiceLanguageCode;
  /** Optional callback when a voice command is recognised. */
  onVoiceIntent?: (intent: ReturnType<typeof parseVoiceIntent>) => void;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Search rooms, labs, food, departments, staff.',
  autoFocus = false,
  className,
  voiceEnabled = true,
  voiceLanguage = 'en',
  onVoiceIntent,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const supported = isSpeechRecognitionSupported();
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const onChangeRef = useRef(onChange);
  const onVoiceIntentRef = useRef(onVoiceIntent);
  useEffect(() => {
    onChangeRef.current = onChange;
    onVoiceIntentRef.current = onVoiceIntent;
  });

  const { listening, transcript, error, start, stop } = useVoiceRecognition({
    language: voiceLanguage,
    continuous: false,
    onResult: (result) => {
      if (!result.isFinal) return;
      const intent = parseVoiceIntent(result.transcript, voiceLanguage);
      onVoiceIntentRef.current?.(intent);
      if (intent.type === 'search' || intent.type === 'navigate') {
        onChangeRef.current(intent.query ?? result.transcript);
      } else if (intent.type === 'unknown' && result.transcript.trim()) {
        onChangeRef.current(result.transcript);
      }
    },
    onError: (err) => setVoiceError(err),
  });

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // Interim transcript is reflected in the input value below while listening.

  const toggleVoice = () => {
    setVoiceError(null);
    if (listening) {
      stop();
    } else {
      start();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
      className={cn(
        'flex items-center gap-2 rounded-xl border border-subtle bg-surface px-3 min-h-[48px] shadow-sm focus-within:ring-2 focus-within:ring-atlas-accent/40',
        className
      )}
    >
      <Search className="h-5 w-5 text-ink-muted shrink-0" />
      <input
        ref={inputRef}
        type="search"
        value={listening && transcript ? transcript : value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Search SJEC ATLAS"
        className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
      />
      {voiceEnabled && (
        <button
          type="button"
          onClick={toggleVoice}
          disabled={!supported}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          aria-pressed={listening}
          title={
            !supported
              ? 'Voice input is not supported in this browser'
              : listening
                ? 'Listening… tap to stop'
                : 'Search by voice'
          }
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary disabled:opacity-40 disabled:cursor-not-allowed',
            listening && 'bg-red-500/10 text-red-600 animate-pulse'
          )}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
      )}
      {value && !listening && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {(voiceError || error) && (
        <span className="sr-only" role="status">
          <MessageText source={"Voice error:"} afterSpace />{voiceError || error}
        </span>
      )}
    </form>
  );
}
