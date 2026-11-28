import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  message: string;
  className?: string;
}

export function HonestFallback({ message, className }: Props) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-ink-muted italic', className)}>
      <Info className="h-3 w-3 shrink-0" />
      {message}
    </span>
  );
}
