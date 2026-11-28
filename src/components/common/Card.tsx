import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-card border border-subtle bg-surface p-4 shadow-sm', className)} {...rest}>
      {children}
    </div>
  );
}
