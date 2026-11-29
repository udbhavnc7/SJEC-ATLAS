import fs from 'fs';
import path from 'path';

interface OverpassNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
}

interface OverpassWay {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

const ORIGIN_LNG = 74.8991;
const ORIGIN_LAT = 12.9106;
const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function projectMeters(lng: number, lat: number): [number, number] {
  const x = +((lng - ORIGIN_LNG) * METERS_PER_DEG_LNG).toFixed(2);
  const y = +((lat - ORIGIN_LAT) * METERS_PER_DEG_LAT).toFixed(2);
  return [x, y];
}

const QUERY = `[out:json][timeout:25];(
  way["building"](12.9082,74.8965,12.9128,74.9015);
  way["highway"](12.9082,74.8965,12.9128,74.9015);
  way["leisure"](12.9082,74.8965,12.9128,74.9015);
  way["landuse"](12.9082,74.8965,12.9128,74.9015);
);out body;>;out skel qt;`;

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

async function fetchFromOverpass(): Promise<{ elements: Array<OverpassNode | OverpassWay> }> {
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'SJEC-ATLAS/1.0',
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(QUERY)}`,
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        return (await res.json()) as { elements: Array<OverpassNode | OverpassWay> };
      }
      console.warn(`${url} returned HTTP ${res.status}`);
    } catch (err) {
      console.warn(`${url} failed: ${(err as Error).message}`);
    }
  }
  throw new Error('All Overpass endpoints failed or timed out');
}

async function main() {
  const data = await fetchFromOverpass();
  const nodeMap = new Map<number, [number, number]>();
  for (const el of data.elements) {
    if (el.type === 'node') {
      nodeMap.set(el.id, [el.lon, el.lat]);
    }
  }

  const buildings: Array<Record<string, unknown>> = [];
  const geoFeatures: Array<Record<string, unknown>> = [];
  const roads: Array<Record<string, unknown>> = [];
  const areas: Array<Record<string, unknown>> = [];

  for (const el of data.elements) {
    if (el.type !== 'way' || !el.tags) continue;
    const coords = el.nodes
      .map((id) => nodeMap.get(id))
      .filter((c): c is [number, number] => Boolean(c));
    if (coords.length < 2) continue;

    const meters = coords.map(([lng, lat]) => projectMeters(lng, lat));

    if (el.tags.building && coords.length >= 4) {
      const levels = Number(el.tags['building:levels'] ?? 2) || 2;
      const height = Math.round(levels * 3.8 * 10) / 10;
      const lngSum = coords.slice(0, -1).reduce((s, c) => s + c[0], 0);
      const latSum = coords.slice(0, -1).reduce((s, c) => s + c[1], 0);
      const n = Math.max(1, coords.length - 1);
      const center = { lng: +(lngSum / n).toFixed(6), lat: +(latSum / n).toFixed(6) };
      const centerM = projectMeters(center.lng, center.lat);

      geoFeatures.push({
        type: 'Feature',
        id: el.id,
        properties: {
          osmId: el.id,
          name: el.tags.name ?? '',
          building: el.tags.building,
          levels,
          height,
          center,
        },
        geometry: { type: 'Polygon', coordinates: [coords] },
      });

      buildings.push({
        osmId: el.id,
        name: el.tags.name ?? '',
        building: el.tags.building,
        levels,
        height,
        centerM,
        polygonM: meters,
      });
    } else if (el.tags.highway) {
      const kind = el.tags.highway;
      const width =
        kind === 'primary' || kind === 'secondary'
          ? 7.5
          : kind === 'tertiary' || kind === 'unclassified' || kind === 'service'
          ? 5.0
          : 2.4;
      roads.push({
        osmId: el.id,
        name: el.tags.name ?? '',
        highway: kind,
        width,
        pointsM: meters,
      });
    } else if ((el.tags.leisure || el.tags.landuse) && coords.length >= 4) {
      areas.push({
        osmId: el.id,
        name: el.tags.name ?? '',
        kind: el.tags.leisure ?? el.tags.landuse,
        polygonM: meters,
      });
    }
  }

  const outGeoPath = path.resolve(process.cwd(), 'public/data/sjec-osm-buildings.geojson');
  fs.writeFileSync(
    outGeoPath,
    JSON.stringify(
      {
        type: 'FeatureCollection',
        attribution: '© OpenStreetMap contributors, ODbL',
        features: geoFeatures,
      },
      null,
      2
    )
  );

  const outScenePath = path.resolve(process.cwd(), 'public/data/sjec-campus-3d-scene.json');
  fs.writeFileSync(
    outScenePath,
    JSON.stringify(
      {
        attribution: '© OpenStreetMap contributors, ODbL',
        origin: { lng: ORIGIN_LNG, lat: ORIGIN_LAT },
        buildings,
        roads,
        areas,
      },
      null,
      2
    )
  );

  console.log(
    `Saved ${buildings.length} buildings, ${roads.length} roads/paths, ${areas.length} campus areas.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
