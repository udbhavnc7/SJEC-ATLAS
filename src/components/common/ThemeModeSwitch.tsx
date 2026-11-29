import { Moon, Sparkles, Sun } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

const modes = [
  { id: 'light' as const, label: 'Day', icon: Sun },
  { id: 'dark' as const, label: 'Dark', icon: Moon },
  { id: 'night' as const, label: 'Night', icon: Sparkles },
];

export function ThemeModeSwitch({ className }: { className?: string }) {
  const { mode, resolved, setMode } = useThemeContext();
  const activeMode = mode === 'system' ? resolved : mode;

  return (
    <div
      role="group"
      aria-label="Map appearance"
      className={cn('inline-flex items-center gap-0.5 rounded-full border border-subtle/80 bg-surface/90 p-1 shadow-lg backdrop-blur-xl', className)}
    >
      {modes.map(({ id, label, icon: Icon }) => {
        const active = activeMode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            aria-label={`${label} mode`}
            aria-pressed={active}
            title={`${label} mode`}
            className={cn(
              'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-all',
              active
                ? 'bg-atlas-accent text-white shadow-sm'
                : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
