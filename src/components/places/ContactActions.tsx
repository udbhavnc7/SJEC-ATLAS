import { Phone, MessageCircle, Mail, Globe } from 'lucide-react';
import type { PlaceContact } from '@/types/atlas';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  contacts: PlaceContact[];
}

const linkBtnClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle px-3 min-h-[44px] text-xs font-medium text-ink-primary hover:bg-elevated transition-colors';

export function ContactActions({ contacts }: Props) {
  const approved = contacts.filter((c) => c.approvedForPublic);
  if (approved.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <h3 className="text-sm font-semibold text-ink-primary"><MessageText source={"Official Contacts"} /></h3>
      <div className="flex flex-wrap gap-2">
        {approved.map((contact) => {
          switch (contact.type) {
            case 'phone':
              return (
                <a key={contact.id} href={`tel:${contact.value}`} className={linkBtnClass}>
                  <Phone className="h-4 w-4" /> {contact.displayLabel}
                </a>
              );
            case 'whatsapp': {
              const digits = contact.value.replace(/\D/g, '');
              return (
                <a
                  key={contact.id}
                  href={`https://wa.me/${digits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkBtnClass}
                >
                  <MessageCircle className="h-4 w-4" /> {contact.displayLabel}
                </a>
              );
            }
            case 'email':
              return (
                <a key={contact.id} href={`mailto:${contact.value}`} className={linkBtnClass}>
                  <Mail className="h-4 w-4" /> {contact.displayLabel}
                </a>
              );
            case 'website':
              return (
                <a
                  key={contact.id}
                  href={contact.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkBtnClass}
                >
                  <Globe className="h-4 w-4" /> {contact.displayLabel}
                </a>
              );
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
}
