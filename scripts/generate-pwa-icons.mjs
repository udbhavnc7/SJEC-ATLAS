/**
 * Generates deterministic SJEC ATLAS PWA icons (PNG, RGBA) with zero
 * dependencies. Run with: node scripts/generate-pwa-icons.mjs
 *
 * Brand: deep-slate rounded square, warm-white "A" mark, atlas-blue crossbar.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../public/icons');

const COLORS = {
  background: [11, 17, 32, 255], // #0B1120
  letter: [250, 249, 246, 255], // #FAF9F6
  accent: [37, 99, 235, 255], // #2563EB
};

const LEFT_LEG = [
  [0.5, 0.18],
  [0.435, 0.18],
  [0.2, 0.82],
  [0.325, 0.82],
];

const RIGHT_LEG = [
  [0.5, 0.18],
  [0.565, 0.18],
  [0.8, 0.82],
  [0.675, 0.82],
];

const CROSSBAR = [
  [0.315, 0.62],
  [0.685, 0.62],
  [0.685, 0.73],
  [0.315, 0.73],
];

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function inUnion(x, y, polygons) {
  return polygons.some((polygon) => pointInPolygon(x, y, polygon));
}

function insideRoundedRect(x, y, radius) {
  if (x < 0 || x > 1 || y < 0 || y > 1) return false;
  const cx = Math.min(Math.max(x, radius), 1 - radius);
  const cy = Math.min(Math.max(y, radius), 1 - radius);
  return Math.hypot(x - cx, y - cy) <= radius;
}

function blendPixel(pixels, width, x, y, color, coverage) {
  const offset = (y * width + x) * 4;
  if (coverage <= 0) return;
  const alpha = coverage * (color[3] / 255);
  for (let channel = 0; channel < 3; channel += 1) {
    pixels[offset + channel] = Math.round(
      color[channel] * alpha + pixels[offset + channel] * (1 - alpha)
    );
  }
  pixels[offset + 3] = Math.max(pixels[offset + 3], Math.round(alpha * 255));
}

function renderIcon(size, { maskable }) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  const radius = maskable ? 0 : 0.22;
  const safeScale = maskable ? 0.82 : 1;
  const samples = 4;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let backgroundCoverage = 0;
      let letterCoverage = 0;
      let accentCoverage = 0;

      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const nx = (x + (sx + 0.5) / samples) / size;
          const ny = (y + (sy + 0.5) / samples) / size;

          const bgInside = maskable ? true : insideRoundedRect(nx, ny, radius);
          if (bgInside) backgroundCoverage += 1;

          // Map into the maskable safe zone.
          const lx = 0.5 + (nx - 0.5) / safeScale;
          const ly = 0.5 + (ny - 0.5) / safeScale;

          if (inUnion(lx, ly, [LEFT_LEG, RIGHT_LEG])) letterCoverage += 1;
          if (inUnion(lx, ly, [CROSSBAR])) accentCoverage += 1;
        }
      }

      const totalSamples = samples * samples;
      const offset = (y * size + x) * 4;

      // Composite in order: background, warm-white legs, accent crossbar.
      blendPixel(pixels, size, x, y, COLORS.background, backgroundCoverage / totalSamples);
      blendPixel(pixels, size, x, y, COLORS.letter, letterCoverage / totalSamples);
      blendPixel(pixels, size, x, y, COLORS.accent, accentCoverage / totalSamples);
      pixels[offset + 3] = Math.round((backgroundCoverage / totalSamples) * 255);
    }
  }

  return pixels;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // no filter
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });

const targets = [
  { name: 'atlas-192.png', size: 192, maskable: false },
  { name: 'atlas-512.png', size: 512, maskable: false },
  { name: 'atlas-maskable-192.png', size: 192, maskable: true },
  { name: 'atlas-maskable-512.png', size: 512, maskable: true },
];

for (const target of targets) {
  const pixels = renderIcon(target.size, { maskable: target.maskable });
  const png = encodePng(target.size, pixels);
  writeFileSync(resolve(OUT_DIR, target.name), png);
  console.log(`wrote public/icons/${target.name} (${png.length} bytes)`);
}
