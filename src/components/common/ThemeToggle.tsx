import { Sun, Moon, Sparkles, Monitor, Check } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import { ATLAS_THEMES, type ThemeMode } from '@/hooks/useTheme';
import { MessageText } from '@/ui-v2/i18n';

const modes: { value: ThemeMode; icon: typeof Sun; label: string }[] = [
  { value: 'light', icon: Sun, label: 'Light' },
  { value: 'dark', icon: Moon, label: 'Dark' },
  { value: 'night', icon: Sparkles, label: 'Night' },
  { value: 'system', icon: Monitor, label: 'System' },
];

export function ThemeToggle({
  className,
  showPalettes = false,
}: {
  className?: string;
  showPalettes?: boolean;
}) {
  const { mode, palette, setMode, setPalette } = useThemeContext();

  return (
    <div className={cn('space-y-3', className)}>
      <div className="inline-flex rounded-lg border border-subtle bg-elevated p-1">
        {modes.map(({ value, icon: Icon, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              mode === value
                ? 'bg-surface text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-secondary'
            )}
            aria-label={label}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {showPalettes && (
        <div className="space-y-4" role="radiogroup" aria-label="Color theme palette">
          {(['light', 'dark', 'night'] as const).map((family) => <section key={family} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{family} <MessageText source={"themes"} /></h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ATLAS_THEMES.filter((theme) => theme.family === family).map((t) => {
            const active = palette === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPalette(t.id)}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors min-h-[56px]',
                  active
                    ? 'border-atlas-accent bg-atlas-accent/10'
                    : 'border-subtle bg-elevated/40 hover:bg-elevated'
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                    <span>{t.label}</span>
                    {active && <Check className="h-3.5 w-3.5 text-atlas-accent shrink-0" />}
                  </div>
                  <div className="text-[11px] text-ink-muted line-clamp-1">{t.subtitle}</div>
                </div>
                <div className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-5 w-5 rounded-full border border-black/15 shadow-xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
          </div>
          </section>)}
        </div>
      )}
    </div>
  );
}
