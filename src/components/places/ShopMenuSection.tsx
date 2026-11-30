import { useMemo, useState } from 'react';
import type { MenuCategory, MenuItem } from '@/types/atlas';
import { HonestFallback } from '@/components/common/HonestFallback';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  categories: MenuCategory[];
  items: MenuItem[];
}

const availabilityVariant: Record<MenuItem['availability'], string> = {
  available: 'text-atlas-confirmed',
  out_of_stock: 'text-red-500',
  seasonal: 'text-atlas-estimated',
  unconfirmed: 'text-ink-muted',
};

export function ShopMenuSection({ categories, items }: Props) {
  const [activeCatId, setActiveCatId] = useState<string | 'all'>('all');

  const filteredItems = useMemo(() => {
    if (activeCatId === 'all') return items;
    return items.filter(i => i.categoryId === activeCatId);
  }, [items, activeCatId]);

  if (categories.length === 0 && items.length === 0) return null;

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-ink-primary"><MessageText source={"Menu & Services"} /></h3>

      {/* Category filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        <button
          onClick={() => setActiveCatId('all')}
          className={cn(
            'shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors',
            activeCatId === 'all'
              ? 'bg-atlas-accent text-white'
              : 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
          )}
        >
          <MessageText source={"All"} /></button>
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCatId(cat.id)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap',
              activeCatId === cat.id
                ? 'bg-atlas-accent text-white'
                : 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
            )}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Menu items */}
      <div className="divide-y divide-subtle rounded-card border border-subtle overflow-hidden">
        {filteredItems.map(item => (
          <div key={item.id} className="flex items-center justify-between gap-3 bg-surface p-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-medium text-ink-primary">{item.name}</span>
                <VerificationBadge status={item.verification.status} compact />
              </div>
              {item.description && (
                <p className="mt-0.5 text-xs text-ink-muted">{item.description}</p>
              )}
              <span className={cn('mt-0.5 inline-block text-[10px] font-medium capitalize', availabilityVariant[item.availability])}>
                {item.availability === 'unconfirmed' ? 'Availability unconfirmed' : item.availability.replace('_', ' ')}
              </span>
            </div>
            <div className="shrink-0 text-right">
              {item.price !== null ? (
                <span className="tabular-nums text-sm font-semibold text-ink-primary">₹{item.price}</span>
              ) : (
                <HonestFallback message="Price not verified" />
              )}
            </div>
          </div>
        ))}
        {filteredItems.length === 0 && (
          <div className="p-4 text-center text-xs text-ink-muted"><MessageText source={"No items in this category."} /></div>
        )}
      </div>
    </section>
  );
}
