import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  ChevronUp,
  ChevronDown,
  PanelRightClose,
  PanelRightOpen,
  Building2,
  Navigation,
  CheckCircle2,
  X,
  ArrowLeft,
  Box,
  Map as MapIcon,
} from 'lucide-react';
import { dataService } from '@/services/dataService';
import { parseFloorSvgTo3D, type ParsedFloorLayout3D } from '@/engines/mapping/floorSvgTo3D';
import type { Building, CampusPlace, Floor, PlaceCategory, Room, RouteEdge, RouteNode } from '@/types/atlas';
import { Campus3DCanvas } from '@/components/map/Campus3DCanvas';
import { CampusMap } from '@/components/map/CampusMap';
import { CategoryChips } from '@/components/map/CategoryChips';
import { FloorSpaceBreakdown } from '@/components/map/FloorSpaceBreakdown';
import { StartPointPickerModal } from '@/components/map/StartPointPickerModal';
import { PlacePreviewCard } from '@/components/places/PlacePreviewCard';
import { PlaceCard } from '@/components/places/PlaceCard';
import { ThemeModeSwitch } from '@/components/common/ThemeModeSwitch';
import { useThemeContext } from '@/contexts/ThemeContext';
import { Sheet } from '@/components/common/Sheet';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useUrlSync } from '@/hooks/useUrlSync';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { cn, resolvePublicAssetUrl } from '@/lib/utils';
import { computeRoute } from '@/engines/routing/astar';
import { searchAliases } from '@/data/aliases';
import { MapDirectionsPanel } from '@/components/navigation/MapDirectionsPanel';
import type { ComputedRoute, RoutePreference } from '@/types/navigation';
import type { DirectionLanguage } from '@/engines/routing/directionTranslations';
import { useUiV2Shell } from '@/ui-v2/ShellContext';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceAliases, getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';

type MobileSheetSnap = 'collapsed' | 'half' | 'full';

export default function Explore() {
  const navigate = useNavigate();
  const { locale } = useLocale();
  const { nightMode } = useThemeContext();
  const inUiV2Shell = useUiV2Shell();
  const {
    state: urlState,
    updateState,
    toggleCategory,
    clearCategories,
    selectPlace,
    selectBuilding,
    setStartNodeId,
  } = useUrlSync();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [routeNodes, setRouteNodes] = useState<RouteNode[]>([]);
  const [routeEdges, setRouteEdges] = useState<RouteEdge[]>([]);
  const [routeDestinations, setRouteDestinations] = useState<Array<{ id: string; label: string; aliases: string[] }>>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [selectedFloorId, setSelectedFloorId] = useState<string | undefined>();
  const [selectedRoomId, setSelectedRoomId] = useState<string | undefined>();
  const [floorLayout, setFloorLayout] = useState<ParsedFloorLayout3D | null>(null);

  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [isDesktopLayout, setIsDesktopLayout] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [mobileSnap, setMobileSnap] = useState<MobileSheetSnap>('collapsed');
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(Boolean(urlState.directionsOpen && urlState.routeToNodeId));
  const [routeOriginId, setRouteOriginId] = useState(urlState.routeFromNodeId ?? urlState.startNodeId ?? 'node-main-gate');
  const [routeDestinationId, setRouteDestinationId] = useState(urlState.routeToNodeId ?? 'node-ab3-rm-3502');
  const [routePreference, setRoutePreference] = useState<RoutePreference>(urlState.routeMode ?? 'fastest');
  const [directionsLanguage, setDirectionsLanguage] = useState<DirectionLanguage>(() =>
    (localStorage.getItem('atlas-directions-language') as DirectionLanguage | null) ?? 'en'
  );
  const [routeStatusMessage, setRouteStatusMessage] = useState('');

  useEffect(() => {
    if (!urlState.directionsOpen || !urlState.routeToNodeId) return;
    setDirectionsOpen(true);
    setDesktopPanelOpen(true);
    setMobileSnap('full');
    setViewMode('2d');
  }, [urlState.directionsOpen, urlState.routeToNodeId]);

  useEffect(() => {
    const updateLayout = () => setIsDesktopLayout(window.innerWidth >= 1024);
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  useEffect(() => {
    Promise.all([
      dataService.getBuildings(),
      dataService.getAllFloors(),
      dataService.getAllRooms(),
      dataService.getPlaces(),
      dataService.getRouteGraph(),
    ]).then(([blds, flrs, rms, plcs, graph]) => {
      setBuildings(blds);
      setFloors(flrs);
      setRooms(rms);
      setPlaces(plcs);
      setRouteNodes(graph.nodes);
      setRouteEdges(graph.edges);
      const destinations = new Map(graph.nodes.map((node) => [node.id, { id: node.id, label: node.label, aliases: [] as string[] }]));
      const plcsById = new Map(plcs.map((item) => [item.id, item]));
      const plcsByRoomId = new Map(plcs.filter((item) => item.roomId).map((item) => [item.roomId!, item]));
      const rmsById = new Map(rms.map((item) => [item.id, item]));
      const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));

      for (const place of plcs) {
        if (!place.routeNodeId || !destinations.has(place.routeNodeId)) continue;
        const current = destinations.get(place.routeNodeId)!;
        const localizedName = getLocalizedPlaceName(place, locale);
        destinations.set(place.routeNodeId, {
          ...current,
          label: localizedName,
          aliases: [...current.aliases, ...(localizedName !== place.name ? [place.name] : []), ...getLocalizedPlaceAliases(place, locale)],
        });
      }
      for (const alias of searchAliases) {
        const place = plcsById.get(alias.entityId) ?? plcsById.get(`plc-${alias.entityId}`);
        const room = alias.entityType === 'room' ? rmsById.get(alias.entityId) : undefined;
        const roomPlace = room ? plcsByRoomId.get(room.id) : undefined;
        const roomNode = room?.entranceNodeId ? nodesById.get(room.entranceNodeId) : undefined;
        const nodeId = place?.routeNodeId ?? roomNode?.id ?? roomPlace?.routeNodeId;
        if (!nodeId || !destinations.has(nodeId)) continue;
        const current = destinations.get(nodeId)!;
        destinations.set(nodeId, { ...current, aliases: [...current.aliases, ...alias.aliases, ...alias.needTags] });
      }
      setRouteDestinations([...destinations.values()]);
      setLoading(false);
    });
  }, [locale]);

  useEffect(() => {
    if (urlState.placeId) {
      dataService.getPlaceById(urlState.placeId).then((p) => {
        setSelectedPlace(p ?? null);
        setSelectedBuilding(null);
        if (p) addRecent(p.id);
      });
    } else if (urlState.buildingId) {
      dataService.getBuildingById(urlState.buildingId).then((b) => {
        setSelectedBuilding(b ?? null);
        setSelectedPlace(null);
        if (b) {
          setDesktopPanelOpen(true);
          setMobileSnap((prev) => (prev === 'collapsed' ? 'half' : prev));
        }
      });
    } else {
      setSelectedPlace(null);
      setSelectedBuilding(null);
      setSelectedFloorId(undefined);
      setSelectedRoomId(undefined);
      setFloorLayout(null);
    }
  }, [urlState.placeId, urlState.buildingId, addRecent]);

  const buildingFloors = useMemo(() => {
    if (!selectedBuilding) return [];
    return floors
      .filter((f) => f.buildingId === selectedBuilding.id)
      .sort((a, b) => a.levelOrder - b.levelOrder);
  }, [floors, selectedBuilding]);

  // Default to first mapped floor when selecting a building
  useEffect(() => {
    if (!selectedBuilding) return;
    if (buildingFloors.length === 0) {
      setSelectedFloorId(undefined);
      return;
    }
    setSelectedFloorId((prev) => {
      if (prev && buildingFloors.some((f) => f.id === prev)) return prev;
      return (buildingFloors.find((f) => f.svgAssetPath) ?? buildingFloors[0]).id;
    });
    setSelectedRoomId(undefined);
  }, [selectedBuilding, buildingFloors]);

  const activeFloor = useMemo(
    () => buildingFloors.find((f) => f.id === selectedFloorId),
    [buildingFloors, selectedFloorId]
  );

  const floorRooms = useMemo(() => {
    if (!activeFloor) return [];
    return rooms.filter((r) => r.floorId === activeFloor.id);
  }, [rooms, activeFloor]);

  // Parse active floor SVG into 3D rooms & area proportions
  useEffect(() => {
    if (!activeFloor?.svgAssetPath) {
      setFloorLayout(null);
      return;
    }
    let cancelled = false;
    fetch(resolvePublicAssetUrl(activeFloor.svgAssetPath))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('SVG fetch failed'))))
      .then((svgText) => {
        if (!cancelled) {
          setFloorLayout(parseFloorSvgTo3D(svgText, floorRooms));
        }
      })
      .catch(() => {
        if (!cancelled) setFloorLayout(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFloor?.id, activeFloor?.svgAssetPath, floorRooms]);

  const startNode = useMemo(
    () => (urlState.startNodeId ? routeNodes.find((n) => n.id === urlState.startNodeId) : undefined),
    [routeNodes, urlState.startNodeId]
  );

  const activeRoute = useMemo<ComputedRoute | null>(() => {
    if (!directionsOpen || routeNodes.length === 0 || !routeDestinationId) return null;
    return computeRoute(routeNodes, routeEdges, routeOriginId, routeDestinationId, routePreference);
  }, [directionsOpen, routeNodes, routeEdges, routeOriginId, routeDestinationId, routePreference]);

  const openDirections = useCallback((destinationId?: string) => {
    const fromNodeId = urlState.startNodeId ?? urlState.routeFromNodeId ?? routeOriginId ?? 'node-main-gate';
    const toNodeId = destinationId ?? routeDestinationId;
    setRouteOriginId(fromNodeId);
    if (toNodeId) setRouteDestinationId(toNodeId);
    setDirectionsOpen(true);
    setDesktopPanelOpen(true);
    setMobileSnap('full');
    setViewMode('2d');
    updateState({ directionsOpen: true, routeFromNodeId: fromNodeId, routeToNodeId: toNodeId });
  }, [routeDestinationId, routeOriginId, updateState, urlState.routeFromNodeId, urlState.startNodeId]);

  const changeRouteOrigin = useCallback((id: string) => {
    setRouteOriginId(id);
    updateState({ routeFromNodeId: id || undefined });
  }, [updateState]);

  const changeRouteDestination = useCallback((id: string) => {
    setRouteDestinationId(id);
    updateState({ routeToNodeId: id || undefined });
  }, [updateState]);

  const changeRoutePreference = useCallback((preference: RoutePreference) => {
    setRoutePreference(preference);
    updateState({ routeMode: preference });
  }, [updateState]);

  const useCurrentLocationForRoute = useCallback(() => {
    if (!navigator.geolocation) {
      setRouteStatusMessage('Location is unavailable here. Choose a mapped starting point instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const candidates = routeNodes.filter((node) => node.environment === 'outdoor' && node.coordinates);
      let nearest: RouteNode | undefined;
      let shortest = Infinity;
      for (const node of candidates) {
        const distance = Math.hypot((node.coordinates!.lng - coords.longitude) * 108000, (node.coordinates!.lat - coords.latitude) * 111320);
        if (distance < shortest) { shortest = distance; nearest = node; }
      }
      if (!nearest || shortest > 500) {
        setRouteStatusMessage('No nearby mapped route point was found. Choose a starting point instead.');
        return;
      }
      setRouteOriginId(nearest.id);
      setRouteStatusMessage(`Location estimated near ${nearest.label}. Route starts at the nearest mapped point.`);
    }, () => setRouteStatusMessage('Location permission was unavailable. Choose a mapped starting point instead.'), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }, [routeNodes]);

  const filteredPlaces = useMemo(() => {
    if (urlState.categories.length === 0) return places;
    return places.filter((p) => urlState.categories.includes(p.category));
  }, [places, urlState.categories]);

  const buildingPlaces = useMemo(() => {
    if (!selectedBuilding) return [];
    return places.filter((p) => p.buildingId === selectedBuilding.id);
  }, [places, selectedBuilding]);

  const handleSelectPlace = useCallback(
    (placeId: string) => {
      selectPlace(placeId);
    },
    [selectPlace]
  );

  const handleSelectBuilding = useCallback(
    (buildingId: string | undefined) => {
      selectBuilding(buildingId);
    },
    [selectBuilding]
  );

  const cycleMobileSnap = useCallback(() => {
    setMobileSnap((prev) =>
      prev === 'collapsed' ? 'half' : prev === 'half' ? 'full' : 'collapsed'
    );
  }, []);

  const listTitle = selectedBuilding
    ? `${selectedBuilding.abbreviation} · Floors & Rooms`
    : urlState.categories.length > 0
    ? `${filteredPlaces.length} matching place${filteredPlaces.length === 1 ? '' : 's'}`
    : `Explore campus (${places.length})`;

  const renderBuildingInspector = () => {
    if (!selectedBuilding) return null;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleSelectBuilding(undefined)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-atlas-accent hover:underline min-h-[36px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> <MessageText source={"All Campus"} /></button>
          <VerificationBadge status={selectedBuilding.verification.status} compact />
        </div>

        <div>
          <h3 className="text-base font-bold text-ink-primary">{selectedBuilding.name}</h3>
          {selectedBuilding.description && (
            <p className="mt-0.5 text-xs text-ink-secondary">{selectedBuilding.description}</p>
          )}
        </div>

        {/* Floor Buttons */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            <MessageText source={"Mapped levels ("} />{buildingFloors.length})
          </span>
          {buildingFloors.length > 0 ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Building floors">
              {buildingFloors.map((flr) => {
                const active = flr.id === selectedFloorId;
                return (
                  <button
                    key={flr.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedFloorId(flr.id);
                      setSelectedRoomId(undefined);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg px-3 min-h-[40px] text-xs font-semibold transition-colors border',
                      active
                        ? 'border-atlas-accent bg-atlas-accent text-white shadow-sm'
                        : 'border-subtle bg-elevated/70 text-ink-primary hover:bg-elevated'
                    )}
                  >
                    <span>{flr.shortLabel}</span>
                    <span className={cn('font-normal', active ? 'text-white/90' : 'text-ink-muted')}>
                      {flr.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-muted italic"><MessageText source={"Indoor floor plans pending campus survey."} /></p>
          )}
        </div>

        {/* Room & Space Breakdown for active floor */}
        {activeFloor && (
          <FloorSpaceBreakdown
            floor={activeFloor}
            layout={floorLayout}
            rooms={floorRooms}
            selectedRoomId={selectedRoomId}
            onSelectRoom={(rmId) => setSelectedRoomId(rmId)}
          />
        )}

        {/* Building CTAs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-subtle">
          <Button
            size="sm"
            className="min-h-[42px]"
            onClick={() =>
              navigate(
                activeFloor
                  ? `/building/${selectedBuilding.id}?floor=${activeFloor.id}${selectedRoomId ? `&room=${selectedRoomId}` : ''}`
                  : `/building/${selectedBuilding.id}`
              )
            }
          >
            <Building2 className="h-4 w-4" /> <MessageText source={"Full Floor View"} /></Button>
          {selectedBuilding.entranceNodeIds[0] && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-[42px]"
              onClick={() => openDirections(selectedBuilding.entranceNodeIds[0])}
            >
              <Navigation className="h-4 w-4" /> <MessageText source={"Directions"} /></Button>
          )}
        </div>

        {buildingPlaces.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-subtle">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <MessageText source={"Destinations in"} afterSpace />{selectedBuilding.abbreviation}
            </span>
            <div className="flex flex-col gap-1.5">
              {buildingPlaces.map((bp) => (
                <PlaceCard
                  key={bp.id}
                  place={bp}
                  isSaved={isSaved(bp.id)}
                  onToggleSave={(e) => {
                    e.preventDefault();
                    toggleSave(bp.id);
                  }}
                  compact
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDiscoveryList = (compact?: boolean) => {
    if (selectedBuilding) return renderBuildingInspector();
    if (loading) {
      return (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 rounded-card skeleton-shimmer" />
          ))}
        </div>
      );
    }
    if (filteredPlaces.length === 0) {
      return (
        <EmptyState
          title="No places match this filter"
          description="Try clearing category filters or search across the whole campus."
          className="py-8"
        >
          <Button variant="outline" size="sm" onClick={clearCategories}>
            <MessageText source={"Show all places"} /></Button>
        </EmptyState>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        {buildings.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              <MessageText source={"Campus Blocks (Inspect Floors)"} /></span>
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)]">
              {buildings.slice(0, 10).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectBuilding(b.id)}
                  className={cn(
                    'shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    b.hasIndoorMap
                      ? 'border-atlas-accent/35 bg-elevated/80 text-ink-primary hover:border-atlas-accent hover:bg-atlas-accent/10'
                      : 'border-subtle bg-surface text-ink-secondary hover:bg-elevated'
                  )}
                >
                  {b.abbreviation} · {b.storeyCount ?? b.floorIds.length}<MessageText source={"F"} /></button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {filteredPlaces.map((p) => (
            <PlaceCard
              key={p.id}
              place={p}
              isSaved={isSaved(p.id)}
              onToggleSave={(e) => {
                e.preventDefault();
                toggleSave(p.id);
              }}
              compact={compact}
            />
          ))}
        </div>
      </div>
    );
  };

  const closeDirections = useCallback(() => {
    setDirectionsOpen(false);
    setRouteStatusMessage('');
    setMobileSnap('collapsed');
    updateState({ directionsOpen: false, routeFromNodeId: undefined, routeToNodeId: undefined, routeMode: undefined });
  }, [updateState]);

  useEffect(() => {
    if (!directionsOpen || startPickerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDirections();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [directionsOpen, startPickerOpen, closeDirections]);

  const renderDirectionsPanel = () => (
    <>
      <MapDirectionsPanel
        nodes={routeNodes}
        floors={floors}
        destinations={routeDestinations}
        originId={routeOriginId}
        destinationId={routeDestinationId}
        preference={routePreference}
        route={activeRoute}
        language={directionsLanguage}
        onOriginChange={changeRouteOrigin}
        onDestinationChange={changeRouteDestination}
        onPreferenceChange={changeRoutePreference}
        onLanguageChange={(language) => {
          setDirectionsLanguage(language);
          localStorage.setItem('atlas-directions-language', language);
        }}
        onUseMyLocation={useCurrentLocationForRoute}
        onClose={closeDirections}
      />
      {routeStatusMessage && <p role="status" className="px-3 pb-3 text-[11px] text-ink-muted">{routeStatusMessage}</p>}
    </>
  );

  return (
    <div className="relative flex h-full w-full flex-col lg:flex-row overflow-hidden">
        {/* Full-bleed Edge-to-Edge 3D / 2D Canvas */}
      <div className="relative flex-1 min-h-0 min-w-0">
        {/* Top Floating Controls */}
        <div className={cn('pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-col gap-2 lg:top-4', inUiV2Shell && 'atlas-v2-map-toolbar')}>
          <div className={cn('pointer-events-auto flex flex-wrap items-center justify-between gap-2', inUiV2Shell && 'atlas-v2-map-toolbar__row')}>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {!inUiV2Shell && <h1 className="text-base font-bold text-ink-primary tracking-tight lg:hidden rounded-xl bg-surface px-2.5 py-1 shadow-sm border border-subtle">
                <MessageText source={"SJEC ATLAS"} /></h1>}
              {startNode ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-green-300/60 bg-green-50 dark:border-green-800/60 dark:bg-green-950/90 px-2.5 py-1 text-xs font-medium text-atlas-confirmed shadow-sm">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setStartPickerOpen(true)}
                    className="truncate max-w-[190px] hover:underline"
                  >
                    {inUiV2Shell ? startNode.label : `Start: ${startNode.label}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStartNodeId(undefined)}
                    aria-label="Clear starting point"
                    className="ml-0.5 rounded-full p-0.5 hover:bg-green-200/40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setStartPickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary shadow-sm hover:bg-elevated"
                >
                  <MapPin className="h-3 w-3 text-ink-muted" />
                  {inUiV2Shell ? 'Set start' : 'Location unavailable · Set start'}
                </button>
              )}
            </div>

            <div className={cn('flex items-center gap-2', inUiV2Shell && 'atlas-v2-map-toolbar__actions')}>
              <button
                type="button"
                onClick={() => openDirections()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-xs font-semibold text-ink-primary shadow-sm hover:border-atlas-accent/50"
              >
                <Navigation className="h-3.5 w-3.5 text-atlas-accent" /> <MessageText source={"Directions"} /></button>
              {inUiV2Shell ? (
                <button
                  type="button"
                  onClick={() => setViewMode((current) => current === '3d' ? '2d' : '3d')}
                  aria-label={`Switch to ${viewMode === '3d' ? '2D map' : '3D campus'}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-xs font-semibold text-ink-primary shadow-md"
                >
                  {viewMode === '3d' ? <MapIcon className="h-3.5 w-3.5" /> : <Box className="h-3.5 w-3.5" />}
                  {viewMode === '3d' ? '2D Map' : '3D Campus'}
                </button>
              ) : <div className="inline-flex rounded-full border border-subtle bg-surface p-1 shadow-md">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                    viewMode === '3d' ? 'bg-atlas-accent text-white' : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  <Box className="h-3.5 w-3.5" /> <MessageText source={"3D Campus"} /></button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                    viewMode === '2d' ? 'bg-atlas-accent text-white' : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  <MapIcon className="h-3.5 w-3.5" /> <MessageText source={"2D Map"} /></button>
              </div>}

              <ThemeModeSwitch />

              {!desktopPanelOpen && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDesktopPanelOpen(true)}
                  className="hidden lg:inline-flex min-h-[38px] shadow-sm bg-surface"
                  aria-label="Open discovery panel"
                >
                  <PanelRightOpen className="h-4 w-4" /> <MessageText source={"Panel"} /></Button>
              )}
            </div>
          </div>

          {!inUiV2Shell && (
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-subtle bg-surface px-4 min-h-[48px] text-left shadow-md transition-colors hover:border-atlas-accent/40 lg:hidden"
            >
              <Search className="h-5 w-5 text-ink-muted shrink-0" />
              <span className="text-sm text-ink-muted"><MessageText source={"Where do you want to go?"} /></span>
            </button>
          )}

          {!isDesktopLayout && <div className="pointer-events-auto lg:hidden">
            <CategoryChips
              selected={urlState.categories}
              onToggle={toggleCategory}
              onClearAll={clearCategories}
              scroll
            />
          </div>}
        </div>

        {/* Full-bleed 3D Blender + Three.js Campus OR 2D MapLibre Map */}
        <div className="h-full w-full pb-20 lg:pb-0">
          {viewMode === '3d' ? (
            <Campus3DCanvas
              buildings={buildings}
              places={places}
              floors={floors}
              selectedCategories={urlState.categories}
              selectedPlaceId={urlState.placeId}
              selectedBuildingId={urlState.buildingId}
              selectedFloorId={selectedFloorId}
              selectedRoomId={selectedRoomId}
              floorLayout={floorLayout}
              onSelectPlace={handleSelectPlace}
              onSelectBuilding={handleSelectBuilding}
              onSelectFloor={(fid) => {
                setSelectedFloorId(fid);
                setSelectedRoomId(undefined);
              }}
              onSelectRoom={(rid) => setSelectedRoomId(rid)}
              onOpenStartPicker={() => setStartPickerOpen(true)}
              onSwitchTo2DMap={() => setViewMode('2d')}
              leftInsetPx={0}
              nightMode={nightMode}
            />
          ) : (
            <CampusMap
              buildings={buildings}
              places={places}
              routeNodes={routeNodes}
              activeRoute={directionsOpen ? activeRoute : null}
              selectedCategories={urlState.categories}
              selectedPlaceId={urlState.placeId}
              selectedBuildingId={urlState.buildingId}
              startNode={startNode}
              onSelectPlace={handleSelectPlace}
              onSelectBuilding={(id) => handleSelectBuilding(id)}
              onOpenStartPicker={() => setStartPickerOpen(true)}
            />
          )}
        </div>
      </div>

      {/* Desktop Contextual Side Panel (Docked Left Architecture matching navigator layout) */}
      {desktopPanelOpen && (
        <aside
          aria-label="Campus places discovery panel"
          className="hidden lg:order-first lg:flex lg:h-full lg:w-[348px] xl:w-[368px] lg:shrink-0 z-20 flex-col overflow-hidden border-r border-subtle bg-surface shadow-sm"
        >
          <div className="border-b border-subtle/70 px-3.5 pb-2.5 pt-3">
            {!inUiV2Shell && <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-atlas-accent/10 text-atlas-accent">
                  <Building2 className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold tracking-tight text-ink-primary"><MessageText source={"SJEC ATLAS"} /></h1>
                  <p className="text-[11px] text-ink-muted"><MessageText source={"Vamanjoor · Campus guide"} /></p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#22c55e]" /> <MessageText source={"Live"} /></span>
            </div>}
            {!inUiV2Shell && (
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-subtle/80 bg-canvas/85 px-3 text-left shadow-inner transition-colors hover:border-atlas-accent/40"
              >
                <Search className="h-4 w-4 text-ink-muted" />
                <span className="flex-1 text-xs text-ink-muted"><MessageText source={"Search campus places"} /></span>
              </button>
            )}
            {!selectedBuilding && isDesktopLayout && (
              <div className={cn(!inUiV2Shell && 'mt-2.5')}>
                <div role="group" aria-label="Detailed category filters" className="sr-only">
                  {[
                    ['food', 'Food & Dining'],
                    ['shop', 'Shops & Services'],
                    ['department', 'Academic Departments'],
                    ['lab', 'Labs & Classrooms'],
                    ['hall', 'Halls & Venues'],
                    ['facility', 'Facilities'],
                  ].map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        aria-label={label}
                        checked={urlState.categories.includes(key as PlaceCategory)}
                        onChange={() => toggleCategory(key as PlaceCategory)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <CategoryChips selected={urlState.categories} onToggle={toggleCategory} onClearAll={clearCategories} scroll />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div className="min-w-0">
              <h2 className="truncate text-[13px] font-semibold text-ink-primary">{listTitle}</h2>
              <p className="text-[10px] text-ink-muted"><MessageText source={"Explore places and campus blocks"} /></p>
            </div>
            <button
              type="button"
              onClick={() => setDesktopPanelOpen(false)}
              aria-label="Collapse discovery panel"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">{directionsOpen ? renderDirectionsPanel() : renderDiscoveryList(true)}</div>
        </aside>
      )}

      {/* Mobile Expandable Snap-Point Bottom Sheet */}
      <section
        aria-label="Campus places sheet"
        className={cn(
          'lg:hidden fixed left-0 right-0 bottom-[56px] z-20 flex flex-col rounded-t-sheet border-t border-subtle bg-surface shadow-xl transition-[height] duration-200 ease-out group',
          mobileSnap === 'collapsed' && 'h-20',
          mobileSnap === 'half' && 'h-[48vh]',
          mobileSnap === 'full' && 'h-[78vh]'
        )}
      >
        <button
          type="button"
          onClick={cycleMobileSnap}
          aria-label={`Toggle places sheet (${mobileSnap})`}
          className="flex w-full flex-col items-center gap-1.5 px-4 pt-2.5 pb-2.5 text-left"
        >
          <span className="h-1 w-8 rounded-full bg-ink-muted/25" />
          <div className="flex w-full items-center justify-between">
            <span className="text-sm font-semibold text-ink-primary truncate">{listTitle}</span>
            <span className="inline-flex items-center gap-1 text-xs text-atlas-accent font-medium shrink-0">
              {mobileSnap === 'full' ? (
                <>
                  <MessageText source={"Collapse"} afterSpace /><ChevronDown className="h-4 w-4" />
                </>
              ) : (
                <>
                  {mobileSnap === 'collapsed' ? 'Expand' : 'Full list'} <ChevronUp className="h-4 w-4" />
                </>
              )}
            </span>
          </div>
        </button>
        {mobileSnap !== 'collapsed' && (
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">{directionsOpen ? renderDirectionsPanel() : renderDiscoveryList(false)}</div>
        )}
      </section>

      {/* Compact Place Preview Sheet */}
      <Sheet
        open={!!selectedPlace}
        onClose={() => selectPlace(undefined)}
        title={selectedPlace?.name}
      >
        {selectedPlace && (
          <PlacePreviewCard
            place={selectedPlace}
            isSaved={isSaved(selectedPlace.id)}
            startNodeId={urlState.startNodeId}
            onToggleSave={() => toggleSave(selectedPlace.id)}
            onSetAsStart={
              selectedPlace.routeNodeId
                ? () =>
                    updateState({
                      startNodeId: selectedPlace.routeNodeId,
                      placeId: undefined,
                      buildingId: undefined,
                    })
                : undefined
            }
            onClose={() => selectPlace(undefined)}
            onGetDirections={selectedPlace.routeNodeId ? () => {
              openDirections(selectedPlace.routeNodeId);
              selectPlace(undefined);
            } : undefined}
          />
        )}
      </Sheet>

      {/* Manual Starting Point Picker Modal */}
      <StartPointPickerModal
        open={startPickerOpen}
        nodes={routeNodes}
        currentStartNodeId={urlState.startNodeId}
        onSelectStartNode={(id) => setStartNodeId(id)}
        onClearStartNode={() => setStartNodeId(undefined)}
        onClose={() => setStartPickerOpen(false)}
      />
    </div>
  );
}
