import { useMemo, useState } from 'react';
import { CheckCircle2, MapPin, QrCode, Search, X } from 'lucide-react';
import { parseQrCheckpointInput } from '@/engines/positioning/confidenceMachine';
import type { RouteNode } from '@/types/atlas';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { findNearestRecoveryNodes } from './walkLandmarks';

interface Props {
  open: boolean;
  nodes: RouteNode[];
  referenceNodeId?: string;
  onClose: () => void;
  onSelectNode: (node: RouteNode, source: 'qr_checkpoint' | 'landmark_confirmation') => void;
}

export function WalkRecoverySheet({
  open,
  nodes,
  referenceNodeId,
  onClose,
  onSelectNode,
}: Props) {
  const { translate } = useLocale();
  const [qrInput, setQrInput] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  const nearest = useMemo(
    () => findNearestRecoveryNodes(nodes, referenceNodeId, 3),
    [nodes, referenceNodeId]
  );

  const filteredNodes = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const sorted = [...nodes].sort((a, b) => a.label.localeCompare(b.label));
    if (!query) return sorted.slice(0, 18);
    return sorted.filter(
      (node) =>
        node.label.toLowerCase().includes(query) ||
        (node.qrCheckpointCode?.toLowerCase().includes(query) ?? false)
    );
  }, [filter, nodes]);

  if (!open) return null;

  const handleQrSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseQrCheckpointInput(qrInput);
    if (!parsed) {
      setError(translate('Enter a valid checkpoint code or QR link.'));
      return;
    }
    const matched = nodes.find(
      (node) => node.id === parsed || node.qrCheckpointCode?.toLowerCase() === parsed.toLowerCase()
    );
    if (!matched) {
      setError(translate('Checkpoint "{code}" was not found in the campus map.', { code: parsed }));
      return;
    }
    setError(null);
    setQrInput('');
    onSelectNode(matched, 'qr_checkpoint');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walk-recovery-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-subtle bg-surface shadow-2xl sm:rounded-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 id="walk-recovery-title" className="text-base font-bold text-ink-primary">
              <MessageText source="Confirm where you are" />
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              <MessageText source="Pick a nearby landmark or enter a door QR checkpoint to resync your route." />
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate('Close location recovery')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-subtle text-ink-secondary hover:bg-elevated"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {nearest.length > 0 && (
            <section className="space-y-2" aria-labelledby="walk-nearest-heading">
              <h3 id="walk-nearest-heading" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                <MapPin className="h-3.5 w-3.5 text-atlas-confirmed" aria-hidden="true" />
                <MessageText source="Nearest landmarks" />
              </h3>
              <div className="space-y-2">
                {nearest.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      onSelectNode(node, 'landmark_confirmation');
                      onClose();
                    }}
                    className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-subtle bg-elevated/50 px-4 py-2.5 text-left transition-colors hover:border-atlas-accent/50 hover:bg-elevated"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-primary">{node.label}</p>
                      <p className="text-[11px] text-ink-muted">
                        {node.qrCheckpointCode ? `${node.qrCheckpointCode} · ` : ''}
                        {node.environment}
                      </p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-atlas-confirmed" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          )}

          <form onSubmit={handleQrSubmit} className="space-y-2">
            <label htmlFor="walk-qr-input" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
              <QrCode className="h-3.5 w-3.5 text-atlas-accent" aria-hidden="true" />
              <MessageText source="QR checkpoint code or link" />
            </label>
            <div className="flex gap-2">
              <input
                id="walk-qr-input"
                type="text"
                value={qrInput}
                onChange={(event) => {
                  setQrInput(event.target.value);
                  setError(null);
                }}
                placeholder={translate('e.g. QR-AB3-ENT or checkpoint link')}
                className="min-h-11 flex-1 rounded-xl border border-subtle bg-elevated px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-atlas-accent"
              />
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-atlas-accent px-4 text-sm font-semibold text-white hover:opacity-90"
              >
                <MessageText source="Confirm" />
              </button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">
                {error}
              </p>
            )}
          </form>

          <section className="space-y-2" aria-labelledby="walk-all-landmarks-heading">
            <h3 id="walk-all-landmarks-heading" className="text-xs font-bold uppercase tracking-wide text-ink-muted">
              <MessageText source="All campus checkpoints" />
            </h3>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                aria-label={translate('Filter landmarks')}
                placeholder={translate('Search entrances, halls, or blocks')}
                className="min-h-11 w-full rounded-xl border border-subtle bg-elevated pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-atlas-accent"
              />
            </div>
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {filteredNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(node, 'landmark_confirmation');
                    onClose();
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-3 text-left hover:bg-elevated"
                >
                  <span className="truncate text-sm font-medium text-ink-primary">{node.label}</span>
                  <span className="shrink-0 text-[11px] text-ink-muted">{node.environment}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
