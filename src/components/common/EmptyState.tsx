import type { LucideIcon } from 'lucide-react';
import { PackageOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  icon?: LucideIcon;
  title: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
}

export function EmptyState({ icon: Icon = PackageOpen, title, description, className, children }: Props) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-center', className)}>
      <Icon className="h-12 w-12 text-ink-muted/50" strokeWidth={1.5} />
      <h3 className="text-lg font-semibold text-ink-primary">{title}</h3>
      {description && <p className="max-w-xs text-sm text-ink-secondary">{description}</p>}
      {children}
    </div>
  );
}
