import { useState } from 'react';
import { QrCode, MapPin, CheckCircle2 } from 'lucide-react';
import type { RouteNode } from '@/types/atlas';
import { parseQrCheckpointInput } from '@/engines/positioning/confidenceMachine';
import { Sheet } from '@/components/common/Sheet';
import { Button } from '@/components/common/Button';
import { HonestFallback } from '@/components/common/HonestFallback';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  open: boolean;
  nodes: RouteNode[];
  onClose: () => void;
  onConfirmNode: (node: RouteNode, source: 'qr_checkpoint' | 'manual_selection') => void;
}

export function LostRecoveryModal({ open, nodes, onClose, onConfirmNode }: Props) {
  const [qrInput, setQrInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleQrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQrCheckpointInput(qrInput);
    if (!parsed) {
      setError('Enter a valid checkpoint node ID (e.g. node-ab3-g-corridor) or QR URL.');
      return;
    }
    const matched = nodes.find((n) => n.id === parsed || n.qrCheckpointCode === parsed);
    if (!matched) {
      setError(`Checkpoint "${parsed}" not found in campus graph.`);
      return;
    }
    setError(null);
    setQrInput('');
    onConfirmNode(matched, 'qr_checkpoint');
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Confirm Your Location">
      <div className="space-y-5">
        <p className="text-xs text-ink-secondary">
          <MessageText source={"Indoors or dot drifted? Pick the nearest landmark you see or enter a door QR checkpoint to recalculate your route accurately."} /></p>

        {/* QR Checkpoint Entry */}
        <form onSubmit={handleQrSubmit} className="space-y-2">
          <label className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
            <QrCode className="h-4 w-4 text-atlas-accent" /> <MessageText source={"QR Checkpoint Code or Link"} /></label>
          <div className="flex gap-2">
            <input
              type="text"
              value={qrInput}
              onChange={(e) => {
                setQrInput(e.target.value);
                setError(null);
              }}
              placeholder="e.g. QR-AB3-ENT or node-ab3-main-ent"
              className="flex-1 rounded-lg border border-subtle bg-elevated px-3 min-h-[44px] text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-atlas-accent/40"
            />
            <Button type="submit" size="sm" className="min-h-[44px]">
              <MessageText source={"Confirm"} /></Button>
          </div>
          {error && <p className="text-xs text-red-500">{error}</p>}
          <HonestFallback message="Camera QR scanner arrives in Phase 5" />
        </form>

        {/* Landmark Selection */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-atlas-confirmed" /> <MessageText source={"Or tap a landmark you are at"} /></h3>
          <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
            {nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  onConfirmNode(node, 'manual_selection');
                  onClose();
                }}
                className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface px-3 min-h-[44px] text-left hover:bg-elevated transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink-primary truncate">{node.label}</div>
                  <div className="text-[11px] text-ink-muted capitalize">
                    {node.environment} · {node.type.replace('_', ' ')}
                  </div>
                </div>
                <CheckCircle2 className="h-4 w-4 text-ink-muted shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
