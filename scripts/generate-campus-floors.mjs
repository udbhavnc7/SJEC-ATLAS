import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const SCRATCH = 'C:/Users/LENOVO/.gemini/antigravity/brain/c2e5983c-56ba-4042-a969-3669d58eb8f4/scratch';
const ATHITHI = path.join(SCRATCH, 'athithi');

const campusCtx = { window: {} };
vm.createContext(campusCtx);
vm.runInContext(fs.readFileSync(path.join(SCRATCH, 'sjec_campus.js'), 'utf8'), campusCtx);
vm.runInContext(fs.readFileSync(path.join(SCRATCH, 'sjec_outdoor.js'), 'utf8'), campusCtx);

const B = campusCtx.window.BUILDING;
const O = campusCtx.window.SJEC_OUTDOOR;

const realBuildings = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_buildings.json'), 'utf8')).features;
const realRoofs = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_roof_parts.json'), 'utf8')).features;
const realGrounds = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_grounds.json'), 'utf8')).features;
const realHighways = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_highways.json'), 'utf8')).features;
const realMarks = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_court_markings.json'), 'utf8')).features;
const realBoundary = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_real_boundary.json'), 'utf8')).features[0];
const plansJson = JSON.parse(fs.readFileSync(path.join(ATHITHI, 'sjec_plans.json'), 'utf8'));

// Read raw BLOCK3 so we preserve multi-rect rooms like 2-LIB.extra
const b3Ctx = { window: {} };
vm.createContext(b3Ctx);
vm.runInContext(fs.readFileSync(path.join(ATHITHI, 'block3.js'), 'utf8'), b3Ctx);
const BLOCK3_RAW = b3Ctx.window.BLOCK3;

// Unified scene metric frame anchored at (ORIGIN_LNG, ORIGIN_LAT)
const ORIGIN_LNG = 74.8991;
const ORIGIN_LAT = 12.9106;
const M_PER_LAT = 111320;
const M_PER_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toSceneM([lng, lat]) {
  return [+((lng - ORIGIN_LNG) * M_PER_LNG).toFixed(2), +((lat - ORIGIN_LAT) * M_PER_LAT).toFixed(2)];
}

const toLngLat = ([x, y]) => [+(ORIGIN_LNG + x / M_PER_LNG).toFixed(6), +(ORIGIN_LAT + y / M_PER_LAT).toFixed(6)];
// A compact bank annex beside the canteen block. This remains a separate building footprint.
realBuildings.push({
  type: 'Feature',
  geometry: { type: 'Polygon', coordinates: [[[-168.085, -8.3625], [-170.775, -14.7475], [-159.525, -21.2475], [-156.835, -14.8625], [-168.085, -8.3625]].map(toLngLat)] },
  properties: { id: 'bldg-pnb-bank', name: 'Punjab National Bank', short_code: 'PNB Bank', category: 'commercial', levels: 1, height: 4.2, wall_color: '#e6dcc5', roof_color: '#8e523d', roof_shape: 'flat' },
});
const combinedBethaniaRing = [
  [74.899131, 12.911544], [74.898999, 12.911389], [74.898886, 12.91148],
  [74.899018, 12.911635], [74.899091, 12.911577], [74.899101, 12.911589],
  [74.899102, 12.91159], [74.899017, 12.91167], [74.899158, 12.911812],
  [74.89923, 12.911744], [74.899159, 12.911673], [74.899181, 12.911652],
  [74.89912, 12.91159], [74.899129, 12.911583], [74.89911, 12.911561],
];
const shiftNorth = (coordinates, meters) => {
  if (typeof coordinates[0] === 'number') return [coordinates[0], +(coordinates[1] + meters / M_PER_LAT).toFixed(8)];
  return coordinates.map((point) => shiftNorth(point, meters));
};
for (const feature of realBuildings) {
  if (['bldg-mech-complex', 'bldg-lassi-mech'].includes(feature.properties.id)) {
    feature.geometry.coordinates = shiftNorth(feature.geometry.coordinates, 32);
  }
}
for (const feature of realRoofs) {
  if (['bldg-mech-complex', 'bldg-lassi-mech'].includes(feature.properties.building_id)) {
    feature.geometry.coordinates = shiftNorth(feature.geometry.coordinates, 32);
  }
}

function getRing(geom) {
  const c = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  return c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1] ? c.slice(0, -1) : c;
}

function ringCenterLngLat(ring) {
  const lng = +(ring.reduce((s, p) => s + p[0], 0) / ring.length).toFixed(6);
  const lat = +(ring.reduce((s, p) => s + p[1], 0) / ring.length).toFixed(6);
  return { lng, lat };
}

function ringCenterM(polyM) {
  const xs = polyM.map((p) => p[0]);
  const ys = polyM.map((p) => p[1]);
  return [+((Math.min(...xs) + Math.max(...xs)) / 2).toFixed(2), +((Math.min(...ys) + Math.max(...ys)) / 2).toFixed(2)];
}

// Inverse O-frame -> exact WGS84 (calibrated against AB-III + O.fit.rotateDeg = 0.3)
const bndRing = realBoundary.geometry.coordinates[0];
const lon0 = bndRing.reduce((s, p) => s + p[0], 0) / bndRing.length;
const lat0 = bndRing.reduce((s, p) => s + p[1], 0) / bndRing.length;
const KX_O = 111320 * Math.cos((lat0 * Math.PI) / 180);
const KY_O = 110540;
const toOMRaw = ([lng, lat]) => [(lng - lon0) * KX_O, (lat - lat0) * KY_O];

const ab3Geo = realBuildings.find((f) => f.properties.id === 'bldg-ab3');
const ab3Raw = getRing(ab3Geo.geometry).map(toOMRaw);
const cxRaw = ab3Raw.reduce((s, q) => s + q[0], 0) / ab3Raw.length;
const cyRaw = ab3Raw.reduce((s, q) => s + q[1], 0) / ab3Raw.length;

const ab3O = O.buildings.find((b) => b.id === 'bldg-ab3').poly;
const cxO = ab3O.reduce((s, q) => s + q[0], 0) / ab3O.length;
const cyO = ab3O.reduce((s, q) => s + q[1], 0) / ab3O.length;

const rad = (O.fit.rotateDeg * Math.PI) / 180;
const cs = Math.cos(rad);
const sn = Math.sin(rad);

function oFrameToLngLat([ox, oy]) {
  const dx = ox - cxO;
  const dy = oy - cyO;
  const rx = dx * cs + dy * sn + cxRaw;
  const ry = -dx * sn + dy * cs + cyRaw;
  return [+(lon0 + rx / KX_O).toFixed(6), +(lat0 + ry / KY_O).toFixed(6)];
}

// ---------------------------------------------------------------------------
// 1. Export public/data/sjec-campus-3d-scene.json from exact WGS84 OSM datasets
// ---------------------------------------------------------------------------
const LEVEL_OVERRIDES = {
  'bldg-ab1': 4,
  'bldg-admin': 3,
  'bldg-ab2': 7,
  'bldg-ab3': 8,
  'bldg-ab4': 5,
  'bldg-mech-complex': 5,
  'bldg-civil-south': 3,
  'bldg-mech-workshop': 2,
  'bldg-chapel': 3,
  'bldg-gents-hostel': 8,
  'bldg-girls-hostel': 5,
  'bldg-canteen': 3,
  'bldg-bethania': 3,
  'bldg-guesthouse': 3,
  'bldg-main-gate': 1,
  'bldg-parking-pavilion': 1,
  'bldg-scholars-a': 3,
  'bldg-scholars-b': 3,
  'bldg-substation': 1,
  'bldg-depot': 1,
};

const sceneBuildings = realBuildings.filter((f) => !['bldg-depot', 'bldg-guesthouse'].includes(f.properties.id)).map((f) => {
  const p = f.properties;
  const ring = p.id === 'bldg-bethania' ? combinedBethaniaRing : getRing(f.geometry);
  const polygonM = ring.map(toSceneM);
  const levels = LEVEL_OVERRIDES[p.id] ?? p.levels ?? 2;
  return {
    id: p.id,
    osmId: p.id,
    name: p.name,
    short: p.short_code,
    category: p.category,
    levels,
    height: p.height || levels * 3.8,
    roofShape: p.roof_shape,
    wallColor: p.wall_color,
    roofColor: p.roof_color,
    centerM: ringCenterM(polygonM),
    polygonM,
  };
});

const sceneRoofs = realRoofs.filter((f) => !['bldg-depot', 'bldg-guesthouse'].includes(f.properties.building_id)).map((f) => {
  const p = f.properties;
  return {
    buildingId: p.building_id,
    name: p.name,
    baseHeight: p.base_height ?? 0,
    height: p.height ?? 1.5,
    roofColor: p.roof_color ?? '#0f172a',
    polygonM: getRing(f.geometry).map(toSceneM),
  };
});

let sceneAreas = realGrounds
  .filter((f) => !f.properties.id.startsWith('josarena'))
  .map((f) => {
    const p = f.properties;
    return {
      id: p.id,
      name: p.id.replace(/[-_]+/g, ' '),
      kind: p.type,
      color: p.color,
      polygonM: getRing(f.geometry).map(toSceneM),
    };
  });
sceneAreas.push({
  id: 'substation-parking-lot',
  name: 'North Campus Parking Lot',
  kind: 'parking_lot',
  color: '#788180',
  polygonM: [[76, 193], [122, 193], [122, 228], [76, 228]],
});

let sceneMarks = realMarks.map((f) => {
  const p = f.properties;
  return {
    color: p.color ?? '#ffffff',
    width: p.width ?? 1.2,
    pointsM: (f.geometry.coordinates || []).map(toSceneM),
  };
});
for (const x of [83, 89, 95, 101, 107, 113]) {
  sceneMarks.push({ color: '#F5F0E6', width: 0.75, pointsM: [[x, 197], [x, 208]] });
  sceneMarks.push({ color: '#F5F0E6', width: 0.75, pointsM: [[x, 214], [x, 225]] });
}

let sceneRoads = realHighways.flatMap((f, index) => {
  // Replace the two straight imported roads that currently cross the new site.
  if ([23, 49].includes(index)) return [];
  const p = f.properties;
  const hw = p.highway ?? 'footway';
  const isPed = Boolean(p.is_pedestrian || ['footway', 'path', 'pedestrian', 'steps'].includes(hw));
  const widthMap = { primary: 8, secondary: 7, tertiary: 7, residential: 6.5, unclassified: 6, service: 4.5, footway: 2.4, pedestrian: 4, path: 2.2, steps: 2.4, track: 3 };
  return {
    name: p.name ?? '',
    highway: hw,
    isPedestrian: isPed,
    width: widthMap[hw] ?? (isPed ? 2.6 : 5.5),
    pointsM: (f.geometry.coordinates || []).map(toSceneM),
  };
});

const amphiCenterM = [24, 80];
const amphiLL = [
  +(ORIGIN_LNG + amphiCenterM[0] / M_PER_LNG).toFixed(6),
  +(ORIGIN_LAT + amphiCenterM[1] / M_PER_LAT).toFixed(6),
];
const amphiSite = { centerM: amphiCenterM, radius: 20.5, stageDirDeg: 52.4 };
const distanceToSegment = (point, start, end) => {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSq)) : 0;
  return Math.hypot(point[0] - (start[0] + dx * t), point[1] - (start[1] + dy * t));
};
const runningTrack = sceneAreas.find((area) => area.kind === 'running_track')?.polygonM;
const insidePolygon = (point, polygon) => {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > point[1]) !== (yj > point[1]) && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const segmentsIntersect = (a, b, c, d) => {
  const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  const onSegment = (p, q, r) => q[0] >= Math.min(p[0], r[0]) - 1e-8 && q[0] <= Math.max(p[0], r[0]) + 1e-8 && q[1] >= Math.min(p[1], r[1]) - 1e-8 && q[1] <= Math.max(p[1], r[1]) + 1e-8;
  if (Math.abs(o1) < 1e-8 && onSegment(a, c, b)) return true;
  if (Math.abs(o2) < 1e-8 && onSegment(a, d, b)) return true;
  if (Math.abs(o3) < 1e-8 && onSegment(c, a, d)) return true;
  if (Math.abs(o4) < 1e-8 && onSegment(c, b, d)) return true;
  return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0);
};
const crossesTrack = (start, end) => {
  if (!runningTrack) return false;
  if (insidePolygon(start, runningTrack) || insidePolygon(end, runningTrack)) return true;
  for (let i = 0; i < runningTrack.length; i++) {
    if (segmentsIntersect(start, end, runningTrack[i], runningTrack[(i + 1) % runningTrack.length])) return true;
  }
  return false;
};
sceneRoads = sceneRoads.flatMap((road) => {
  const clearance = amphiSite.radius + 2.8 + road.width / 2;
  const chunks = [];
  let chunk = [];
  const flush = () => {
    if (chunk.length >= 2) chunks.push({ ...road, pointsM: chunk });
    chunk = [];
  };
  for (let i = 1; i < road.pointsM.length; i++) {
    const from = road.pointsM[i - 1];
    const to = road.pointsM[i];
    if (distanceToSegment(amphiCenterM, from, to) < clearance || crossesTrack(from, to)) {
      flush();
      if (Math.hypot(to[0] - amphiCenterM[0], to[1] - amphiCenterM[1]) >= clearance) chunk = [to];
    } else {
      if (chunk.length === 0) chunk.push(from);
      chunk.push(to);
    }
  }
  flush();
  return chunks;
});
sceneRoads.push(
  {
    name: 'Bethania to Boys Hostel Road', highway: 'residential', isPedestrian: false, width: 5.5,
    pointsM: [[9, 101], [30, 145], [100, 140], [120, 80], [158, 66]],
  },
  {
    name: 'Cafeteria Connector', highway: 'service', isPedestrian: false, width: 4.5,
    pointsM: [[90, 67], [100, 140]],
  },
  {
    name: 'Bethania to Substation and Parking', highway: 'service', isPedestrian: false, width: 4.5,
    pointsM: [[9, 101], [30, 145], [38, 185], [75, 192], [98, 210]],
  },
  {
    name: 'IDEA-Lab to Canteen Road', highway: 'service', isPedestrian: false, width: 4.5,
    pointsM: [[-83, 22], [-100, 25], [-100, -35], [-140, -18], [-163, -5]],
  },
  {
    name: 'AB-I Road Connector', highway: 'service', isPedestrian: false, width: 4.5,
    pointsM: [[-94, -41], [-100, -35]],
  }
);

const sceneOut = {
  origin: { lng: ORIGIN_LNG, lat: ORIGIN_LAT },
  boundaryM: getRing(realBoundary.geometry).map(toSceneM),
  buildings: sceneBuildings,
  roofParts: sceneRoofs,
  areas: sceneAreas,
  marks: sceneMarks,
  roads: sceneRoads,
  amphi: {
    name: 'Josarena Amphitheatre',
    centerM: amphiCenterM,
    lngLat: { lng: amphiLL[0], lat: amphiLL[1] },
    radius: amphiSite.radius,
    stageDirDeg: amphiSite.stageDirDeg,
  },
};

fs.writeFileSync(path.join(ROOT, 'public/data/sjec-campus-3d-scene.json'), JSON.stringify(sceneOut, null, 2), 'utf8');
console.log(`Updated public/data/sjec-campus-3d-scene.json (${sceneBuildings.length} buildings, ${sceneRoofs.length} roofParts, ${sceneAreas.length} grounds, ${sceneRoads.length} roads, ${sceneMarks.length} court marks + Josarena Amphi)`);

// ---------------------------------------------------------------------------
// 2. Build 70 SVG Floor Plans (22 detailed architect + 48 honest OSM shell plans)
// ---------------------------------------------------------------------------
function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function mapRoomType(t, name = '') {
  const n = name.toLowerCase();
  if (n.includes('auditorium')) return 'auditorium';
  if (t === 'toilet') return 'restroom';
  if (t === 'hall') return n.includes('auditorium') ? 'auditorium' : 'seminar_hall';
  if (t === 'classroom' || t === 'lab' || t === 'office' || t === 'utility') return t;
  if (t === 'library') return 'classroom';
  return 'utility';
}

const TYPE_STYLE = {
  classroom: { fill: '#EFF6FF', stroke: '#2563EB', text: '#1E3A8A' },
  lab: { fill: '#EDE9FE', stroke: '#7C3AED', text: '#4C1D95' },
  office: { fill: '#FEF3C7', stroke: '#D97706', text: '#78350F' },
  auditorium: { fill: '#FFE4E6', stroke: '#E11D48', text: '#881337' },
  seminar_hall: { fill: '#FCE7F3', stroke: '#DB2777', text: '#831843' },
  restroom: { fill: '#DCFCE7', stroke: '#16A34A', text: '#14532D' },
  utility: { fill: '#F1F5F9', stroke: '#64748B', text: '#334155' },
};

const INDOOR_BLOCKS = [
  {
    srcId: 'AB3',
    bldId: 'bld-ab3',
    dir: 'ab3',
    name: 'Academic Block III',
    floors: [
      { code: 'G', flrId: 'flr-ab3-0', file: 'ground.svg', label: 'Ground Floor', shortLabel: 'G', levelOrder: 0 },
      { code: '1', flrId: 'flr-ab3-1', file: 'floor-1.svg', label: 'First Floor', shortLabel: '1', levelOrder: 1 },
      { code: '2', flrId: 'flr-ab3-2', file: 'floor-2.svg', label: 'Second Floor', shortLabel: '2', levelOrder: 2 },
      { code: '3', flrId: 'flr-ab3-3', file: 'floor-3.svg', label: 'Third Floor', shortLabel: '3', levelOrder: 3 },
      { code: '4', flrId: 'flr-ab3-4', file: 'floor-4.svg', label: 'Fourth Floor', shortLabel: '4', levelOrder: 4 },
      { code: '5', flrId: 'flr-ab3-5', file: 'floor-5.svg', label: 'Fifth Floor', shortLabel: '5', levelOrder: 5 },
      { code: '6', flrId: 'flr-ab3-6', file: 'floor-6.svg', label: 'Sixth Floor', shortLabel: '6', levelOrder: 6 },
      { code: '7', flrId: 'flr-ab3-7', file: 'floor-7.svg', label: 'Seventh Floor', shortLabel: '7', levelOrder: 7 },
    ],
  },
  {
    srcId: 'AB1',
    bldId: 'bld-ab1',
    dir: 'ab1',
    name: 'Academic Block I',
    floors: [
      { code: 'G', flrId: 'flr-ab1-b', file: 'lg.svg', label: 'Lower Ground Floor', shortLabel: 'LG', levelOrder: -1 },
      { code: '1', flrId: 'flr-ab1-ug', file: 'ug.svg', label: 'Upper Ground Floor', shortLabel: 'UG', levelOrder: 0 },
      { code: '2', flrId: 'flr-ab1-1', file: 'floor-1.svg', label: 'First Floor', shortLabel: '1', levelOrder: 1 },
      { code: '3', flrId: 'flr-ab1-2', file: 'floor-2.svg', label: 'Second Floor', shortLabel: '2', levelOrder: 2 },
    ],
  },
  {
    srcId: 'AB2',
    bldId: 'bld-ab2',
    dir: 'ab2',
    name: 'Academic Block II',
    floors: [
      { code: 'G', flrId: 'flr-ab2-0', file: 'ground.svg', label: 'Ground Floor', shortLabel: 'G', levelOrder: 0 },
      { code: '1', flrId: 'flr-ab2-m', file: 'mezzanine.svg', label: 'Mezzanine Floor', shortLabel: 'M', levelOrder: 1 },
      { code: '2', flrId: 'flr-ab2-1', file: 'floor-1.svg', label: 'First Floor', shortLabel: '1', levelOrder: 2 },
      { code: '3', flrId: 'flr-ab2-2', file: 'floor-2.svg', label: 'Second Floor', shortLabel: '2', levelOrder: 3 },
      { code: '4', flrId: 'flr-ab2-3', file: 'floor-3.svg', label: 'Third Floor', shortLabel: '3', levelOrder: 4 },
      { code: '5', flrId: 'flr-ab2-4', file: 'floor-4.svg', label: 'Fourth Floor', shortLabel: '4', levelOrder: 5 },
      { code: '6', flrId: 'flr-ab2-5', file: 'floor-5.svg', label: 'Fifth Floor', shortLabel: '5', levelOrder: 6 },
    ],
  },
  {
    srcId: 'ADMIN',
    bldId: 'bld-admin',
    dir: 'admin',
    name: 'Administrative Block',
    floors: [
      { code: 'G', flrId: 'flr-admin-lg', file: 'lg.svg', label: 'Lower Ground Floor', shortLabel: 'LG', levelOrder: -1 },
      { code: '1', flrId: 'flr-admin-ug', file: 'ug.svg', label: 'Upper Ground Floor', shortLabel: 'UG', levelOrder: 0 },
      { code: '2', flrId: 'flr-admin-1', file: 'floor-1.svg', label: 'First Floor', shortLabel: '1', levelOrder: 1 },
    ],
  },
];

function applyCanonicalRoomOverride(srcId, code, r) {
  if (srcId === 'AB3' && code === 'G' && r.id === 'G-HE') {
    return {
      roomId: 'rm-ab3-prerana',
      name: 'Prerana Hall',
      type: 'seminar_hall',
      description: 'Ground floor seminar & presentation hall in Academic Block III (verify wing vs Physics Lab 02 on site).',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB3' && code === '5' && r.id === '5-HW') {
    return {
      roomId: 'rm-ab3-3502',
      roomNumber: '3502',
      name: 'CS01 / NoSQL / SSCD Lab',
      type: 'lab',
      description: 'Fifth floor Computer Science laboratory wing in Academic Block III.',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB3' && code === '7' && r.id === '7-HW') {
    return {
      roomId: 'rm-ab3-spoorthi',
      name: 'Spoorthi Conference Hall',
      type: 'seminar_hall',
      description: 'Seventh floor conference hall in Academic Block III.',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB2' && code === '6' && r.id === 'AB2-6-01') {
    return {
      roomId: 'rm-ab2-kalam',
      name: 'Kalam Auditorium',
      type: 'auditorium',
      description: 'Fifth floor auditorium in Academic Block II.',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB1' && code === 'G' && r.id === 'AB1-G-06') {
    return {
      roomId: 'rm-ab1-frfred',
      name: 'Fr Fred Memorial Hall',
      type: 'auditorium',
      description: 'Lower ground auditorium / seminar hall in Academic Block I.',
      isOfficialSeed: true,
    };
  }
  return null;
}

function wrapLabel(text, maxCharsPerLine, maxLines = 2) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxCharsPerLine) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (words.join(' ').length > lines.join(' ').length && lines.length > 0) {
    lines[lines.length - 1] = lines[lines.length - 1].slice(0, Math.max(3, maxCharsPerLine - 1)) + '…';
  }
  return lines;
}

const generatedFloors = [];
const generatedRooms = [];
const usedRoomIds = new Set();

// Fix overlapping PDF-traced rects cleanly (AB2 Toilets vs Staff, Admin Entrance)
function resolveRoomRects(srcId, code, roomsRaw) {
  const rooms = roomsRaw.map((r) => ({ ...r, rect: [...r.rect] }));
  const toilets = rooms.filter((r) => r.type === 'toilet');
  if (srcId === 'AB2') {
    for (const r of rooms) {
      if (r.type === 'toilet' || r.type === 'lobby') continue;
      for (const t of toilets) {
        const [ax, ay, aw, ah] = r.rect;
        const [bx, by, bw, bh] = t.rect;
        const ox = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
        const oy = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
        if (ox * oy > 2.0) {
          // Trim the overlapping bottom/top edge cleanly against toilet rect
          if (by <= ay && by + bh < ay + ah) {
            const newAy = by + bh + 0.25;
            r.rect[3] = Math.max(1.5, ay + ah - newAy);
            r.rect[1] = newAy;
          } else if (ay < by && ay + ah <= by + bh) {
            r.rect[3] = Math.max(1.5, by - 0.25 - ay);
          } else if (bx > ax && ax + aw > bx) {
            r.rect[2] = Math.max(1.5, bx - 0.25 - ax);
          }
        }
      }
    }
  }
  if (srcId === 'ADMIN' && code === 'G') {
    const ent = rooms.find((r) => r.id === 'ADMIN-ENT');
    if (ent) {
      // Shift entrance threshold badge slightly west outside the wall edge so it doesn't collide with Storage Room
      ent.rect = [-81.2, 62.45, 3.0, 3.0];
    }
  }
  return rooms;
}

for (const blkCfg of INDOOR_BLOCKS) {
  const srcBlk = B.blocks.find((b) => b.id === blkCfg.srcId);
  if (!srcBlk) throw new Error(`Missing block ${blkCfg.srcId}`);

  const allPts = [];
  for (const [ox, oy] of srcBlk.outline || []) allPts.push([ox, oy]);
  for (const flCfg of blkCfg.floors) {
    const srcFl = B.floors.find((f) => f.code === flCfg.code);
    for (const r of (srcFl?.rooms || []).filter((x) => x.block === blkCfg.srcId)) {
      allPts.push([r.rect[0], r.rect[1]], [r.rect[0] + r.rect[2], r.rect[1] + r.rect[3]]);
    }
    for (const [ox, oy] of plansJson[blkCfg.srcId]?.floors?.find((x) => x.code === flCfg.code)?.outline || []) {
      allPts.push([ox, oy]);
    }
  }
  for (const c of (B.connectors || []).filter((x) => x.block === blkCfg.srcId)) {
    allPts.push([c.rect[0], c.rect[1]], [c.rect[0] + c.rect[2], c.rect[1] + c.rect[3]]);
  }

  const minX = Math.min(...allPts.map((p) => p[0]));
  const maxX = Math.max(...allPts.map((p) => p[0]));
  const minY = Math.min(...allPts.map((p) => p[1]));
  const maxY = Math.max(...allPts.map((p) => p[1]));
  const PAD = 3.5;
  const PX = 10;
  const vbWidth = Math.round((maxX - minX + PAD * 2) * PX);
  const vbHeight = Math.round((maxY - minY + PAD * 2) * PX);

  const toX = (mx) => +((mx - minX + PAD) * PX).toFixed(1);
  const toYTop = (my, h) => +((maxY - (my + h) + PAD) * PX).toFixed(1);
  const toYPoint = (my) => +((maxY - my + PAD) * PX).toFixed(1);

  fs.mkdirSync(path.join(ROOT, 'public/floors', blkCfg.dir), { recursive: true });

  for (const flCfg of blkCfg.floors) {
    const srcFl = B.floors.find((f) => f.code === flCfg.code);
    const flRooms = resolveRoomRects(
      blkCfg.srcId,
      flCfg.code,
      (srcFl?.rooms || []).filter((x) => x.block === blkCfg.srcId)
    );
    const flCorridors = (srcFl?.corridors || []).filter((c) => c.zone === blkCfg.srcId);
    const flConnectors = (B.connectors || []).filter(
      (c) => c.block === blkCfg.srcId && (!c.floors || c.floors.includes(flCfg.code))
    );

    const floorOutline = plansJson[blkCfg.srcId]?.floors?.find((x) => x.code === flCfg.code)?.outline ?? srcBlk.floorOutlines?.[flCfg.code] ?? srcBlk.outline ?? [];
    const outlinePoly = floorOutline.map(([px, py]) => `${toX(px)},${toYPoint(py)}`).join(' ');

    const corridorEls = [];
    let corrIdx = 0;
    for (const c of flCorridors) {
      const [ax, ay] = c.a;
      const [bx, by] = c.b;
      const dx = Math.abs(bx - ax);
      const dy = Math.abs(by - ay);
      if (dx <= 0.35) {
        const yMin = Math.min(ay, by);
        const cx = (ax + bx) / 2;
        const w = 22;
        const h = Math.max(dy * PX, 22);
        corridorEls.push(`<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${+(toX(cx) - w / 2).toFixed(1)}" y="${toYTop(yMin, dy)}" width="${w}" height="${+h.toFixed(1)}" rx="3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.6" />`);
      } else if (dy <= 0.35) {
        const xMin = Math.min(ax, bx);
        const cy = (ay + by) / 2;
        const w = Math.max(dx * PX, 22);
        const h = 22;
        corridorEls.push(`<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${toX(xMin)}" y="${+(toYPoint(cy) - h / 2).toFixed(1)}" width="${+w.toFixed(1)}" height="${h}" rx="3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.6" />`);
      } else {
        const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 2.2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const mx = ax + (bx - ax) * t;
          const my = ay + (by - ay) * t;
          corridorEls.push(`<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${+(toX(mx) - 10).toFixed(1)}" y="${+(toYPoint(my) - 10).toFixed(1)}" width="20" height="20" rx="5" fill="#CBD5E1" />`);
        }
      }
    }

    const roomEls = [];
    const facilityEls = [];
    const labelEls = [];
    let hasEntrance = false;

    for (const r of flRooms) {
      const [rx, ry, rw, rh] = r.rect;
      const sx = toX(rx);
      const sy = toYTop(ry, rh);
      const sw = +(rw * PX).toFixed(1);
      const sh = +(rh * PX).toFixed(1);
      const cx = +(sx + sw / 2).toFixed(1);
      const cy = +(sy + sh / 2).toFixed(1);

      const override = applyCanonicalRoomOverride(blkCfg.srcId, flCfg.code, r);
      const rawId = override?.roomId ?? `rm-${slug(blkCfg.dir)}-${slug(flCfg.shortLabel)}-${slug(r.id.replace(new RegExp('^' + blkCfg.srcId + '-', 'i'), ''))}`;
      let roomId = rawId;
      let suffix = 2;
      while (usedRoomIds.has(roomId)) roomId = `${rawId}-${suffix++}`;
      usedRoomIds.add(roomId);

      const roomName = override?.name ?? r.name;
      const roomNumber = override?.roomNumber;
      const roomType = override?.type ?? mapRoomType(r.type, roomName);
      const isEntranceLobby = r.type === 'lobby' && (r.name.toLowerCase().includes('entrance') || r.name.toLowerCase().includes('lobby'));
      const style = TYPE_STYLE[roomType] ?? TYPE_STYLE.utility;

      if (isEntranceLobby) {
        hasEntrance = true;
        facilityEls.push(`<rect id="${roomId}" data-room-id="${roomId}" data-facility-type="entrance" data-room-type="${roomType}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.8" cursor="pointer" />`);
      } else if (roomType === 'restroom') {
        facilityEls.push(`<rect id="${roomId}" data-room-id="${roomId}" data-facility-type="restroom" data-room-type="restroom" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="4" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.5" cursor="pointer" />`);
      } else {
        roomEls.push(`<rect id="${roomId}" data-room-id="${roomId}" data-room-type="${roomType}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.8" cursor="pointer" />`);
        // Include extra T-wing rect (e.g. AB-III Floor 2 Library) without double roomId
        if (blkCfg.srcId === 'AB3') {
          const b3Fl = BLOCK3_RAW.floors.find((x) => x.code === flCfg.code);
          const b3Rm = b3Fl?.rooms?.find((x) => x.id === r.id);
          if (b3Rm?.extra) {
            for (const [ex, ey, ew, eh] of b3Rm.extra) {
              roomEls.push(`<rect id="${roomId}-ext" data-room-type="${roomType}" x="${toX(ex)}" y="${toYTop(ey, eh)}" width="${+(ew * PX).toFixed(1)}" height="${+(eh * PX).toFixed(1)}" rx="4" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.5" />`);
            }
          }
        }
      }

      const minDim = Math.min(sw, sh);
      if (sw >= 22 && sh >= 20) {
        const displayTitle = roomNumber ? `${roomNumber} · ${roomName}` : roomName;
        const fontSize = minDim >= 80 ? 11.5 : minDim >= 52 ? 9.5 : 7.5;
        const maxChars = Math.max(6, Math.floor((sw - 6) / (fontSize * 0.54)));
        const lines = wrapLabel(displayTitle, maxChars, sh >= 42 ? 2 : 1);
        const startY = cy - ((lines.length - 1) * (fontSize + 2)) / 2 + fontSize * 0.34;
        lines.forEach((ln, idx) => {
          labelEls.push(`<text x="${cx}" y="${+(startY + idx * (fontSize + 2)).toFixed(1)}" font-size="${fontSize}" font-weight="${idx === 0 ? 700 : 500}" fill="${isEntranceLobby ? '#854D0E' : style.text}">${escXml(ln)}</text>`);
        });
      }

      generatedRooms.push({
        id: roomId,
        buildingId: blkCfg.bldId,
        floorId: flCfg.flrId,
        ...(roomNumber ? { roomNumber } : {}),
        name: roomName,
        type: roomType,
        ...(override?.description
          ? { description: override.description }
          : r.verify
          ? { description: `From SJEC architect floor drawings (${blkCfg.name}, ${flCfg.label}) — verify on site.` }
          : {}),
        svgElementId: roomId,
        svgCenter: { x: cx, y: cy },
        verificationKind: override?.isOfficialSeed ? 'official' : 'architect',
      });
    }

    if (!hasEntrance && flCfg.code === 'G') {
      facilityEls.push(`<rect id="fac-${blkCfg.dir}-${flCfg.code}-entrance" data-facility-type="entrance" x="${+(vbWidth / 2 - 18).toFixed(1)}" y="${+(vbHeight - 36).toFixed(1)}" width="36" height="26" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.5" />`);
    }

    const connEls = [];
    for (const c of flConnectors) {
      const [rx, ry, rw, rh] = c.rect;
      const sx = toX(rx);
      const sy = toYTop(ry, rh);
      const sw = +(rw * PX).toFixed(1);
      const sh = +(rh * PX).toFixed(1);
      const cx = +(sx + sw / 2).toFixed(1);
      const cy = +(sy + sh / 2).toFixed(1);
      const isLift = c.kind === 'lift';
      const cid = `conn-${slug(blkCfg.dir)}-${slug(flCfg.shortLabel)}-${slug(c.id)}`;
      connEls.push(`<rect id="${cid}" data-connector-type="${isLift ? 'elevator' : 'stairs'}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="4" fill="${isLift ? '#F3E8FF' : '#DBEAFE'}" stroke="${isLift ? '#9333EA' : '#2563EB'}" stroke-width="1.6" />`);
      labelEls.push(`<text x="${cx}" y="${+(cy + 3).toFixed(1)}" font-size="7.5" font-weight="700" fill="${isLift ? '#6B21A8' : '#1E40AF'}">${isLift ? 'LIFT' : 'STAIRS'}</text>`);
    }

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbWidth} ${vbHeight}" role="img" aria-label="${escXml(blkCfg.name)} ${escXml(flCfg.label)} Floor Plan">`,
      `  <g id="layer-shell">`,
      `    <rect x="0" y="0" width="${vbWidth}" height="${vbHeight}" fill="#F1F5F9" />`,
      outlinePoly
        ? `    <polygon points="${outlinePoly}" fill="#FFFFFF" stroke="#475569" stroke-width="3.5" stroke-linejoin="round" />`
        : `    <rect x="20" y="20" width="${vbWidth - 40}" height="${vbHeight - 40}" rx="12" fill="#FFFFFF" stroke="#475569" stroke-width="3.5" />`,
      `    <text x="14" y="18" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#334155">${escXml(blkCfg.name.toUpperCase())} · ${escXml(flCfg.label.toUpperCase())} (NORTH UP)</text>`,
      `    <text x="14" y="${vbHeight - 10}" font-family="Inter, sans-serif" font-size="8.5" fill="#64748B">Scale 10px = 1m · SJEC Architect Drawings (verify room names on site)</text>`,
      `  </g>`,
      `  <g id="layer-corridors">`,
      ...corridorEls.map((l) => `    ${l}`),
      `  </g>`,
      `  <g id="layer-rooms">`,
      ...roomEls.map((l) => `    ${l}`),
      `  </g>`,
      `  <g id="layer-vertical-access">`,
      ...connEls.map((l) => `    ${l}`),
      `  </g>`,
      `  <g id="layer-facilities">`,
      ...facilityEls.map((l) => `    ${l}`),
      `  </g>`,
      `  <g id="layer-labels" font-family="Inter, sans-serif" pointer-events="none" text-anchor="middle">`,
      ...labelEls.map((l) => `    ${l}`),
      `  </g>`,
      `</svg>`,
      '',
    ].join('\n');

    const svgAssetPath = `floors/${blkCfg.dir}/${flCfg.file}`;
    fs.writeFileSync(path.join(ROOT, 'public', svgAssetPath), svg, 'utf8');

    generatedFloors.push({
      id: flCfg.flrId,
      buildingId: blkCfg.bldId,
      label: flCfg.label,
      shortLabel: flCfg.shortLabel,
      levelOrder: flCfg.levelOrder,
      svgAssetPath,
      svgViewBox: { width: vbWidth, height: vbHeight },
      verificationKind: blkCfg.srcId === 'AB3' ? 'official' : 'architect',
    });
  }
}

// Remaining 16 campus buildings: generate honest OSM perimeter shell + entrance SVGs for EVERY floor!
const EXTRA_BUILDINGS = [
  { oId: 'bldg-ab4', id: 'bld-ab4', dir: 'ab4', name: 'Academic Block IV — Civil Engineering', abbr: 'AB-IV', desc: 'Department of Civil Engineering & Civil Laboratories.', entNode: 'node-ab4-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-mech-complex', id: 'bld-mech-complex', dir: 'mech-complex', name: 'Mechanical Engineering Complex', abbr: 'Mech Block', desc: 'Department of Mechanical Engineering, faculty offices & classrooms.', entNode: 'node-mech-complex-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-civil-south', id: 'bld-civil-south', dir: 'civil-south', name: 'Civil Block', abbr: 'Civil Block', desc: 'South Civil Engineering block and laboratories.', entNode: 'node-civil-south-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-mech-workshop', id: 'bld-mech-workshop', dir: 'mech-workshop', name: 'IDEA-Lab', abbr: 'IDEA-Lab', desc: 'Innovation, design, engineering and applied research laboratory.', entNode: 'node-mech-workshop-main-ent', floors: ['G', '1'] },
  { oId: 'bldg-chapel', id: 'bld-chapel', dir: 'chapel', name: 'Saint Pio Chapel', abbr: 'Chapel', desc: 'Campus chapel in front of Academic Block II.', entNode: 'node-chapel-main-ent', floors: ['G', '1'] },
  { oId: 'bldg-canteen', id: 'bld-canteen', dir: 'canteen', name: 'Central Canteen & Food Court', abbr: 'Canteen', desc: 'Stationery on the ground floor, with dining across the first and second floors.', entNode: 'node-canteen-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-pnb-bank', id: 'bld-pnb-bank', dir: 'pnb-bank', name: 'Punjab National Bank', abbr: 'PNB Bank', desc: 'Small bank annex beside the canteen block.', entNode: 'node-pnb-bank-main-ent', floors: ['G'] },
  { oId: 'bldg-gents-hostel', id: 'bld-gents-hostel', dir: 'gents-hostel', name: 'Saint Joseph Boys Hostel', abbr: 'Boys Hostel', desc: 'On-campus boys residence hall in the northeast sector.', entNode: 'node-gents-hostel-main-ent', floors: ['G', '1', '2', '3', '4', '5', '6', '7'] },
  { oId: 'bldg-girls-hostel', id: 'bld-girls-hostel', dir: 'girls-hostel', name: 'Saint Joseph Girls Hostel', abbr: 'Girls Hostel', desc: 'On-campus ladies residence hall in the south sector.', entNode: 'node-girls-hostel-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-bethania', id: 'bld-bethania', dir: 'bethania', name: 'Bethania & Guest House', abbr: 'Bethania · Guest', desc: 'Combined Bethania and guest accommodation building north of Chapel.', entNode: 'node-bethania-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-parking-pavilion', id: 'bld-parking-pavilion', dir: 'parking-pavilion', name: 'Central Covered Parking Pavilion', abbr: 'Parking', desc: 'Covered two-wheeler and four-wheeler campus parking shelter beside Chapel.', entNode: 'node-parking-pavilion-main-ent', floors: ['G'] },
  { oId: 'bldg-main-gate', id: 'bld-main-gate', dir: 'main-gate', name: 'Main Entrance Security Gatehouse', abbr: 'Main Gate', desc: 'Primary campus security gate & visitor check-in point.', entNode: 'node-main-gate', floors: ['G'] },
  { oId: 'bldg-scholars-a', id: 'bld-scholars-a', dir: 'scholars-a', name: 'Club Department', abbr: 'Club Dept', desc: 'Campus Club Department building.', entNode: 'node-scholars-a-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-scholars-b', id: 'bld-scholars-b', dir: 'scholars-b', name: 'Bus Department', abbr: 'Bus Dept', desc: 'Campus Bus Department building.', entNode: 'node-scholars-b-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-substation', id: 'bld-substation', dir: 'substation', name: 'North Campus Electrical Substation', abbr: 'Substation', desc: 'Campus power distribution & backup generator facility.', entNode: 'node-substation-main-ent', floors: ['G'] },
];

const LEVEL_NAMES = {
  G: 'Ground Floor',
  1: 'First Floor',
  2: 'Second Floor',
  3: 'Third Floor',
  4: 'Fourth Floor',
  5: 'Fifth Floor',
  6: 'Sixth Floor',
  7: 'Seventh Floor',
};

const INDOOR_BUILDING_META = {
  'bld-ab3': {
    oId: 'bldg-ab3',
    name: 'Academic Block III',
    abbr: 'AB-III',
    desc: '7-floor academic block housing CSE, AI&ML labs, Prerana Hall (Ground), Room 3502 (5th Floor), and Spoorthi Conference Hall (7th Floor).',
    storeyCount: 7,
    entNode: 'node-ab3-main-ent',
    accEnt: ['node-ab3-main-ent'],
  },
  'bld-ab1': {
    oId: 'bldg-ab1',
    name: 'Academic Block I',
    abbr: 'AB-I',
    desc: '4-floor academic block (LG, UG, 1, 2) south of Admin & Student Square housing Fr Fred Memorial Hall (LG), labs, and classrooms.',
    entNode: 'node-ab1-main-ent',
  },
  'bld-ab2': {
    oId: 'bldg-ab2',
    name: 'Academic Block II',
    abbr: 'AB-II',
    desc: '5-floor academic block housing the Central Library and Kalam Auditorium.',
    storeyCount: 5,
    entNode: 'node-ab2-main-ent',
  },
  'bld-admin': {
    oId: 'bldg-admin',
    name: 'Administrative Block',
    abbr: 'Admin',
    desc: 'Two-floor administrative headquarters beneath a glass dome, north of the St Joseph Statue roundabout.',
    storeyCount: 2,
    entNode: 'node-admin-main-ent',
  },
};

const buildingsOut = [];

// Add exact OSM polygon & centers for all 4 detailed indoor buildings
for (const blkCfg of INDOOR_BLOCKS) {
  const meta = INDOOR_BUILDING_META[blkCfg.bldId];
  const feat = realBuildings.find((f) => f.properties.id === meta.oId);
  const ring = getRing(feat.geometry);
  const footprint = ring.map(([lng, lat]) => ({ lng: +lng.toFixed(6), lat: +lat.toFixed(6) }));
  const center = ringCenterLngLat(ring);
  buildingsOut.push({
    id: blkCfg.bldId,
    name: meta.name,
    abbreviation: meta.abbr,
    description: meta.desc,
    center,
    footprintPolygon: footprint,
    entranceNodeIds: [meta.entNode],
    ...(meta.accEnt ? { accessibleEntranceNodeIds: meta.accEnt } : {}),
    floorIds: blkCfg.floors.map((f) => f.flrId),
    ...(meta.storeyCount ? { storeyCount: meta.storeyCount } : {}),
    hasIndoorMap: true,
    verificationKind: 'architect',
  });
}

// Add all remaining 16 OSM buildings with true OSM floorplate perimeter + entrance SVG per floor
for (const eb of EXTRA_BUILDINGS) {
  const feat = realBuildings.find((f) => f.properties.id === eb.oId);
  const ring = getRing(feat.geometry);
  const footprint = ring.map(([lng, lat]) => ({ lng: +lng.toFixed(6), lat: +lat.toFixed(6) }));
  const center = ringCenterLngLat(ring);

  // Convert exact OSM footprint into North-up local meters for SVG shell (10px = 1m)
  const polyM = ring.map(toSceneM);
  const minX = Math.min(...polyM.map((p) => p[0]));
  const maxX = Math.max(...polyM.map((p) => p[0]));
  const minY = Math.min(...polyM.map((p) => p[1]));
  const maxY = Math.max(...polyM.map((p) => p[1]));
  const PAD = 3.5;
  const PX = 10;
  const vbWidth = Math.max(180, Math.round((maxX - minX + PAD * 2) * PX));
  const vbHeight = Math.max(180, Math.round((maxY - minY + PAD * 2) * PX));
  const toX = (mx) => +((mx - minX + PAD) * PX).toFixed(1);
  const toY = (my) => +((maxY - my + PAD) * PX).toFixed(1);
  const outlinePoly = polyM.map(([px, py]) => `${toX(px)},${toY(py)}`).join(' ');

  // Inscribed safe central floorplate rectangle (~58% width/depth of bbox centered on polygon centroid)
  const wM = +(maxX - minX).toFixed(1);
  const hM = +(maxY - minY).toFixed(1);
  const boxW = +(Math.max(4, wM * 0.56) * PX).toFixed(1);
  const boxH = +(Math.max(4, hM * 0.56) * PX).toFixed(1);
  const boxX = +((vbWidth - boxW) / 2).toFixed(1);
  const boxY = +((vbHeight - boxH) / 2).toFixed(1);
  const boxCx = +(vbWidth / 2).toFixed(1);
  const boxCy = +(vbHeight / 2).toFixed(1);

  fs.mkdirSync(path.join(ROOT, 'public/floors', eb.dir), { recursive: true });
  const flrIds = [];

  for (let i = 0; i < eb.floors.length; i++) {
    const code = eb.floors[i];
    const slugCode = code === 'G' ? 'ground' : `floor-${code}`;
    const fid = `flr-${eb.dir}-${code.toLowerCase()}`;
    flrIds.push(fid);
    const label = LEVEL_NAMES[code] ?? `Floor ${code}`;
    const shellRoomId = `rm-${eb.dir}-${code.toLowerCase()}-shell`;

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbWidth} ${vbHeight}" role="img" aria-label="${escXml(eb.name)} ${escXml(label)} Footprint">`,
      `  <g id="layer-shell">`,
      `    <rect x="0" y="0" width="${vbWidth}" height="${vbHeight}" fill="#F1F5F9" />`,
      `    <polygon points="${outlinePoly}" fill="#FFFFFF" stroke="#475569" stroke-width="3.5" stroke-linejoin="round" />`,
      `    <text x="12" y="16" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#334155">${escXml(eb.abbr.toUpperCase())} · ${escXml(label.toUpperCase())} (OSM SHELL · NORTH UP)</text>`,
      `    <text x="12" y="${vbHeight - 10}" font-family="Inter, sans-serif" font-size="8" fill="#64748B">Scale 10px = 1m · Interior room survey pending</text>`,
      `  </g>`,
      `  <g id="layer-corridors"></g>`,
      `  <g id="layer-rooms">`,
      `    <rect id="${shellRoomId}" data-room-id="${shellRoomId}" data-room-type="utility" x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="6" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="6 4" cursor="pointer" />`,
      `  </g>`,
      `  <g id="layer-vertical-access"></g>`,
      `  <g id="layer-facilities">`,
      `    <rect id="fac-${eb.dir}-${code.toLowerCase()}-ent" data-facility-type="entrance" x="${+(boxCx - 16).toFixed(1)}" y="${+(boxY + boxH + 2).toFixed(1)}" width="32" height="18" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.4" />`,
      `  </g>`,
      `  <g id="layer-labels" font-family="Inter, sans-serif" pointer-events="none" text-anchor="middle">`,
      `    <text x="${boxCx}" y="${boxCy - 4}" font-size="10.5" font-weight="700" fill="#334155">${escXml(eb.abbr)} · ${escXml(label)}</text>`,
      `    <text x="${boxCx}" y="${boxCy + 11}" font-size="8.5" fill="#64748B">OSM Footprint (${wM}×${hM}m · Interior Pending)</text>`,
      `  </g>`,
      `</svg>`,
      '',
    ].join('\n');

    const svgAssetPath = `floors/${eb.dir}/${slugCode}.svg`;
    fs.writeFileSync(path.join(ROOT, 'public', svgAssetPath), svg, 'utf8');

    generatedFloors.push({
      id: fid,
      buildingId: eb.id,
      label,
      shortLabel: code,
      levelOrder: i,
      svgAssetPath,
      svgViewBox: { width: vbWidth, height: vbHeight },
      verificationKind: 'sample',
    });

    generatedRooms.push({
      id: shellRoomId,
      buildingId: eb.id,
      floorId: fid,
      name: `${eb.abbr} Open Floorplate (Pending Survey)`,
      type: 'utility',
      description: `OSM building footprint (~${wM}×${hM}m) for ${eb.name}, ${label}. Individual interior rooms pending physical campus survey.`,
      svgElementId: shellRoomId,
      svgCenter: { x: boxCx, y: boxCy },
      verificationKind: 'sample',
    });
  }

  buildingsOut.push({
    id: eb.id,
    name: eb.name,
    abbreviation: eb.abbr,
    description: eb.desc,
    center,
    footprintPolygon: footprint,
    entranceNodeIds: [eb.entNode],
    floorIds: flrIds,
    hasIndoorMap: false,
    verificationKind: 'osm',
  });
}

// Write src/data/buildings.ts
const buildingsTs = [
  `import type { Building } from '../types/atlas';`,
  `import { ARCHITECT_DRAWING_META, SAMPLE_PLACEHOLDER_META } from './seedMeta';`,
  ``,
  `// Exact OpenStreetMap (ODbL) WGS84 building footprints & SJEC Architect Floor Drawings.`,
  `export const buildings: Building[] = [`,
  ...buildingsOut.map((b) => {
    const ver = b.verificationKind === 'architect' ? 'ARCHITECT_DRAWING_META' : 'SAMPLE_PLACEHOLDER_META';
    return `  {
    id: ${JSON.stringify(b.id)},
    name: ${JSON.stringify(b.name)},
    abbreviation: ${JSON.stringify(b.abbreviation)},
    description: ${JSON.stringify(b.description)},
    center: ${JSON.stringify(b.center)},
    footprintPolygon: ${JSON.stringify(b.footprintPolygon)},
    entranceNodeIds: ${JSON.stringify(b.entranceNodeIds)},${b.accessibleEntranceNodeIds ? `\n    accessibleEntranceNodeIds: ${JSON.stringify(b.accessibleEntranceNodeIds)},` : ''}
    floorIds: ${JSON.stringify(b.floorIds)},
    hasIndoorMap: ${b.hasIndoorMap},
    verification: ${ver},
  },`;
  }),
  `];`,
  ``,
].join('\n');
fs.writeFileSync(path.join(ROOT, 'src/data/buildings.ts'), buildingsTs, 'utf8');

// Write src/data/floors.ts
const floorsTs = [
  `import type { Floor } from '../types/atlas';`,
  `import { ARCHITECT_DRAWING_META, OFFICIAL_SEED_META, SAMPLE_PLACEHOLDER_META } from './seedMeta';`,
  ``,
  `export const floors: Floor[] = [`,
  ...generatedFloors.map((f) => {
    const ver =
      f.verificationKind === 'official'
        ? 'OFFICIAL_SEED_META'
        : f.verificationKind === 'architect'
        ? 'ARCHITECT_DRAWING_META'
        : 'SAMPLE_PLACEHOLDER_META';
    return `  {
    id: ${JSON.stringify(f.id)},
    buildingId: ${JSON.stringify(f.buildingId)},
    label: ${JSON.stringify(f.label)},
    shortLabel: ${JSON.stringify(f.shortLabel)},
    levelOrder: ${f.levelOrder},
    svgAssetPath: ${JSON.stringify(f.svgAssetPath)},
    svgViewBox: ${JSON.stringify(f.svgViewBox)},
    verification: ${ver},
  },`;
  }),
  `];`,
  ``,
].join('\n');
fs.writeFileSync(path.join(ROOT, 'src/data/floors.ts'), floorsTs, 'utf8');

// Write src/data/rooms.ts
const roomsTs = [
  `import type { Room } from '../types/atlas';`,
  `import { ARCHITECT_DRAWING_META, OFFICIAL_SEED_META, SAMPLE_PLACEHOLDER_META } from './seedMeta';`,
  ``,
  `export const rooms: Room[] = [`,
  ...generatedRooms.map((r) => {
    const ver =
      r.verificationKind === 'official'
        ? 'OFFICIAL_SEED_META'
        : r.verificationKind === 'architect'
        ? 'ARCHITECT_DRAWING_META'
        : 'SAMPLE_PLACEHOLDER_META';
    return `  {
    id: ${JSON.stringify(r.id)},
    buildingId: ${JSON.stringify(r.buildingId)},
    floorId: ${JSON.stringify(r.floorId)},${r.roomNumber ? `\n    roomNumber: ${JSON.stringify(r.roomNumber)},` : ''}
    name: ${JSON.stringify(r.name)},
    type: ${JSON.stringify(r.type)},${r.description ? `\n    description: ${JSON.stringify(r.description)},` : ''}
    svgElementId: ${JSON.stringify(r.svgElementId)},
    svgCenter: ${JSON.stringify(r.svgCenter)},
    verification: ${ver},
  },`;
  }),
  `];`,
  ``,
].join('\n');
fs.writeFileSync(path.join(ROOT, 'src/data/rooms.ts'), roomsTs, 'utf8');

console.log(`Generated ${generatedFloors.length} SVG floor plans across ${buildingsOut.length} buildings and ${generatedRooms.length} room/floorplate entries.`);
for (const b of buildingsOut) {
  console.log(`  ${b.id.padEnd(22)} center=${JSON.stringify(b.center)}`);
}
