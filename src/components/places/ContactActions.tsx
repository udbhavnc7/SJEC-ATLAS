import { Phone, MessageCircle, Mail, Globe } from 'lucide-react';
import type { PlaceContact } from '@/types/atlas';
import { Button } from '@/components/common/Button';

interface Props {
  contacts: PlaceContact[];
}

export function ContactActions({ contacts }: Props) {
  const approved = contacts.filter(c => c.approvedForPublic);
  if (approved.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {approved.map(contact => {
        switch (contact.type) {
          case 'phone':
            return (
              <Button key={contact.id} variant="outline" size="sm" onClick={() => window.open(`tel:${contact.value}`)}>
                <Phone className="h-4 w-4" /> {contact.displayLabel}
              </Button>
            );
          case 'whatsapp':
            return (
              <Button key={contact.id} variant="outline" size="sm" onClick={() => window.open(`https://wa.me/${contact.value.replace(/\D/g, '')}`)}>
                <MessageCircle className="h-4 w-4" /> {contact.displayLabel}
              </Button>
            );
          case 'email':
            return (
              <Button key={contact.id} variant="outline" size="sm" onClick={() => window.open(`mailto:${contact.value}`)}>
                <Mail className="h-4 w-4" /> {contact.displayLabel}
              </Button>
            );
          case 'website':
            return (
              <Button key={contact.id} variant="outline" size="sm" onClick={() => window.open(contact.value, '_blank')}>
                <Globe className="h-4 w-4" /> {contact.displayLabel}
              </Button>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
