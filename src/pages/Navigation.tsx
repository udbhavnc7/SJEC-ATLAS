import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { computeRoute } from '@/engines/routing/astar';
import {
  confirmPositionAtNode,
  createUnavailablePosition,
} from '@/engines/positioning/confidenceMachine';
import type { Floor, RouteEdge, RouteNode } from '@/types/atlas';
import type { RoutePreference, UserPositionState } from '@/types/navigation';
import { RoutePlannerBar } from '@/components/navigation/RoutePlannerBar';
import { RoutePreviewCard } from '@/components/navigation/RoutePreviewCard';
import { ActiveNavHUD } from '@/components/navigation/ActiveNavHUD';
import { LostRecoveryModal } from '@/components/navigation/LostRecoveryModal';
import { usePreferences } from '@/hooks/usePreferences';

const VALID_MODES = new Set<RoutePreference>(['fastest', 'avoid_stairs', 'avoid_lifts', 'covered']);

export default function NavigationPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { prefs } = usePreferences();

  const [nodes, setNodes] = useState<RouteNode[]>([]);
  const [edges, setEdges] = useState<RouteEdge[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);

  const [isActiveNav, setIsActiveNav] = useState(false);
  const [lostModalOpen, setLostModalOpen] = useState(false);
  const [position, setPosition] = useState<UserPositionState>(() => createUnavailablePosition());

  useEffect(() => {
    Promise.all([dataService.getRouteGraph(), dataService.getAllFloors()]).then(([graph, flrs]) => {
      setNodes(graph.nodes);
      setEdges(graph.edges);
      setFloors(flrs);
      setLoading(false);
    });
  }, []);

  const defaultOrigin = 'node-main-gate';
  const defaultDest = 'node-ab3-rm-3502';

  const originId = searchParams.get('from') ?? defaultOrigin;
  const destinationId = searchParams.get('to') ?? defaultDest;
  const rawMode = searchParams.get('mode') as RoutePreference | null;
  const preference: RoutePreference =
    rawMode && VALID_MODES.has(rawMode) ? rawMode : prefs.defaultRoutePreference;

  const updateRouteParams = (next: { from?: string; to?: string; mode?: RoutePreference }) => {
    const params = new URLSearchParams();
    params.set('from', next.from ?? originId);
    params.set('to', next.to ?? destinationId);
    params.set('mode', next.mode ?? preference);
    setSearchParams(params, { replace: true });
  };

  const hasCoveredEdges = useMemo(
    () => edges.some((e) => e.connectionType === 'outdoor_path' && e.covered === true && e.verification.status === 'verified'),
    [edges]
  );

  const computedRoute = useMemo(() => {
    if (nodes.length === 0) return null;
    return computeRoute(nodes, edges, originId, destinationId, preference);
  }, [nodes, edges, originId, destinationId, preference]);

  const handleConfirmNode = (node: RouteNode, source: 'qr_checkpoint' | 'manual_selection') => {
    setPosition(confirmPositionAtNode(node, source));
    updateRouteParams({ from: node.id });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-4 space-y-4" aria-label="Loading route planner">
        <div className="h-5 w-16 rounded skeleton-shimmer" />
        <div className="h-36 rounded-card skeleton-shimmer" />
        <div className="h-48 rounded-card skeleton-shimmer" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <h1 className="text-lg font-bold text-ink-primary">Campus Directions</h1>
        <div className="w-12" />
      </div>

      <RoutePlannerBar
        nodes={nodes}
        originId={originId}
        destinationId={destinationId}
        preference={preference}
        hasCoveredEdges={hasCoveredEdges}
        onChangeOrigin={(from) => updateRouteParams({ from })}
        onChangeDestination={(to) => updateRouteParams({ to })}
        onSwap={() => updateRouteParams({ from: destinationId, to: originId })}
        onChangePreference={(mode) => updateRouteParams({ mode })}
      />

      {computedRoute && (
        <RoutePreviewCard
          route={computedRoute}
          onStartNavigation={() => setIsActiveNav(true)}
        />
      )}

      {isActiveNav && computedRoute && (
        <ActiveNavHUD
          route={computedRoute}
          nodes={nodes}
          floors={floors}
          position={position}
          onConfirmFloor={(node) => setPosition(confirmPositionAtNode(node, 'manual_selection'))}
          onOpenLostModal={() => setLostModalOpen(true)}
          onStop={() => setIsActiveNav(false)}
        />
      )}

      <LostRecoveryModal
        open={lostModalOpen}
        nodes={nodes}
        onClose={() => setLostModalOpen(false)}
        onConfirmNode={handleConfirmNode}
      />
    </div>
  );
}
