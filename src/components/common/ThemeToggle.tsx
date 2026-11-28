import { Sun, Moon, Monitor } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/hooks/useTheme';

const modes: { value: ThemeMode; icon: typeof Sun; label: string }[] = [
  { value: 'light', icon: Sun, label: 'Light' },
  { value: 'dark', icon: Moon, label: 'Dark' },
  { value: 'system', icon: Monitor, label: 'System' },
];

export function ThemeToggle({ className }: { className?: string }) {
  const { mode, setMode } = useThemeContext();

  return (
    <div className={cn('inline-flex rounded-lg border border-subtle bg-elevated p-1', className)}>
      {modes.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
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
  );
}
