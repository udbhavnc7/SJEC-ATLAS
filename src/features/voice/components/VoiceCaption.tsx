import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

export function VoiceCaption({ text, spokenLanguage, className }: { text: string; spokenLanguage?: string; className?: string }) {
  return (
    <div className="rounded-lg border border-subtle bg-elevated/60 px-3 py-2" aria-label="Voice caption">
      {spokenLanguage && <p className="text-[11px] font-semibold text-ink-muted"><MessageText source="Spoken directions" /> · {spokenLanguage}</p>}
      <p className={cn('text-sm leading-relaxed text-ink-primary', className)} aria-live="polite" aria-atomic="true">{text}</p>
    </div>
  );
}
