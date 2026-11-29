import { cn } from '@/lib/utils';

type Variant = 'default' | 'food' | 'shop' | 'department' | 'lab' | 'hall' | 'facility' | 'confirmed' | 'estimated' | 'unavailable';

const variantClasses: Record<Variant, string> = {
  default: 'bg-elevated text-ink-secondary border-subtle',
  food: 'bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
  shop: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300',
  department: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50',
  lab: 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  hall: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  facility: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  confirmed: 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300',
  estimated: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  unavailable: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

interface Props {
  variant?: Variant;
  className?: string;
  children: React.ReactNode;
}

export function Badge({ variant = 'default', className, children }: Props) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', variantClasses[variant], className)}>
      {children}
    </span>
  );
}
