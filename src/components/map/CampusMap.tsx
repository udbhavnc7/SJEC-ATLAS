import { useEffect, useMemo, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Building, CampusPlace, PlaceCategory, RouteEdge, RouteNode } from '@/types/atlas';
import {
  DEFAULT_CAMPUS_CENTER,
  DEFAULT_CAMPUS_ZOOM,
  SJEC_MAX_BOUNDS,
  buildBuildingsGeoJson,
  buildEntrancesGeoJson,
  buildOfflineFallbackStyle,
  buildPathwaysGeoJson,
  buildPlacesGeoJson,
  buildStartPointGeoJson,
} from '@/engines/mapping/geojsonBuilders';
import { useThemeContext } from '@/contexts/ThemeContext';
import { CampusMapView } from './CampusMapView';
import { MapControls, type MapStyleMode } from './MapControls';
import { cn } from '@/lib/utils';

export interface CampusMapProps {
  buildings: Building[];
  places: CampusPlace[];
  routeNodes: RouteNode[];
  routeEdges: RouteEdge[];
  selectedCategories: PlaceCategory[];
  selectedPlaceId?: string;
  selectedBuildingId?: string;
  startNode?: RouteNode;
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

const LIGHT_STYLE = import.meta.env.VITE_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/positron';
const DARK_STYLE = import.meta.env.VITE_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark';
const SATELLITE_STYLE = import.meta.env.VITE_MAP_STYLE_SATELLITE || '';

const SRC_BUILDINGS = 'sjec-buildings';
const SRC_PATHWAYS = 'sjec-pathways';
const SRC_ENTRANCES = 'sjec-entrances';
const SRC_PLACES = 'sjec-places';
const SRC_START = 'sjec-start';

export function CampusMap({
  buildings,
  places,
  routeNodes,
  routeEdges,
  selectedCategories,
  selectedPlaceId,
  selectedBuildingId,
  startNode,
  onSelectPlace,
  onSelectBuilding,
  onOpenStartPicker,
  className,
}: CampusMapProps) {
  const { resolved: appTheme } = useThemeContext();
  const [styleOverride, setStyleOverride] = useState<MapStyleMode | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [webglSupported] = useState<boolean>(detectWebGLSupport);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const onSelectPlaceRef = useRef(onSelectPlace);
  const onSelectBuildingRef = useRef(onSelectBuilding);
  onSelectPlaceRef.current = onSelectPlace;
  onSelectBuildingRef.current = onSelectBuilding;

  const activeStyleMode: MapStyleMode =
    styleOverride ?? (appTheme === 'dark' ? 'dark' : 'standard');

  const buildingsFc = useMemo(
    () => buildBuildingsGeoJson(buildings, selectedBuildingId),
    [buildings, selectedBuildingId]
  );
  const pathwaysFc = useMemo(
    () => buildPathwaysGeoJson(routeNodes, routeEdges),
    [routeNodes, routeEdges]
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

  const dataRef = useRef({ buildingsFc, pathwaysFc, entrancesFc, placesFc, startFc });
  dataRef.current = { buildingsFc, pathwaysFc, entrancesFc, placesFc, startFc };

  const resolveStyle = (): string | maplibregl.StyleSpecification => {
    if (offlineFallback) {
      return buildOfflineFallbackStyle(activeStyleMode === 'dark' ? 'dark' : 'light');
    }
    if (activeStyleMode === 'satellite' && SATELLITE_STYLE) return SATELLITE_STYLE;
    if (activeStyleMode === 'dark') return DARK_STYLE;
    return LIGHT_STYLE;
  };

  useEffect(() => {
    if (!webglSupported || !containerRef.current) return;
    let disposed = false;
    let map: maplibregl.Map | null = null;

    import('maplibre-gl').then((mod) => {
      if (disposed || !containerRef.current) return;
      const ml = mod.default;

      map = new ml.Map({
        container: containerRef.current,
        style: resolveStyle(),
        center: [DEFAULT_CAMPUS_CENTER.lng, DEFAULT_CAMPUS_CENTER.lat],
        zoom: DEFAULT_CAMPUS_ZOOM,
        maxBounds: SJEC_MAX_BOUNDS,
        attributionControl: false,
      });

      map.addControl(new ml.AttributionControl({ compact: false }), 'bottom-left');
      mapRef.current = map;

      const ensureSourcesAndLayers = () => {
        if (!map) return;
        const { buildingsFc: bFc, pathwaysFc: pFc, entrancesFc: eFc, placesFc: plFc, startFc: sFc } = dataRef.current;

        if (!map.getSource(SRC_PATHWAYS)) {
          map.addSource(SRC_PATHWAYS, { type: 'geojson', data: pFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-pathways-line',
            type: 'line',
            source: SRC_PATHWAYS,
            paint: {
              'line-color': '#94A3B8',
              'line-width': 2.5,
              'line-dasharray': [2, 2],
            },
          });
        }

        if (!map.getSource(SRC_BUILDINGS)) {
          map.addSource(SRC_BUILDINGS, { type: 'geojson', data: bFc as GeoJSON.FeatureCollection });
          map.addLayer({
            id: 'sjec-buildings-fill',
            type: 'fill',
            source: SRC_BUILDINGS,
            paint: {
              'fill-color': ['case', ['get', 'selected'], '#2563EB', '#4F46E5'],
              'fill-opacity': ['case', ['get', 'selected'], 0.32, 0.18],
            },
          });
          map.addLayer({
            id: 'sjec-buildings-outline',
            type: 'line',
            source: SRC_BUILDINGS,
            paint: {
              'line-color': ['case', ['get', 'selected'], '#1D4ED8', '#4F46E5'],
              'line-width': ['case', ['get', 'selected'], 3, 1.5],
            },
          });
          map.addLayer({
            id: 'sjec-buildings-label',
            type: 'symbol',
            source: SRC_BUILDINGS,
            layout: {
              'text-field': ['get', 'label'],
              'text-size': 12,
              'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
            },
            paint: {
              'text-color': '#0F172A',
              'text-halo-color': '#FFFFFF',
              'text-halo-width': 1.5,
            },
          });
        }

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
            layout: {
              'text-field': ['get', 'name'],
              'text-size': 11,
              'text-offset': [0, 1.4],
              'text-anchor': 'top',
            },
            paint: {
              'text-color': '#0F172A',
              'text-halo-color': '#FFFFFF',
              'text-halo-width': 1.5,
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
      };

      map.on('style.load', ensureSourcesAndLayers);
      map.on('error', () => {
        if (!offlineFallback) {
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

      map.on('click', 'sjec-buildings-fill', (e) => {
        const feature = e.features?.[0];
        const bldId = feature?.properties?.id as string | undefined;
        if (bldId && map) {
          const bld = buildings.find((b) => b.id === bldId);
          if (bld) {
            map.flyTo({ center: [bld.center.lng, bld.center.lat], zoom: Math.max(map.getZoom(), 17.8) });
          }
          onSelectBuildingRef.current(bldId);
        }
      });

      map.on('mouseenter', 'sjec-places-circle', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'sjec-places-circle', () => { if (map) map.getCanvas().style.cursor = ''; });
      map.on('mouseenter', 'sjec-buildings-fill', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'sjec-buildings-fill', () => { if (map) map.getCanvas().style.cursor = ''; });
    });

    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
    };
  }, [webglSupported]);

  // Sync MapLibre style when theme or manual style changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(resolveStyle() as maplibregl.StyleSpecification | string);
  }, [activeStyleMode, offlineFallback]);

  // Sync GeoJSON data reactively
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const setData = (id: string, fc: unknown) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(fc as GeoJSON.FeatureCollection);
    };
    setData(SRC_BUILDINGS, buildingsFc);
    setData(SRC_PATHWAYS, pathwaysFc);
    setData(SRC_ENTRANCES, entrancesFc);
    setData(SRC_PLACES, placesFc);
    setData(SRC_START, startFc);
  }, [buildingsFc, pathwaysFc, entrancesFc, placesFc, startFc]);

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
      <div ref={containerRef} className="w-full h-full" aria-label="SJEC Interactive Campus Map" />

      <MapControls
        className="absolute right-3 bottom-24 lg:bottom-4"
        styleMode={activeStyleMode}
        satelliteAvailable={Boolean(SATELLITE_STYLE)}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onRecenter={() =>
          mapRef.current?.flyTo({
            center: [DEFAULT_CAMPUS_CENTER.lng, DEFAULT_CAMPUS_CENTER.lat],
            zoom: DEFAULT_CAMPUS_ZOOM,
          })
        }
        onResetNorth={() => mapRef.current?.resetNorth()}
        onLocateOrPickStart={onOpenStartPicker}
        onChangeStyle={setStyleOverride}
      />
    </div>
  );
}
