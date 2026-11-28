import { Printer, Utensils, FlaskConical, Theater, GraduationCap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface NeedChip {
  label: string;
  query: string;
  icon: LucideIcon;
}

const needChips: NeedChip[] = [
  { label: 'Printing', query: 'printing', icon: Printer },
  { label: 'Food & Drinks', query: 'lunch', icon: Utensils },
  { label: 'Labs', query: 'NoSQL Lab', icon: FlaskConical },
  { label: 'Auditoriums', query: 'Kalam', icon: Theater },
  { label: 'CSE Office', query: 'contact CSE', icon: GraduationCap },
];

interface Props {
  onSelectQuery: (query: string) => void;
}

export function NeedTagChips({ onSelectQuery }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {needChips.map(({ label, query, icon: Icon }) => (
        <button
          key={label}
          type="button"
          onClick={() => onSelectQuery(query)}
          className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-3.5 min-h-[44px] text-xs font-medium text-ink-secondary hover:bg-elevated hover:text-ink-primary transition-colors"
        >
          <Icon className="h-3.5 w-3.5 text-atlas-accent" />
          {label}
        </button>
      ))}
    </div>
  );
}
