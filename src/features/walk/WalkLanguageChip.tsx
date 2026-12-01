import { useEffect, useId, useState } from 'react';
import { Check, ChevronDown, Languages } from 'lucide-react';
import { DIRECTION_LANGUAGES, getDirectionLanguageInUse, type DirectionLanguage } from '@/engines/routing/directionTranslations';
import { getVoiceLanguage } from '@/engines/voice/languageRegistry';
import { MessageText, useLocale } from '@/ui-v2/i18n';

interface Props {
  language: DirectionLanguage;
  onChange: (language: DirectionLanguage) => void;
}

function languageBadge(language: DirectionLanguage): { label: string; tone: string } {
  if (language === 'tcy' || language === 'kok') return { label: 'Beta', tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-200' };
  if (language === 'en') return { label: 'Stable', tone: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' };
  return { label: 'Draft', tone: 'bg-sky-500/15 text-sky-800 dark:text-sky-200' };
}

export function WalkLanguageChip({ language, onChange }: Props) {
  const { translate } = useLocale();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const current = getVoiceLanguage(language);
  const badge = languageBadge(language);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-xs font-semibold text-ink-primary shadow-sm transition-colors hover:bg-elevated"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={translate('Guidance language: {language}', { language: current.englishName })}
        onClick={() => setOpen((value) => !value)}
      >
        <Languages className="h-3.5 w-3.5 text-atlas-accent" aria-hidden="true" />
        <span>{current.nativeName}</span>
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${badge.tone}`}>{badge.label}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default bg-transparent"
            aria-label={translate('Close language menu')}
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />
          <div
            id={panelId}
            role="menu"
            aria-label={translate('Guidance language')}
            className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-subtle bg-surface p-1.5 shadow-xl"
          >
            {DIRECTION_LANGUAGES.map((item) => {
              const voice = getVoiceLanguage(item.code);
              const itemBadge = languageBadge(item.code);
              const selected = item.code === language;
              const actual = getDirectionLanguageInUse(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
                  onClick={() => {
                    onChange(item.code);
                    setOpen(false);
                  }}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-elevated text-atlas-accent">
                    {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                      {voice.nativeName}
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${itemBadge.tone}`}>{itemBadge.label}</span>
                    </span>
                    <span className="block text-[11px] leading-snug text-ink-muted">
                      {voice.englishName}
                      {actual !== item.code ? <MessageText source=" · English route text" /> : null}
                    </span>
                  </span>
                </button>
              );
            })}
            <p className="border-t border-subtle px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
              <MessageText source="Hindi, Kannada and Malayalam route text is draft and awaits native review. Tulu and Konkani keep English route text until speakers review it." />
            </p>
          </div>
        </>
      )}
    </div>
  );
}
