import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Sheet({ open, onClose, title, children, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={ref}
        className={cn(
          'fixed bottom-0 left-0 right-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-sheet bg-surface shadow-xl',
          'md:bottom-auto md:right-0 md:left-auto md:top-0 md:h-full md:w-[400px] md:rounded-none md:rounded-l-sheet',
          'animate-in slide-in-from-bottom md:slide-in-from-right',
          className
        )}
      >
        {title && (
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-subtle bg-surface px-4 py-3">
            <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
            <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-elevated" aria-label="Close">
              <X className="h-5 w-5 text-ink-secondary" />
            </button>
          </div>
        )}
        <div className="p-4">{children}</div>
      </div>
    </>
  );
}
