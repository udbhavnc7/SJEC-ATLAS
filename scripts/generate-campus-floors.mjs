import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const SCRATCH = 'C:/Users/LENOVO/.gemini/antigravity/brain/c2e5983c-56ba-4042-a969-3669d58eb8f4/scratch';
const CAMPUS_JS = path.join(SCRATCH, 'sjec_campus.js');
const OUTDOOR_JS = path.join(SCRATCH, 'sjec_outdoor.js');
const SCENE_JSON = path.join(ROOT, 'public/data/sjec-campus-3d-scene.json');

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(CAMPUS_JS, 'utf8'), ctx);
vm.runInContext(fs.readFileSync(OUTDOOR_JS, 'utf8'), ctx);

const B = ctx.window.BUILDING;
const O = ctx.window.SJEC_OUTDOOR;
const SCENE = JSON.parse(fs.readFileSync(SCENE_JSON, 'utf8'));

const ORIGIN_LNG = SCENE.origin.lng; // 74.8991
const ORIGIN_LAT = SCENE.origin.lat; // 12.9106
const M_PER_LAT = 111320;
const M_PER_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

// Fit exact linear transform from O meters (x, y) to SCENE meters (mx, mn)
// using matched OSM buildings so WGS84 coordinates match Blender 3D + OSM exactly.
const PAIRS = [
  ['bldg-ab3', '1537942437'],
  ['bldg-ab2', '1537949013'],
  ['bldg-admin', '1537952351'],
  ['bldg-chapel', '1537941341'],
  ['bldg-bethania', '1537925229'],
  ['bldg-guesthouse', '1537925232'],
  ['bldg-canteen', '1538919048'],
  ['bldg-civil-south', '1537949097'],
  ['bldg-ab4', '1537951217'],
  ['bldg-ab1', '1538919037'],
];

function bboxCenter(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

// Least-squares fit for mx = a*ox + b*oy + c, mz = d*ox + e*oy + f
function solveAffine() {
  const rows = [];
  for (const [oid, osm] of PAIRS) {
    const ob = O.buildings.find((b) => b.id === oid);
    const sb = SCENE.buildings.find((b) => String(b.osmId) === osm);
    if (!ob || !sb) continue;
    const [ox, oy] = bboxCenter(ob.poly);
    const [sx, sz] = bboxCenter(sb.polygonM);
    rows.push({ ox, oy, sx, sz });
  }
  // Simple 3x3 normal equations
  let sXX = 0, sXY = 0, sYY = 0, sX = 0, sY = 0, n = rows.length;
  let r1x = 0, r2x = 0, r3x = 0, r1z = 0, r2z = 0, r3z = 0;
  for (const r of rows) {
    sXX += r.ox * r.ox;
    sXY += r.ox * r.oy;
    sYY += r.oy * r.oy;
    sX += r.ox;
    sY += r.oy;
    r1x += r.ox * r.sx; r2x += r.oy * r.sx; r3x += r.sx;
    r1z += r.ox * r.sz; r2z += r.oy * r.sz; r3z += r.sz;
  }
  const solve3 = (A, b) => {
    const M = A.map((row, i) => [...row, b[i]]);
    for (let i = 0; i < 3; i++) {
      let piv = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
      [M[i], M[piv]] = [M[piv], M[i]];
      const div = M[i][i];
      for (let c = i; c < 4; c++) M[i][c] /= div;
      for (let r = 0; r < 3; r++) {
        if (r === i) continue;
        const f = M[r][i];
        for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
      }
    }
    return [M[0][3], M[1][3], M[2][3]];
  };
  const A = [
    [sXX, sXY, sX],
    [sXY, sYY, sY],
    [sX, sY, n],
  ];
  const cx = solve3(A, [r1x, r2x, r3x]);
  const cz = solve3(A, [r1z, r2z, r3z]);
  return (ox, oy) => {
    const mx = cx[0] * ox + cx[1] * oy + cx[2];
    const mn = cz[0] * ox + cz[1] * oy + cz[2];
    return {
      lng: +(ORIGIN_LNG + mx / M_PER_LNG).toFixed(6),
      lat: +(ORIGIN_LAT + mn / M_PER_LAT).toFixed(6),
    };
  };
}

const oMetersToLatLng = solveAffine();

function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

// Block specs for indoor-mapped blocks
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

// Canonical room overrides matching SJEC official PRD Section 19 & places.ts
function applyCanonicalRoomOverride(srcId, code, r) {
  if (srcId === 'AB3' && code === 'G' && r.id === 'G-HE') {
    return {
      roomId: 'rm-ab3-prerana',
      roomNumber: undefined,
      name: 'Prerana Hall',
      type: 'seminar_hall',
      description: 'Ground floor seminar & presentation hall in Academic Block III (architect plan labels wing as Physics Lab 02 — verify wing on site).',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB3' && code === '5' && r.id === '5-HW') {
    return {
      roomId: 'rm-ab3-3502',
      roomNumber: '3502',
      name: 'CS01 / NoSQL / SSCD Lab',
      type: 'lab',
      description: 'Fifth floor Computer Science laboratory wing in Academic Block III (architect plan labels wing as Seminar Hall West — verify room split on site).',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB3' && code === '7' && r.id === '7-HW') {
    return {
      roomId: 'rm-ab3-spoorthi',
      roomNumber: undefined,
      name: 'Spoorthi Conference Hall',
      type: 'seminar_hall',
      description: 'Seventh floor conference hall in Academic Block III.',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB2' && code === '6' && r.id === 'AB2-6-01') {
    return {
      roomId: 'rm-ab2-kalam',
      roomNumber: undefined,
      name: 'Kalam Auditorium',
      type: 'auditorium',
      description: 'Fifth floor auditorium in Academic Block II.',
      isOfficialSeed: true,
    };
  }
  if (srcId === 'AB1' && code === 'G' && r.id === 'AB1-G-06') {
    return {
      roomId: 'rm-ab1-frfred',
      roomNumber: undefined,
      name: 'Fr Fred Memorial Hall',
      type: 'auditorium',
      description: 'Lower ground auditorium / seminar hall in Academic Block I.',
      isOfficialSeed: true,
    };
  }
  return null;
}

const generatedFloors = [];
const generatedRooms = [];
const usedRoomIds = new Set();

function wrapLabel(text, maxCharsPerLine, maxLines = 2) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxCharsPerLine) {
      cur += ' ' + w;
    } else {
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

for (const blkCfg of INDOOR_BLOCKS) {
  const srcBlk = B.blocks.find((b) => b.id === blkCfg.srcId);
  if (!srcBlk) throw new Error(`Missing block ${blkCfg.srcId}`);

  // Compute unified building metric bounds across outline, rooms & connectors so all floors share consistent scale & alignment
  const allPts = [];
  for (const [ox, oy] of srcBlk.outline || []) allPts.push([ox, oy]);
  for (const flCfg of blkCfg.floors) {
    const srcFl = B.floors.find((f) => f.code === flCfg.code);
    for (const r of (srcFl?.rooms || []).filter((x) => x.block === blkCfg.srcId)) {
      allPts.push([r.rect[0], r.rect[1]], [r.rect[0] + r.rect[2], r.rect[1] + r.rect[3]]);
    }
  }
  for (const c of (B.connectors || []).filter((x) => x.block === blkCfg.srcId)) {
    allPts.push([c.rect[0], c.rect[1]], [c.rect[0] + c.rect[2], c.rect[1] + c.rect[3]]);
  }

  const minX = Math.min(...allPts.map((p) => p[0]));
  const maxX = Math.max(...allPts.map((p) => p[0]));
  const minY = Math.min(...allPts.map((p) => p[1]));
  const maxY = Math.max(...allPts.map((p) => p[1]));
  const PAD = 3.5; // meters border margin
  const PX = 10; // strictly 10px = 1m for floorSvgTo3D
  const vbWidth = Math.round((maxX - minX + PAD * 2) * PX);
  const vbHeight = Math.round((maxY - minY + PAD * 2) * PX);

  const toX = (mx) => +((mx - minX + PAD) * PX).toFixed(1);
  // Flip Y so North (+Y in O/B) points UP (-Y in SVG)
  const toYTop = (my, h) => +((maxY - (my + h) + PAD) * PX).toFixed(1);
  const toYPoint = (my) => +((maxY - my + PAD) * PX).toFixed(1);

  fs.mkdirSync(path.join(ROOT, 'public/floors', blkCfg.dir), { recursive: true });

  for (const flCfg of blkCfg.floors) {
    const srcFl = B.floors.find((f) => f.code === flCfg.code);
    const flRooms = (srcFl?.rooms || []).filter((x) => x.block === blkCfg.srcId);
    const flCorridors = (srcFl?.corridors || []).filter((c) => c.zone === blkCfg.srcId);
    const flConnectors = (B.connectors || []).filter(
      (c) => c.block === blkCfg.srcId && (!c.floors || c.floors.includes(flCfg.code))
    );

    // Building shell polygon
    const outlinePoly = (srcBlk.floorOutlines?.[flCfg.code] ?? srcBlk.outline ?? [])
      .map(([px, py]) => `${toX(px)},${toYPoint(py)}`)
      .join(' ');

    // Corridors SVG
    const corridorEls = [];
    let corrIdx = 0;
    for (const c of flCorridors) {
      const [ax, ay] = c.a;
      const [bx, by] = c.b;
      const dx = Math.abs(bx - ax);
      const dy = Math.abs(by - ay);
      if (dx <= 0.35) {
        // Vertical corridor segment
        const yMin = Math.min(ay, by);
        const cx = (ax + bx) / 2;
        const w = 22;
        const h = Math.max(dy * PX, 22);
        corridorEls.push(
          `<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${+(toX(cx) - w / 2).toFixed(1)}" y="${toYTop(yMin, dy)}" width="${w}" height="${+h.toFixed(1)}" rx="3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.6" />`
        );
      } else if (dy <= 0.35) {
        // Horizontal corridor segment
        const xMin = Math.min(ax, bx);
        const cy = (ay + by) / 2;
        const w = Math.max(dx * PX, 22);
        const h = 22;
        corridorEls.push(
          `<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${toX(xMin)}" y="${+(toYPoint(cy) - h / 2).toFixed(1)}" width="${+w.toFixed(1)}" height="${h}" rx="3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.6" />`
        );
      } else {
        // Angled wing corridor: emit small stepping pads so both 2D SVG & 3D cutaway look clean
        const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 2.2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const mx = ax + (bx - ax) * t;
          const my = ay + (by - ay) * t;
          corridorEls.push(
            `<rect id="corr-${blkCfg.dir}-${flCfg.code}-${corrIdx++}" x="${+(toX(mx) - 10).toFixed(1)}" y="${+(toYPoint(my) - 10).toFixed(1)}" width="20" height="20" rx="5" fill="#CBD5E1" />`
          );
        }
      }
    }

    // Separate entrance lobbies vs rooms vs toilets cleanly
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
      while (usedRoomIds.has(roomId)) {
        roomId = `${rawId}-${suffix++}`;
      }
      usedRoomIds.add(roomId);

      const roomName = override?.name ?? r.name;
      const roomNumber = override?.roomNumber;
      const roomType = override?.type ?? mapRoomType(r.type, roomName);
      const isEntranceLobby = r.type === 'lobby' && (r.name.toLowerCase().includes('entrance') || r.name.toLowerCase().includes('lobby'));
      const style = TYPE_STYLE[roomType] ?? TYPE_STYLE.utility;

      if (isEntranceLobby) {
        hasEntrance = true;
        facilityEls.push(
          `<rect id="${roomId}" data-room-id="${roomId}" data-facility-type="entrance" data-room-type="${roomType}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.8" cursor="pointer" />`
        );
      } else if (roomType === 'restroom') {
        facilityEls.push(
          `<rect id="${roomId}" data-room-id="${roomId}" data-facility-type="restroom" data-room-type="restroom" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="4" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.5" cursor="pointer" />`
        );
      } else {
        roomEls.push(
          `<rect id="${roomId}" data-room-id="${roomId}" data-room-type="${roomType}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.8" cursor="pointer" />`
        );
      }

      // Label inside box scaled to room size
      const minDim = Math.min(sw, sh);
      if (sw >= 22 && sh >= 20) {
        const displayTitle = roomNumber ? `${roomNumber} · ${roomName}` : roomName;
        const fontSize = minDim >= 80 ? 11.5 : minDim >= 52 ? 9.5 : 7.5;
        const maxChars = Math.max(6, Math.floor((sw - 6) / (fontSize * 0.54)));
        const lines = wrapLabel(displayTitle, maxChars, sh >= 42 ? 2 : 1);
        const startY = cy - ((lines.length - 1) * (fontSize + 2)) / 2 + fontSize * 0.34;
        lines.forEach((ln, idx) => {
          labelEls.push(
            `<text x="${cx}" y="${+(startY + idx * (fontSize + 2)).toFixed(1)}" font-size="${fontSize}" font-weight="${idx === 0 ? 700 : 500}" fill="${isEntranceLobby ? '#854D0E' : style.text}">${escXml(ln)}</text>`
          );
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
        isOfficialSeed: Boolean(override?.isOfficialSeed),
      });
    }

    // Ensure AB3 Ground explicitly has an entrance facility marker
    if (!hasEntrance && flCfg.code === 'G') {
      const entW = 36, entH = 26;
      const sx = +(vbWidth / 2 - entW / 2).toFixed(1);
      const sy = +(vbHeight - 36).toFixed(1);
      facilityEls.push(
        `<rect id="fac-${blkCfg.dir}-${flCfg.code}-entrance" data-facility-type="entrance" x="${sx}" y="${sy}" width="${entW}" height="${entH}" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.5" />`
      );
      hasEntrance = true;
    }

    // Vertical access (stairs & lifts)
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
      connEls.push(
        `<rect id="${cid}" data-connector-type="${isLift ? 'elevator' : 'stairs'}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="4" fill="${isLift ? '#F3E8FF' : '#DBEAFE'}" stroke="${isLift ? '#9333EA' : '#2563EB'}" stroke-width="1.6" />`
      );
      labelEls.push(
        `<text x="${cx}" y="${+(cy + 3).toFixed(1)}" font-size="7.5" font-weight="700" fill="${isLift ? '#6B21A8' : '#1E40AF'}">${isLift ? 'LIFT' : 'STAIRS'}</text>`
      );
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
      source: srcBlk.id === 'AB3' ? 'architect_or_official' : 'architect',
    });
  }
}

// Secondary campus buildings with complete floor listings (without indoor room SVGs yet)
const EXTRA_BUILDINGS = [
  { oId: 'bldg-ab4', id: 'bld-ab4', name: 'Academic Block IV — Civil Engineering', abbr: 'AB-IV', desc: 'Department of Civil Engineering & Civil Laboratories.', entNode: 'node-ab4-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-mech-complex', id: 'bld-mech-complex', name: 'Mechanical Engineering Complex', abbr: 'Mech Block', desc: 'Department of Mechanical Engineering, faculty offices & classrooms.', entNode: 'node-mech-complex-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-civil-south', id: 'bld-civil-south', name: 'Civil Block & Environmental Labs', abbr: 'Civil Labs', desc: 'South Civil Engineering testing & environmental laboratories.', entNode: 'node-civil-south-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-mech-workshop', id: 'bld-mech-workshop', name: 'Central Mechanical Workshops (Green Bay)', abbr: 'Workshops', desc: 'Mechanical manufacturing, foundry, machining & workshop bays.', entNode: 'node-mech-workshop-main-ent', floors: ['G', '1'] },
  { oId: 'bldg-chapel', id: 'bld-chapel', name: 'Saint Pio Chapel', abbr: 'Chapel', desc: 'Campus chapel in front of Academic Block II.', entNode: 'node-chapel-main-ent', floors: ['G', '1'] },
  { oId: 'bldg-canteen', id: 'bld-canteen', name: 'Central Canteen & Food Court', abbr: 'Canteen', desc: 'Campus canteen, dining area and Lassi Corner food stalls.', entNode: 'node-canteen-main-ent', floors: ['G', '1'] },
  { oId: 'bldg-gents-hostel', id: 'bld-gents-hostel', name: 'Saint Joseph Boys Hostel', abbr: 'Boys Hostel', desc: 'On-campus boys residence hall in the northeast sector.', entNode: 'node-gents-hostel-main-ent', floors: ['G', '1', '2', '3', '4', '5', '6', '7'] },
  { oId: 'bldg-girls-hostel', id: 'bld-girls-hostel', name: 'Saint Joseph Girls Hostel', abbr: 'Girls Hostel', desc: 'On-campus ladies residence hall in the south sector.', entNode: 'node-girls-hostel-main-ent', floors: ['G', '1', '2', '3', '4'] },
  { oId: 'bldg-bethania', id: 'bld-bethania', name: 'Bethania House', abbr: 'Bethania', desc: 'Campus residence and pastoral administrative building north of Chapel.', entNode: 'node-bethania-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-guesthouse', id: 'bld-guesthouse', name: 'SJEC Guest House & VIP Suites', abbr: 'Guest House', desc: 'Official campus guest accommodation north of Bethania House.', entNode: 'node-guesthouse-main-ent', floors: ['G', '1', '2'] },
  { oId: 'bldg-parking-pavilion', id: 'bld-parking-pavilion', name: 'Central Covered Parking Pavilion', abbr: 'Parking', desc: 'Covered two-wheeler and four-wheeler campus parking shelter.', entNode: 'node-parking-pavilion-main-ent', floors: ['G'] },
  { oId: 'bldg-main-gate', id: 'bld-main-gate', name: 'Main Entrance Security Gatehouse', abbr: 'Main Gate', desc: 'Primary campus security gate & visitor check-in point.', entNode: 'node-main-gate', floors: ['G'] },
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
    desc: '8-floor academic block housing CSE, AI&ML labs, Prerana Hall (Ground), Room 3502 (5th Floor), and Spoorthi Conference Hall (7th Floor).',
    entNode: 'node-ab3-main-ent',
    accEnt: ['node-ab3-main-ent'],
  },
  'bld-ab1': {
    oId: 'bldg-ab1',
    name: 'Academic Block I',
    abbr: 'AB-I',
    desc: '4-floor academic block (LG, UG, 1, 2) housing Fr Fred Memorial Hall (LG), labs, and classrooms.',
    entNode: 'node-ab1-main-ent',
  },
  'bld-ab2': {
    oId: 'bldg-ab2',
    name: 'Academic Block II',
    abbr: 'AB-II',
    desc: '7-level academic block (G, M, 1–5) housing Central Library (Ground) and Kalam Auditorium (5th Floor).',
    entNode: 'node-ab2-main-ent',
  },
  'bld-admin': {
    oId: 'bldg-admin',
    name: 'Administrative Block',
    abbr: 'Admin',
    desc: '3-floor administrative headquarters (LG, UG, 1) housing offices, Board Room, Director, and Principal offices.',
    entNode: 'node-admin-main-ent',
  },
};

const buildingsOut = [];

// 1. Mapped indoor buildings first
for (const blkCfg of INDOOR_BLOCKS) {
  const meta = INDOOR_BUILDING_META[blkCfg.bldId];
  const ob = O.buildings.find((b) => b.id === meta.oId);
  const footprint = ob.poly.map(([px, py]) => oMetersToLatLng(px, py));
  const [ocx, ocy] = bboxCenter(ob.poly);
  const center = oMetersToLatLng(ocx, ocy);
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
    hasIndoorMap: true,
    verificationKind: 'architect',
  });
}

// 2. Remaining campus buildings (with complete floor lists)
for (const eb of EXTRA_BUILDINGS) {
  const ob = O.buildings.find((b) => b.id === eb.oId);
  if (!ob) throw new Error(`Missing O building ${eb.oId}`);
  const footprint = ob.poly.map(([px, py]) => oMetersToLatLng(px, py));
  const [ocx, ocy] = bboxCenter(ob.poly);
  const center = oMetersToLatLng(ocx, ocy);
  const flrIds = [];
  for (let i = 0; i < eb.floors.length; i++) {
    const code = eb.floors[i];
    const fid = `flr-${eb.id.replace(/^bld-/, '')}-${code.toLowerCase()}`;
    flrIds.push(fid);
    generatedFloors.push({
      id: fid,
      buildingId: eb.id,
      label: LEVEL_NAMES[code] ?? `Floor ${code}`,
      shortLabel: code,
      levelOrder: i,
      svgAssetPath: undefined,
      svgViewBox: undefined,
      source: 'osm',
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
  `// Generated from OpenStreetMap campus footprints & SJEC Architect Floor Drawings (via sjec-navigator reference).`,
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
      f.source === 'architect_or_official'
        ? 'OFFICIAL_SEED_META'
        : f.source === 'architect'
        ? 'ARCHITECT_DRAWING_META'
        : 'SAMPLE_PLACEHOLDER_META';
    return `  {
    id: ${JSON.stringify(f.id)},
    buildingId: ${JSON.stringify(f.buildingId)},
    label: ${JSON.stringify(f.label)},
    shortLabel: ${JSON.stringify(f.shortLabel)},
    levelOrder: ${f.levelOrder},${f.svgAssetPath ? `\n    svgAssetPath: ${JSON.stringify(f.svgAssetPath)},` : ''}${f.svgViewBox ? `\n    svgViewBox: ${JSON.stringify(f.svgViewBox)},` : ''}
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
  `import { ARCHITECT_DRAWING_META, OFFICIAL_SEED_META } from './seedMeta';`,
  ``,
  `export const rooms: Room[] = [`,
  ...generatedRooms.map((r) => {
    const ver = r.isOfficialSeed ? 'OFFICIAL_SEED_META' : 'ARCHITECT_DRAWING_META';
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

console.log(`Generated ${generatedFloors.filter((f) => f.svgAssetPath).length} SVG floor plans, ${generatedFloors.length} total floor listings across ${buildingsOut.length} buildings, and ${generatedRooms.length} indoor rooms.`);
// Print entrance node coordinates for routeGraph & places alignment
console.log('--- Building WGS84 centers ---');
for (const b of buildingsOut) {
  console.log(`  ${b.id.padEnd(22)} center=${JSON.stringify(b.center)} ent=${b.entranceNodeIds[0]}`);
}
