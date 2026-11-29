import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { encodeQr, qrMatrixToSvg } from '../qrEncoder';

const QUIET_ZONE = 4;
const MODULE_PIXELS = 4;

/**
 * Rasterises a matrix to RGBA pixels and decodes it with an independent QR
 * reader. This is the proof that generated checkpoint cards are scannable.
 */
function decodeMatrix(matrix: ReturnType<typeof encodeQr>): string | null {
  const modulesPerSide = matrix.size + QUIET_ZONE * 2;
  const width = modulesPerSide * MODULE_PIXELS;
  const height = width;
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const moduleX = Math.floor(x / MODULE_PIXELS) - QUIET_ZONE;
      const moduleY = Math.floor(y / MODULE_PIXELS) - QUIET_ZONE;
      const dark =
        moduleX >= 0 &&
        moduleX < matrix.size &&
        moduleY >= 0 &&
        moduleY < matrix.size &&
        matrix.modules[moduleY][moduleX];
      const value = dark ? 0 : 255;
      const offset = (y * width + x) * 4;
      pixels[offset] = value;
      pixels[offset + 1] = value;
      pixels[offset + 2] = value;
      pixels[offset + 3] = 255;
    }
  }

  const result = jsQR(pixels, width, height, { inversionAttempts: 'dontInvert' });
  return result?.data ?? null;
}

describe('Phase 5.3 — QR checkpoint encoder', () => {
  it('round-trips a real checkpoint URL through an independent decoder', () => {
    const url = 'https://sjec-atlas.example.in/?startNode=node-ab3-main-ent';
    const matrix = encodeQr(url);

    expect(matrix.size).toBe(17 + matrix.version * 4);
    expect(decodeMatrix(matrix)).toBe(url);
  });

  it('round-trips short and long payloads', () => {
    const payloads = [
      'SJEC ATLAS',
      'https://sjec-atlas.example.in/?startNode=node-main-gate',
      `https://sjec-atlas.example.in/?startNode=node-${'x'.repeat(120)}`,
    ];

    for (const payload of payloads) {
      const matrix = encodeQr(payload);
      expect(decodeMatrix(matrix), `payload of ${payload.length} bytes`).toBe(payload);
    }
  });

  it('selects the smallest version that fits the payload', () => {
    const short = encodeQr('SJEC');
    const long = encodeQr('https://sjec-atlas.example.in/?startNode=node-ab3-rm-3502');

    expect(short.version).toBe(1);
    expect(long.version).toBeGreaterThan(short.version);
    expect(long.version).toBeLessThanOrEqual(10);
  });

  it('draws the three finder patterns and the fixed dark module', () => {
    const matrix = encodeQr('https://sjec-atlas.example.in/');
    const { size, modules } = matrix;

    for (const [left, top] of [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ]) {
      // Outer ring is dark, inner ring is light, 3×3 core is dark.
      expect(modules[top][left]).toBe(true);
      expect(modules[top + 1][left + 1]).toBe(false);
      expect(modules[top + 3][left + 3]).toBe(true);
    }

    expect(modules[size - 8][8]).toBe(true);
  });

  it('picks a mask between 0 and 7 and keeps function modules intact', () => {
    const matrix = encodeQr('https://sjec-atlas.example.in/?startNode=node-main-gate');

    expect(matrix.mask).toBeGreaterThanOrEqual(0);
    expect(matrix.mask).toBeLessThanOrEqual(7);
    // Timing pattern alternates regardless of the chosen mask.
    for (let x = 8; x < matrix.size - 8; x += 1) {
      expect(matrix.modules[6][x]).toBe(x % 2 === 0);
    }
  });

  it('rejects payloads that exceed version 10 capacity', () => {
    expect(() => encodeQr('x'.repeat(214))).toThrow(/too long/i);
  });

  it('renders a self-contained SVG with a quiet zone and escaped label', () => {
    const matrix = encodeQr('https://sjec-atlas.example.in/?startNode=node-main-gate');
    const svg = qrMatrixToSvg(matrix, { label: 'QR for "Main Gate" & more' });

    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('viewBox="0 0 ');
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('&quot;Main Gate&quot; &amp; more');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('href=');

    // Quiet zone is 4 modules on each side at 4 px per module.
    const expectedSize = (matrix.size + 8) * 4;
    expect(svg).toContain(`viewBox="0 0 ${expectedSize} ${expectedSize}"`);
  });
});
