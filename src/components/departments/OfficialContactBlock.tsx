import { Mail, Phone } from 'lucide-react';
import { HonestFallback } from '@/components/common/HonestFallback';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  officialEmail?: string;
  officialPhone?: string;
  fallbackEmail?: string;
  fallbackLabel?: string;
  emptyMessage?: string;
}

const linkClass =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-subtle bg-surface px-4 min-h-[44px] text-sm font-medium text-ink-primary hover:bg-elevated transition-colors';

export function OfficialContactBlock({
  officialEmail,
  officialPhone,
  fallbackEmail,
  fallbackLabel = 'Email Department',
  emptyMessage = 'Official contact details not published',
}: Props) {
  const hasDirectContact = Boolean(officialEmail || officialPhone);

  return (
    <div className="space-y-2 rounded-card border border-subtle bg-surface p-3.5">
      <h3 className="text-sm font-semibold text-ink-primary"><MessageText source={"Official Contact"} /></h3>
      {hasDirectContact ? (
        <div className="flex flex-wrap gap-2">
          {officialEmail && (
            <a href={`mailto:${officialEmail}`} className={linkClass}>
              <Mail className="h-4 w-4 text-atlas-accent" />
              <span>{officialEmail}</span>
            </a>
          )}
          {officialPhone && (
            <a href={`tel:${officialPhone}`} className={linkClass}>
              <Phone className="h-4 w-4 text-atlas-accent" />
              <span className="tabular-nums">{officialPhone}</span>
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <HonestFallback message={emptyMessage} />
          {fallbackEmail && (
            <div>
              <a href={`mailto:${fallbackEmail}`} className={linkClass}>
                <Mail className="h-4 w-4 text-atlas-accent" />
                <span>{fallbackLabel}</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
