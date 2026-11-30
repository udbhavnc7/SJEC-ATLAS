import type { ButtonHTMLAttributes } from 'react';
import { LoaderCircle, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLocale, MessageText } from '@/ui-v2/i18n';

export type VoiceButtonState = 'idle' | 'listening' | 'processing' | 'speaking' | 'unsupported' | 'error';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  state?: VoiceButtonState;
  label: string;
  compact?: boolean;
}

export function VoiceButton({ state = 'idle', label, compact = false, className, ...props }: Props) {
  const { translate } = useLocale();
  const icon = state === 'listening' ? <MicOff aria-hidden="true" className="h-4 w-4" />
    : state === 'processing' ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
      : state === 'speaking' ? <Volume2 aria-hidden="true" className="h-4 w-4" />
        : state === 'unsupported' || state === 'error' ? <VolumeX aria-hidden="true" className="h-4 w-4" />
          : <Mic aria-hidden="true" className="h-4 w-4" />;

  return (
    <button
      {...props}
      type={props.type ?? 'button'}
      aria-label={translate(label)}
      aria-pressed={state === 'listening' || state === 'speaking'}
      data-state={state}
      className={cn(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-subtle bg-surface px-3 text-sm font-medium text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:cursor-not-allowed disabled:opacity-50',
        state === 'listening' && 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200',
        state === 'speaking' && 'border-atlas-accent/50 bg-atlas-accent/10 text-atlas-accent',
        state === 'error' && 'border-amber-500/50 text-amber-800 dark:text-amber-200',
        compact && 'min-h-9 w-9 px-0',
        className
      )}
    >
      {icon}
      {!compact && <MessageText source={label} />}
    </button>
  );
}
