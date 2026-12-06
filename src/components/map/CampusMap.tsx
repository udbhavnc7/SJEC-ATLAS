import { useEffect, useMemo, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Building, CampusPlace, PlaceCategory, RouteNode } from '@/types/atlas';
import {
  DEFAULT_CAMPUS_CENTER,
  DEFAULT_CAMPUS_ZOOM,
  SJEC_MAX_BOUNDS,
  buildBuildingsGeoJson,
  buildCampusSceneGeoJson,
  buildEntrancesGeoJson,
  buildOfflineFallbackStyle,
  buildPlacesGeoJson,
  buildStartPointGeoJson,
  type CampusSceneJsonPayload,
} from '@/engines/mapping/geojsonBuilders';
import { buildRouteGeoJson, buildRouteBounds } from '@/engines/mapping/routeOverlay';
import { useThemeContext } from '@/contexts/ThemeContext';
import { resolvePublicAssetUrl } from '@/lib/utils';
import { CampusMapView } from './CampusMapView';
import { MapControls, type MapStyleMode } from './MapControls';
import { cn } from '@/lib/utils';
import type { ComputedRoute } from '@/types/navigation';

export interface CampusMapProps {
  buildings: Building[];
  places: CampusPlace[];
  routeNodes: RouteNode[];
  selectedCategories: PlaceCategory[];
  selectedPlaceId?: string;
  selectedBuildingId?: string;
  startNode?: RouteNode;
  activeRoute?: ComputedRoute | null;
  onSelectPlace: (placeId: string) => void;
  onSelectBuilding: (buildingId: string) => void;
  onOpenStartPicker: () => void;
  className?: string;
}

function detectWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('webgl2'))
    );
  } catch {
    return false;
  }
}

const LIGHT_STYLE = import.meta.env.VITE_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/liberty';
const DARK_STYLE = import.meta.env.VITE_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark';
const SATELLITE_STYLE = import.meta.env.VITE_MAP_STYLE_SATELLITE || '';

const SRC_SCENE_AREAS = 'sjec-scene-areas';
const SRC_SCENE_ROADS = 'sjec-scene-roads';
const SRC_SCENE_MARKS = 'sjec-scene-marks';
const SRC_BUILDINGS = 'sjec-buildings';
const SRC_ENTRANCES = 'sjec-entrances';
const SRC_PLACES = 'sjec-places';
const SRC_START = 'sjec-start';
const SRC_ROUTE = 'sjec-active-route';

const PITCH_3D = 50;
const BEARING_3D = -15;
// A zero-height fill-extrusion is culled by MapLibre, which made every campus
// building disappear in the default top-down view. A few centimetres of
// height keeps the footprint visible while still reading as a flat plan.
const FLAT_BUILDING_HEIGHT = 0.4;
const MAP_FONT = ['Noto Sans Regular'];
// Portrait phones need a wider opening frame than the desktop 17.3 zoom;
// otherwise only the Admin/Library cluster fits on screen.
const compactViewport = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
const openingZoom = () => (compactViewport() ? 16.0 : DEFAULT_CAMPUS_ZOOM);

export function CampusMap({
  buildings,
  places,
  routeNodes,
  selectedCategories,
  selectedPlaceId,
  selectedBuildingId,
  startNode,
  activeRoute,
  onSelectPlace,
  onSelectBuilding,
  onOpenStartPicker,
  className,
}: CampusMapProps) {
  const { resolved: appTheme } = useThemeContext();
  const [styleOverride, setStyleOverride] = useState<MapStyleMode | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [is3D, setIs3D] = useState(false);
  const [webglSupported] = useState<boolean>(detectWebGLSupport);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const ensureLayersRef = useRef<(() => void) | null>(null);

  const onSelectPlaceRef = useRef(onSelectPlace);
  const onSelectBuildingRef = useRef(onSelectBuilding);
  const is3DRef = useRef(is3D);
  const activeStyleMode: MapStyleMode =
    styleOverride ?? (appTheme === 'dark' ? 'dark' : 'standard');
  const activeStyleModeRef = useRef(activeStyleMode);
  onSelectPlaceRef.current = onSelectPlace;
  onSelectBuildingRef.current = onSelectBuilding;
  is3DRef.current = is3D;
  activeStyleModeRef.current = activeStyleMode;

  const buildingsFc = useMemo(
    () => buildBuildingsGeoJson(buildings, selectedBuildingId),
    [buildings, selectedBuildingId]
  );
  const entrancesFc = useMemo(
    () => buildEntrancesGeoJson(buildings, routeNodes),
    [buildings, routeNodes]
  );
  const placesFc = useMemo(
    () => buildPlacesGeoJson(places, buildings, selectedCategories, selectedPlaceId),
    [places, buildings, selectedCategories, selectedPlaceId]
  );
  const startFc = useMemo(() => buildStartPointGeoJson(startNode), [startNode]);
  const routeFc = useMemo(
    () => activeRoute ? buildRouteGeoJson(activeRoute, routeNodes) : { type: 'FeatureCollection' as const, features: [] },
    [activeRoute, routeNodes]
  );

  const dataRef = useRef({ buildingsFc, entrancesFc, placesFc, startFc, routeFc });
  dataRef.current = { buildingsFc, entrancesFc, placesFc, startFc, routeFc };
  const buildingsRef = useRef(buildings);
  buildingsRef.current = buildings;
  const offlineFallbackRef = useRef(offlineFallback);
  offlineFallbackRef.current = offlineFallback;

  const resolveStyle = (): string | maplibregl.StyleSpecification => {
    if (offlineFallback) {
      return buildOfflineFallbackStyle(activeStyleMode === 'dark' ? 'dark' : 'light');
    }
    if (activeStyleMode === 'satellite' && SATELLITE_STYLE) return SATELLITE_STYLE;
    if (activeStyleMode === 'dark') return DARK_STYLE;
    return LIGHT_STYLE;
  };
  const resolveStyleRef = useRef(resolveStyle);
  resolveStyleRef.current = resolveStyle;

  useEffect(() => {
    if (!webglSupported || !containerRef.current) return;
    let disposed = false;
    let map: maplibregl.Map | null = null;
    let sceneGeoCache: ReturnType<typeof buildCampusSceneGeoJson> | null = null;

    import('maplibre-gl').then((mod) => {
      if (disposed || !containerRef.current) return;
      const ml = mod.default;

      map = new ml.Map({
        container: containerRef.current,
        style: resolveStyleRef.current(),
        center: [DEFAULT_CAMPUS_CENTER.lng, DEFAULT_CAMPUS_CENTER.lat],
        zoom: openingZoom(),
        pitch: is3DRef.current ? PITCH_3D : 0,
        bearing: is3DRef.current ? BEARING_3D : 0,
        maxPitch: 68,
        maxBounds: SJEC_MAX_BOUNDS,
        attributionControl: false,
      });

      map.addControl(new ml.AttributionControl({ compact: false }), 'bottom-left');
      mapRef.current = map;

      const loadCampusGroundsAndRoads = async () => {
        if (!map) return;
        if (!sceneGeoCache) {
          try {
            const res = await fetch(resolvePublicAssetUrl('/data/sjec-campus-3d-scene.json?v=2026-12-06-roads-roofs-v5'));
            if (res.ok) {
              const payload = (await res.json()) as CampusSceneJsonPayload;
              sceneGeoCache = buildCampusSceneGeoJson(payload);
            }
          } catch {
            // Optional local campus details
          }
        }
        if (!sceneGeoCache || !map) return;

        const darkMode = activeStyleModeRef.current === 'dark';

        // Scene layers belong under the interactive building extrusions so
        // labels, outlines and selected states always read above the ground.
        const beforeBuildings = () =>
          map?.getLayer('sjec-buildings-shadow')
            ? 'sjec-buildings-shadow'
            : map?.getLayer('sjec-buildings-3d')
              ? 'sjec-buildings-3d'
              : undefined;

        if (!map.getSource(SRC_SCENE_AREAS)) {
          map.addSource(SRC_SCENE_AREAS, { type: 'geojson', data: sceneGeoCache.areasFc as GeoJSON.FeatureCollection });
          map.addLayer(
            {
              id: 'sjec-scene-areas-fill',
              type: 'fill',
              source: SRC_SCENE_AREAS,
              paint: {
                'fill-color': [
                  'match',
                  ['get', 'kind'],
                  'campus_lawn',
                  darkMode ? '#1A2D1F' : '#D9EBC1',
                  'manicured_lawn',
                  darkMode ? '#214029' : '#8AD37D',
                  'football_pitch',
                  darkMode ? '#225937' : '#40A65B',
                  'running_track',
                  darkMode ? '#7C3E2A' : '#BD5D3E',
                  'plaza_pavement',
                  darkMode ? '#2D3540' : '#ECE4D3',
                  'amphitheatre',
                  darkMode ? '#334155' : '#F3F0E6',
                  'basketball_court',
                  darkMode ? '#1E293B' : '#E2E8F0',
                  'volleyball_court',
                  darkMode ? '#273244' : '#CBD5E1',
                  'parking_lot',
                  darkMode ? '#334155' : '#737D7C',
                  ['get', 'color'],
                ],
                'fill-opacity': ['case', ['==', ['get', 'kind'], 'campus_lawn'], 0.78, 0.92],
              },
            },
            beforeBuildings()
          );
          map.addLayer({
            id: 'sjec-amphitheatre-outline',
            type: 'line',
            source: SRC_SCENE_AREAS,
            filter: ['==', ['get', 'kind'], 'amphitheatre'],
            paint: {
              'line-color': darkMode ? '#94A3B8' : '#78716C',
              'line-width': 1.5,
              'line-opacity': 0.9,
            },
          }, beforeBuildings());
        }

        if (!map.getSource(SRC_SCENE_MARKS)) {
          map.addSource(SRC_SCENE_MARKS, { type: 'geojson', data: sceneGeoCache.marksFc as GeoJSON.FeatureCollection });
          map.addLayer(
            {
              id: 'sjec-scene-marks-line',
              type: 'line',
              source: SRC_SCENE_MARKS,
              paint: {
                'line-color': ['get', 'color'],
                'line-width': 1.4,
                'line-opacity': darkMode ? 0.68 : 0.9,
              },
            },
            beforeBuildings()
          );
        }

        if (!map.getSource(SRC_SCENE_ROADS)) {
          map.addSource(SRC_SCENE_ROADS, { type: 'geojson', data: sceneGeoCache.roadsFc as GeoJSON.FeatureCollection });
          map.addLayer(
            {
              id: 'sjec-scene-roads-casing',
              type: 'line',
              source: SRC_SCENE_ROADS,
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': darkMode ? '#1E293B' : '#C9BFA9',
                'line-width': ['case', ['get', 'pedestrian'], 5.2, 7.2],
                'line-opacity': 0.95,
              },
            },
            beforeBuildings()
          );
          map.addLayer({
            id: 'sjec-scene-roads-line',
            type: 'line',
            source: SRC_SCENE_ROADS,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': [
                'case',
                ['get', 'pedestrian'],
                darkMode ? '#475569' : '#FAF6EC',
                darkMode ? '#334155' : '#DED3BD',
              ],
              'line-width': ['case', ['get', 'pedestrian'], 3.7, 5.2],
              'line-opacity': 1,
            },
          }, beforeBuildings());
        }
      };

      const ensureSourcesAndLayers = () => {
        if (!map) return;
        const { buildingsFc: bFc, entrancesFc: eFc, placesFc: plFc, startFc: sFc, routeFc: rFc } = dataRef.current;

        // The base styles ship a dense layer of POI pins and OSM building
        // shells that duplicate the canonical campus labels and footprints.
        // Campus data is authoritative here, so hide only those base layers;
        // every `sjec-*` layer added below stays visible.
        for (const layer of map.getStyle().layers ?? []) {
          const sourceLayer = (layer as { 'source-layer'?: string })['source-layer'];
          if (layer.id.startsWith('sjec-')) continue;
          if (layer.type === 'symbol' && sourceLayer === 'poi') {
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          }
          if ((layer.type === 'fill' || layer.type === 'fill-extrusion') && sourceLayer === 'building') {
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          }
        }

        // Directional Apple/Google Maps style sunlight for crisp 3D extrusion shading
        map.setLight({
          anchor: 'viewport',
          color: '#FFFBEB',
          intensity: 0.45,
          position: [1.5, 135, 35],
        });

        const darkMode = activeStyleModeRef.current === 'dark';

        if (!map.getSource(SRC_BUILDINGS)) {
          map.addSource(SRC_BUILDINGS, { type: 'geojson', data: bFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-buildings-shadow',
            type: 'fill',
            source: SRC_BUILDINGS,
            paint: {
              'fill-color': darkMode ? '#020617' : '#4A4032',
              'fill-opacity': darkMode ? 0.36 : 0.18,
              'fill-translate': [3, 3],
            },
          });
          map.addLayer({
            id: 'sjec-buildings-3d',
            type: 'fill-extrusion',
            source: SRC_BUILDINGS,
            paint: {
              'fill-extrusion-color': [
                'case',
                ['get', 'selected'],
                '#9E331E',
                darkMode ? ['coalesce', ['get', 'darkRoofColor'], '#64748B'] : ['coalesce', ['get', 'roofColor'], '#B45B42'],
              ],
              'fill-extrusion-height': is3DRef.current ? ['get', 'height'] : FLAT_BUILDING_HEIGHT,
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.96,
            },
          });
          map.addLayer({
            id: 'sjec-buildings-outline',
            type: 'line',
            source: SRC_BUILDINGS,
            paint: {
              'line-color': [
                'case',
                ['get', 'selected'],
                '#FCD34D',
                darkMode ? '#CBD5E1' : '#3E332A',
              ],
              'line-width': ['case', ['get', 'selected'], 2.6, 1.5],
            },
          });
          map.addLayer({
            id: 'sjec-buildings-label',
            type: 'symbol',
            source: SRC_BUILDINGS,
            layout: {
              'text-field': ['get', 'label'],
              'text-font': MAP_FONT,
              'text-size': 11.5,
              'text-offset': [0, -0.4],
              'text-padding': 6,
              'symbol-sort-key': ['coalesce', ['get', 'labelPriority'], 3],
            },
            paint: {
              'text-color': darkMode ? '#F8FAFC' : '#1E293B',
              'text-halo-color': darkMode ? '#0F172A' : '#FFFFFF',
              'text-halo-width': 2.2,
            },
          });
        }

        void loadCampusGroundsAndRoads();

        if (!map.getSource(SRC_ENTRANCES)) {
          map.addSource(SRC_ENTRANCES, { type: 'geojson', data: eFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-entrances-circle',
            type: 'circle',
            source: SRC_ENTRANCES,
            minzoom: 17,
            paint: {
              'circle-radius': 5,
              'circle-color': ['case', ['get', 'accessible'], '#16A34A', '#2563EB'],
              'circle-stroke-width': 1.5,
              'circle-stroke-color': '#FFFFFF',
            },
          });
        }

        if (!map.getSource(SRC_PLACES)) {
          map.addSource(SRC_PLACES, { type: 'geojson', data: plFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-places-pulse',
            type: 'circle',
            source: SRC_PLACES,
            minzoom: 17.6,
            filter: ['==', ['get', 'selected'], true],
            paint: {
              'circle-radius': 15,
              'circle-color': '#2563EB',
              'circle-opacity': 0.25,
            },
          });
          map.addLayer({
            id: 'sjec-places-circle',
            type: 'circle',
            source: SRC_PLACES,
            // Overview zoom is for the building plan; individual shop/food
            // pins appear once the user zooms into the core.
            minzoom: 17.6,
            paint: {
              'circle-radius': ['case', ['get', 'selected'], 9, 7],
              'circle-color': ['get', 'color'],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#FFFFFF',
            },
          });
          map.addLayer({
            id: 'sjec-places-label',
            type: 'symbol',
            source: SRC_PLACES,
            minzoom: 17.6,
            layout: {
              'text-field': ['get', 'name'],
              'text-font': MAP_FONT,
              'text-size': 11,
              'text-offset': [0, 1.4],
              'text-anchor': 'top',
            },
            paint: {
              'text-color': darkMode ? '#F1F5F9' : '#0F172A',
              'text-halo-color': darkMode ? '#0F172A' : '#FFFFFF',
              'text-halo-width': 1.8,
            },
          });
        }

        if (!map.getSource(SRC_START)) {
          map.addSource(SRC_START, { type: 'geojson', data: sFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-start-circle',
            type: 'circle',
            source: SRC_START,
            paint: {
              'circle-radius': 8,
              'circle-color': '#16A34A',
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#FFFFFF',
            },
          });
          map.addLayer({
            id: 'sjec-start-label',
            type: 'symbol',
            source: SRC_START,
            layout: {
              'text-field': ['get', 'label'],
              'text-font': MAP_FONT,
              'text-size': 11,
              'text-offset': [0, -1.4],
              'text-anchor': 'bottom',
            },
            paint: {
              'text-color': '#15803D',
              'text-halo-color': '#FFFFFF',
              'text-halo-width': 1.5,
            },
          });
        }

        if (!map.getSource(SRC_ROUTE)) {
          map.addSource(SRC_ROUTE, { type: 'geojson', data: rFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-active-route-casing',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#FFFDF8', 'line-width': 11, 'line-opacity': 0.96 },
          });
          map.addLayer({
            id: 'sjec-active-route-line',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#F05A36', 'line-width': 7, 'line-opacity': 1 },
          });
        }
      };

      ensureLayersRef.current = ensureSourcesAndLayers;
      map.on('style.load', ensureSourcesAndLayers);
      map.on('error', () => {
        if (!offlineFallbackRef.current) {
          setOfflineFallback(true);
        }
      });

      map.on('click', 'sjec-places-circle', (e) => {
        const feature = e.features?.[0];
        const placeId = feature?.properties?.id as string | undefined;
        if (placeId && map) {
          if (feature?.geometry.type === 'Point') {
            map.flyTo({ center: feature.geometry.coordinates as [number, number], zoom: Math.max(map.getZoom(), 17.8) });
          }
          onSelectPlaceRef.current(placeId);
        }
      });

      map.on('click', 'sjec-buildings-3d', (e) => {
        const feature = e.features?.[0];
        const bldId = feature?.properties?.id as string | undefined;
        if (bldId && map) {
          const bld = buildingsRef.current.find((b) => b.id === bldId);
          if (bld) {
            map.flyTo({ center: [bld.center.lng, bld.center.lat], zoom: Math.max(map.getZoom(), 17.8) });
          }
          onSelectBuildingRef.current(bldId);
        }
      });

      map.on('mouseenter', 'sjec-places-circle', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'sjec-places-circle', () => { if (map) map.getCanvas().style.cursor = ''; });
      map.on('mouseenter', 'sjec-buildings-3d', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'sjec-buildings-3d', () => { if (map) map.getCanvas().style.cursor = ''; });
    });

    return () => {
      disposed = true;
      ensureLayersRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
  }, [webglSupported]);

  // Sync MapLibre style when theme or manual style changes. setStyle drops
  // every custom source/layer, so restore the campus data as soon as the new
  // style finishes loading; otherwise the map goes blank after a theme switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const restore = () => ensureLayersRef.current?.();
    map.setStyle(resolveStyleRef.current() as maplibregl.StyleSpecification | string);
    map.once('style.load', restore);
    map.once('idle', restore);
    return () => {
      map.off('style.load', restore);
      map.off('idle', restore);
    };
  }, [activeStyleMode, offlineFallback]);

  // Sync 2D/3D pitch & extrusion heights smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D ? PITCH_3D : 0,
      bearing: is3D ? BEARING_3D : 0,
      duration: 500,
    });
    if (map.getLayer('sjec-buildings-3d')) {
      map.setPaintProperty(
        'sjec-buildings-3d',
        'fill-extrusion-height',
        is3D ? ['get', 'height'] : FLAT_BUILDING_HEIGHT
      );
    }
  }, [is3D]);

  // Sync GeoJSON data reactively
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const setData = (id: string, fc: unknown) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(fc as GeoJSON.FeatureCollection);
    };
    setData(SRC_BUILDINGS, buildingsFc);
    setData(SRC_ENTRANCES, entrancesFc);
    setData(SRC_PLACES, placesFc);
    setData(SRC_START, startFc);
    setData(SRC_ROUTE, routeFc);
  }, [buildingsFc, entrancesFc, placesFc, startFc, routeFc]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeRoute || activeRoute.status !== 'ok') return;
    const bounds = buildRouteBounds(activeRoute, routeNodes);
    if (bounds) map.fitBounds(bounds, { padding: { top: 110, right: 44, bottom: 150, left: 390 }, maxZoom: 18.5, duration: 700 });
  }, [activeRoute, routeNodes]);

  if (!webglSupported) {
    return (
      <div className={cn('relative w-full h-full', className)}>
        <CampusMapView
          buildings={buildings}
          places={places}
          selectedCategories={selectedCategories}
          selectedPlaceId={selectedPlaceId}
          selectedBuildingId={selectedBuildingId}
          onSelectPlace={onSelectPlace}
          onSelectBuilding={onSelectBuilding}
        />
      </div>
    );
  }

  return (
    <div className={cn('relative w-full h-full min-h-[320px] overflow-hidden rounded-card border border-subtle', className)}>
      <div ref={containerRef} className="w-full h-full" aria-label="SJEC 3D Interactive Campus Map" />

      <MapControls
        className="absolute right-3 bottom-24 lg:bottom-4"
        styleMode={activeStyleMode}
        is3D={is3D}
        satelliteAvailable={Boolean(SATELLITE_STYLE)}
        onToggle3D={() => setIs3D((v) => !v)}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onRecenter={() =>
          mapRef.current?.flyTo({
            center: [DEFAULT_CAMPUS_CENTER.lng, DEFAULT_CAMPUS_CENTER.lat],
            zoom: openingZoom(),
            pitch: is3D ? PITCH_3D : 0,
            bearing: is3D ? BEARING_3D : 0,
          })
        }
        onResetNorth={() => mapRef.current?.resetNorth()}
        onLocateOrPickStart={onOpenStartPicker}
        onChangeStyle={setStyleOverride}
      />
    </div>
  );
}
