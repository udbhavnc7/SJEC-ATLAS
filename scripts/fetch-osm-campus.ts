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

const QUERY = `[out:json][timeout:20];(way["building"](12.9075,74.8955,12.9135,74.9025););out body;>;out skel qt;`;
const ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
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
        signal: AbortSignal.timeout(15000),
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

  const features = [];
  for (const el of data.elements) {
    if (el.type === 'way' && el.tags?.building) {
      const coords = el.nodes.map((id) => nodeMap.get(id)).filter((c): c is [number, number] => Boolean(c));
      if (coords.length < 4) continue;
      const levels = Number(el.tags['building:levels'] ?? 2) || 2;
      const height = Math.round(levels * 3.8 * 10) / 10;
      const lngSum = coords.slice(0, -1).reduce((s, c) => s + c[0], 0);
      const latSum = coords.slice(0, -1).reduce((s, c) => s + c[1], 0);
      const n = Math.max(1, coords.length - 1);

      features.push({
        type: 'Feature',
        id: el.id,
        properties: {
          osmId: el.id,
          name: el.tags.name ?? '',
          building: el.tags.building,
          levels,
          height,
          center: { lng: +(lngSum / n).toFixed(6), lat: +(latSum / n).toFixed(6) },
        },
        geometry: {
          type: 'Polygon',
          coordinates: [coords],
        },
      });
    }
  }

  const outPath = path.resolve(process.cwd(), 'public/data/sjec-osm-buildings.geojson');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        type: 'FeatureCollection',
        attribution: '© OpenStreetMap contributors, ODbL',
        features,
      },
      null,
      2
    )
  );
  console.log(`Wrote ${features.length} OSM buildings to ${outPath}`);
  for (const f of features) {
    console.log(
      `  ${String(f.properties.osmId).padEnd(11)} | ${f.properties.name.padEnd(32)} | levels=${f.properties.levels} | center=${f.properties.center.lat},${f.properties.center.lng}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
