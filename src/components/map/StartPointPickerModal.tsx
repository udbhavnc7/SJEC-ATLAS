import { CheckCircle2, MapPin, X } from 'lucide-react';
import type { RouteNode } from '@/types/atlas';
import { Sheet } from '@/components/common/Sheet';
import { Button } from '@/components/common/Button';
import { HonestFallback } from '@/components/common/HonestFallback';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  open: boolean;
  nodes: RouteNode[];
  currentStartNodeId?: string;
  onSelectStartNode: (nodeId: string) => void;
  onClearStartNode: () => void;
  onClose: () => void;
}

const CURATED_IDS = new Set([
  'node-main-gate',
  'node-ab1-main-ent',
  'node-ab2-main-ent',
  'node-ab3-main-ent',
  'node-central-plaza',
  'node-lassi-cafe',
]);

export function StartPointPickerModal({
  open,
  nodes,
  currentStartNodeId,
  onSelectStartNode,
  onClearStartNode,
  onClose,
}: Props) {
  const curated = nodes.filter((n) => CURATED_IDS.has(n.id));
  const others = nodes.filter((n) => !CURATED_IDS.has(n.id));
  const ordered = [...curated, ...others];

  return (
    <Sheet open={open} onClose={onClose} title="Set Your Starting Point">
      <div className="space-y-4">
        <p className="text-xs text-ink-secondary">
          <MessageText source={"GPS off or indoors? Pick a nearby SJEC landmark to anchor your starting location without sharing device GPS."} /></p>

        <HonestFallback message="Live GPS & QR camera scan arrive in Phase 5" />

        {currentStartNodeId && (
          <Button
            variant="outline"
            size="sm"
            className="w-full min-h-[44px]"
            onClick={() => {
              onClearStartNode();
              onClose();
            }}
          >
            <X className="h-4 w-4" /> <MessageText source={"Clear Starting Point"} /></Button>
        )}

        <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto">
          {ordered.map((node) => {
            const active = node.id === currentStartNodeId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  onSelectStartNode(node.id);
                  onClose();
                }}
                className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface px-3 min-h-[48px] text-left hover:bg-elevated transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="h-4 w-4 text-atlas-confirmed shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink-primary truncate">{node.label}</div>
                    <div className="text-[11px] text-ink-muted capitalize">
                      {node.environment} · {node.type.replace('_', ' ')}
                    </div>
                  </div>
                </div>
                {active && <CheckCircle2 className="h-4 w-4 text-atlas-confirmed shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
