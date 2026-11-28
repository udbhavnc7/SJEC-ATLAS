import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Search rooms, labs, food, departments, staff…',
  autoFocus = false,
  className,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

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
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Search SJEC ATLAS"
        className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
      />
      {value && (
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
    </form>
  );
}
