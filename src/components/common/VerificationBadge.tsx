import { ShieldCheck, ShieldAlert, ShieldQuestion, AlertTriangle } from 'lucide-react';
import type { VerificationStatus } from '@/types/atlas';
import { cn } from '@/lib/utils';

const config: Record<VerificationStatus, { icon: typeof ShieldCheck; label: string; className: string }> = {
  verified: { icon: ShieldCheck, label: 'Verified', className: 'text-atlas-confirmed bg-green-50 dark:bg-green-950/40' },
  needs_review: { icon: ShieldAlert, label: 'Needs review', className: 'text-atlas-estimated bg-amber-50 dark:bg-amber-950/40' },
  unverified: { icon: ShieldQuestion, label: 'Sample data', className: 'text-atlas-unavailable bg-slate-100 dark:bg-slate-800' },
  temporarily_unavailable: { icon: AlertTriangle, label: 'Temporarily unavailable', className: 'text-red-600 bg-red-50 dark:bg-red-950/40' },
};

interface Props {
  status: VerificationStatus;
  compact?: boolean;
  className?: string;
}

export function VerificationBadge({ status, compact, className }: Props) {
  const { icon: Icon, label, className: badgeClass } = config[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', badgeClass, className)}>
      <Icon className="h-3 w-3" />
      {!compact && label}
    </span>
  );
}
