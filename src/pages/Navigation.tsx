import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { computeRoute } from '@/engines/routing/astar';
import {
  applyOutdoorGpsReading,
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
import { searchAliases } from '@/data/aliases';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceAliases, getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';

const VALID_MODES = new Set<RoutePreference>(['fastest', 'avoid_stairs', 'avoid_lifts', 'covered']);

export default function NavigationPage() {
  const { locale } = useLocale();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { prefs } = usePreferences();

  const [nodes, setNodes] = useState<RouteNode[]>([]);
  const [edges, setEdges] = useState<RouteEdge[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [destinationOptions, setDestinationOptions] = useState<Array<{ id: string; label: string; aliases: string[] }>>([]);
  const [loading, setLoading] = useState(true);

  const [isActiveNav, setIsActiveNav] = useState(false);
  const [lostModalOpen, setLostModalOpen] = useState(false);
  const [position, setPosition] = useState<UserPositionState>(() => createUnavailablePosition());
  const [locationMessage, setLocationMessage] = useState('');

  useEffect(() => {
    Promise.all([dataService.getRouteGraph(), dataService.getAllFloors(), dataService.getPlaces()]).then(([graph, flrs, places]) => {
      setNodes(graph.nodes);
      setEdges(graph.edges);
      setFloors(flrs);
      const options = new Map(graph.nodes.map((node) => [node.id, { id: node.id, label: node.label, aliases: [] as string[] }]));
      for (const place of places) {
        if (place.routeNodeId && options.has(place.routeNodeId)) {
          const current = options.get(place.routeNodeId)!;
          const localizedName = getLocalizedPlaceName(place, locale);
          options.set(place.routeNodeId, {
            ...current,
            label: localizedName,
            aliases: [...current.aliases, ...(localizedName !== place.name ? [place.name] : []), ...getLocalizedPlaceAliases(place, locale)],
          });
        }
      }
      for (const alias of searchAliases) {
        const place = places.find((candidate) => candidate.id === alias.entityId || candidate.id === `plc-${alias.entityId}`);
        const roomNode = alias.entityType === 'room' ? graph.nodes.find((node) => node.id.endsWith(alias.entityId)) : undefined;
        const routeNodeId = place?.routeNodeId ?? roomNode?.id;
        if (!routeNodeId || !options.has(routeNodeId)) continue;
        const current = options.get(routeNodeId)!;
        options.set(routeNodeId, { ...current, aliases: [...current.aliases, ...alias.aliases, ...alias.needTags] });
      }
      setDestinationOptions([...options.values()]);
      setLoading(false);
    });
  }, [locale]);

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

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage('Location is unavailable in this browser. Choose a starting point from the list.');
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const reading = applyOutdoorGpsReading({ lat: coords.latitude, lng: coords.longitude }, coords.accuracy);
      setPosition(reading.state);
      if (!reading.isOnCampus || reading.state.confidence !== 'estimated') {
        setLocationMessage('Could not confirm an accurate campus location. Choose a starting point from the list.');
        return;
      }
      const candidates = nodes.filter((node) => node.environment === 'outdoor' && node.coordinates);
      const nearest = candidates.reduce<RouteNode | null>((best, node) => {
        if (!node.coordinates) return best;
        const d = Math.hypot((node.coordinates.lng - coords.longitude) * 108000, (node.coordinates.lat - coords.latitude) * 111320);
        if (!best?.coordinates) return node;
        const bd = Math.hypot((best.coordinates.lng - coords.longitude) * 108000, (best.coordinates.lat - coords.latitude) * 111320);
        return d < bd ? node : best;
      }, null);
      if (!nearest) return;
      updateRouteParams({ from: nearest.id });
      setLocationMessage(`Location estimated near ${nearest.label}; route starts from the nearest mapped path.`);
    }, () => setLocationMessage('Location permission was unavailable. Choose a starting point from the list.'), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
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
          <ArrowLeft className="h-4 w-4" /> <MessageText source={"Back"} /></button>
        <h1 className="text-lg font-bold text-ink-primary"><MessageText source={"Campus Directions"} /></h1>
        <div className="w-12" />
      </div>

      <RoutePlannerBar
        nodes={nodes}
        destinationOptions={destinationOptions}
        originId={originId}
        destinationId={destinationId}
        preference={preference}
        hasCoveredEdges={hasCoveredEdges}
        onChangeOrigin={(from) => updateRouteParams({ from })}
        onChangeDestination={(to) => updateRouteParams({ to })}
        onSwap={() => updateRouteParams({ from: destinationId, to: originId })}
        onChangePreference={(mode) => updateRouteParams({ mode })}
        onUseMyLocation={handleUseMyLocation}
      />

      {locationMessage && <p className="px-1 text-xs text-ink-muted" role="status">{locationMessage}</p>}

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
