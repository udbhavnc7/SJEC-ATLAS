/**
 * Dependency-free QR Code encoder (byte mode, error-correction level M).
 *
 * Why hand-rolled: the printable checkpoint sheet must work at build time and
 * in tests without pulling a QR library into the app bundle. The implementation
 * follows ISO/IEC 18004 and is verified by decoding its output with `jsqr` in
 * `qrEncoder.test.ts` — so "scannable" is a tested claim, not an assumption.
 *
 * Supported versions: 1–10 (up to 213 UTF-8 bytes at level M), which is ample
 * for `https://<host>/<base>/?startNode=<node-id>` checkpoint URLs.
 */

export interface QrMatrix {
  version: number;
  /** Modules per side (21 for version 1, growing by 4 per version). */
  size: number;
  /** `true` means a dark module. Indexed `[y][x]`. */
  modules: boolean[][];
  /** Chosen mask pattern, 0–7. */
  mask: number;
}

interface BlockGroup {
  blocks: number;
  dataCodewords: number;
}

interface BlockSpec {
  eccPerBlock: number;
  groups: BlockGroup[];
}

/** Reed–Solomon block layout for error-correction level M, versions 1–10. */
const RS_BLOCKS_M: Record<number, BlockSpec> = {
  1: { eccPerBlock: 10, groups: [{ blocks: 1, dataCodewords: 16 }] },
  2: { eccPerBlock: 16, groups: [{ blocks: 1, dataCodewords: 28 }] },
  3: { eccPerBlock: 26, groups: [{ blocks: 1, dataCodewords: 44 }] },
  4: { eccPerBlock: 18, groups: [{ blocks: 2, dataCodewords: 32 }] },
  5: { eccPerBlock: 24, groups: [{ blocks: 2, dataCodewords: 43 }] },
  6: { eccPerBlock: 16, groups: [{ blocks: 4, dataCodewords: 27 }] },
  7: { eccPerBlock: 18, groups: [{ blocks: 4, dataCodewords: 31 }] },
  8: {
    eccPerBlock: 22,
    groups: [
      { blocks: 2, dataCodewords: 38 },
      { blocks: 2, dataCodewords: 39 },
    ],
  },
  9: {
    eccPerBlock: 22,
    groups: [
      { blocks: 3, dataCodewords: 36 },
      { blocks: 2, dataCodewords: 37 },
    ],
  },
  10: {
    eccPerBlock: 26,
    groups: [
      { blocks: 4, dataCodewords: 43 },
      { blocks: 1, dataCodewords: 44 },
    ],
  },
};

const MIN_VERSION = 1;
const MAX_VERSION = 10;
const ECC_BITS_M = 0b00;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMultiply(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function dataCodewordCount(spec: BlockSpec): number {
  return spec.groups.reduce(
    (total, group) => total + group.blocks * group.dataCodewords,
    0
  );
}

function totalCodewordCount(spec: BlockSpec): number {
  const blockCount = spec.groups.reduce((total, group) => total + group.blocks, 0);
  return dataCodewordCount(spec) + blockCount * spec.eccPerBlock;
}

function chooseVersion(byteLength: number): number {
  for (let version = MIN_VERSION; version <= MAX_VERSION; version += 1) {
    const spec = RS_BLOCKS_M[version];
    const countBits = version <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= dataCodewordCount(spec) * 8) return version;
  }
  throw new Error(
    `QR payload is too long (${byteLength} bytes); maximum supported is 213 bytes at level M.`
  );
}

function generatorPolynomial(degree: number): number[] {
  let polynomial = [1];
  for (let i = 0; i < degree; i += 1) {
    const root = GF_EXP[i];
    const next = new Array<number>(polynomial.length + 1).fill(0);
    for (let j = 0; j < polynomial.length; j += 1) {
      next[j] ^= polynomial[j];
      next[j + 1] ^= gfMultiply(polynomial[j], root);
    }
    polynomial = next;
  }
  return polynomial;
}

function reedSolomon(data: number[], degree: number): number[] {
  const generator = generatorPolynomial(degree);
  const remainder = new Array<number>(degree).fill(0);

  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i += 1) {
      remainder[i] ^= gfMultiply(generator[i + 1], factor);
    }
  }

  return remainder;
}

function pushBits(buffer: number[], value: number, length: number): void {
  for (let i = length - 1; i >= 0; i -= 1) buffer.push((value >>> i) & 1);
}

function buildCodewords(bytes: Uint8Array, version: number): number[] {
  const spec = RS_BLOCKS_M[version];
  const capacityBits = dataCodewordCount(spec) * 8;
  const bits: number[] = [];

  pushBits(bits, 0b0100, 4); // byte mode
  pushBits(bits, bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) pushBits(bits, byte, 8);

  const terminator = Math.min(4, capacityBits - bits.length);
  pushBits(bits, 0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    dataCodewords.push(byte);
  }

  let pad = 0xec;
  while (dataCodewords.length < dataCodewordCount(spec)) {
    dataCodewords.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }

  const blocks: Array<{ data: number[]; ecc: number[] }> = [];
  let offset = 0;
  for (const group of spec.groups) {
    for (let block = 0; block < group.blocks; block += 1) {
      const data = dataCodewords.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      blocks.push({ data, ecc: reedSolomon(data, spec.eccPerBlock) });
    }
  }

  const codewords: number[] = [];
  const longestBlock = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < longestBlock; i += 1) {
    for (const block of blocks) {
      if (i < block.data.length) codewords.push(block.data[i]);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i += 1) {
    for (const block of blocks) codewords.push(block.ecc[i]);
  }

  const expected = totalCodewordCount(spec);
  if (codewords.length !== expected) {
    throw new Error(
      `QR codeword interleave produced ${codewords.length} codewords, expected ${expected}.`
    );
  }

  return codewords;
}

function alignmentPatternPositions(version: number): number[] {
  if (version === 1) return [];
  const size = version * 4 + 17;
  const count = Math.floor(version / 7) + 2;
  const step =
    version === 32
      ? 26
      : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const positions = [6];
  for (let position = size - 7; positions.length < count; position -= step) {
    positions.splice(1, 0, position);
  }
  return positions;
}

function formatBits(mask: number): number {
  const data = (ECC_BITS_M << 3) | mask;
  let remainder = data;
  for (let i = 0; i < 10; i += 1) {
    remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  }
  return ((data << 10) | remainder) ^ 0x5412;
}

function versionBits(version: number): number {
  let remainder = version;
  for (let i = 0; i < 12; i += 1) {
    remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  }
  return (version << 12) | remainder;
}

function bit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

function maskCondition(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      throw new Error(`Unsupported QR mask ${mask}`);
  }
}

function penaltyScore(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  // Rule 1 — runs of five or more identical modules.
  for (let y = 0; y < size; y += 1) {
    let runColor = modules[y][0];
    let runLength = 1;
    for (let x = 1; x < size; x += 1) {
      if (modules[y][x] === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) score += 3 + (runLength - 5);
        runColor = modules[y][x];
        runLength = 1;
      }
    }
    if (runLength >= 5) score += 3 + (runLength - 5);
  }

  for (let x = 0; x < size; x += 1) {
    let runColor = modules[0][x];
    let runLength = 1;
    for (let y = 1; y < size; y += 1) {
      if (modules[y][x] === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) score += 3 + (runLength - 5);
        runColor = modules[y][x];
        runLength = 1;
      }
    }
    if (runLength >= 5) score += 3 + (runLength - 5);
  }

  // Rule 2 — 2×2 blocks of one color.
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = modules[y][x];
      if (
        modules[y][x + 1] === color &&
        modules[y + 1][x] === color &&
        modules[y + 1][x + 1] === color
      ) {
        score += 3;
      }
    }
  }

  // Rule 3 — finder-like 1:1:3:1:1 patterns with four light modules.
  const patternA = [true, false, true, true, true, false, true, false, false, false, false];
  const patternB = [false, false, false, false, true, false, true, true, true, false, true];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x <= size - 11; x += 1) {
      let matchesA = true;
      let matchesB = true;
      for (let i = 0; i < 11; i += 1) {
        const value = modules[y][x + i];
        if (value !== patternA[i]) matchesA = false;
        if (value !== patternB[i]) matchesB = false;
        if (!matchesA && !matchesB) break;
      }
      if (matchesA) score += 40;
      if (matchesB) score += 40;
    }
  }

  for (let x = 0; x < size; x += 1) {
    for (let y = 0; y <= size - 11; y += 1) {
      let matchesA = true;
      let matchesB = true;
      for (let i = 0; i < 11; i += 1) {
        const value = modules[y + i][x];
        if (value !== patternA[i]) matchesA = false;
        if (value !== patternB[i]) matchesB = false;
        if (!matchesA && !matchesB) break;
      }
      if (matchesA) score += 40;
      if (matchesB) score += 40;
    }
  }

  // Rule 4 — deviation from a 50% dark ratio.
  let dark = 0;
  for (const row of modules) {
    for (const module of row) if (module) dark += 1;
  }
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;

  return score;
}

/**
 * Encodes text as a QR Code matrix at error-correction level M.
 * Throws for payloads longer than 213 UTF-8 bytes.
 */
export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const modules: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );

  const setFunction = (x: number, y: number, dark: boolean): void => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };

  // Timing patterns first; finders overwrite their intersections.
  for (let i = 0; i < size; i += 1) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }

  const drawFinder = (left: number, top: number): void => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const x = left + dx;
        const y = top + dy;
        if (x < 0 || x >= size || y < 0 || y >= size) continue;
        const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        setFunction(x, y, distance !== 2 && distance !== 4);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  const alignPositions = alignmentPatternPositions(version);
  for (let i = 0; i < alignPositions.length; i += 1) {
    for (let j = 0; j < alignPositions.length; j += 1) {
      const overlapsFinder =
        (i === 0 && j === 0) ||
        (i === 0 && j === alignPositions.length - 1) ||
        (i === alignPositions.length - 1 && j === 0);
      if (overlapsFinder) continue;

      const centerX = alignPositions[i];
      const centerY = alignPositions[j];
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunction(
            centerX + dx,
            centerY + dy,
            Math.max(Math.abs(dx), Math.abs(dy)) !== 1
          );
        }
      }
    }
  }

  const drawFormatBits = (mask: number): void => {
    const bits = formatBits(mask);

    for (let i = 0; i <= 5; i += 1) setFunction(8, i, bit(bits, i));
    setFunction(8, 7, bit(bits, 6));
    setFunction(8, 8, bit(bits, 7));
    setFunction(7, 8, bit(bits, 8));
    for (let i = 9; i < 15; i += 1) setFunction(14 - i, 8, bit(bits, i));

    for (let i = 0; i < 8; i += 1) setFunction(size - 1 - i, 8, bit(bits, i));
    for (let i = 8; i < 15; i += 1) setFunction(8, size - 15 + i, bit(bits, i));
    setFunction(8, size - 8, true);
  };

  drawFormatBits(0); // reserve the format areas before data placement

  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const value = bit(bits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(a, b, value);
      setFunction(b, a, value);
    }
  }

  // Zigzag data placement, skipping the vertical timing column.
  let dataIndex = 0;
  const totalBits = codewords.length * 8;
  const dataBit = (index: number): boolean =>
    ((codewords[index >>> 3] >>> (7 - (index & 7))) & 1) !== 0;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      for (let column = 0; column < 2; column += 1) {
        const x = right - column;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vertical : vertical;
        if (!isFunction[y][x] && dataIndex < totalBits) {
          modules[y][x] = dataBit(dataIndex);
          dataIndex += 1;
        }
      }
    }
  }

  const applyMask = (mask: number): void => {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!isFunction[y][x] && maskCondition(mask, x, y)) {
          modules[y][x] = !modules[y][x];
        }
      }
    }
  };

  let bestMask = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    applyMask(mask);
    drawFormatBits(mask);
    const penalty = penaltyScore(modules);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
    }
    applyMask(mask); // undo — XOR is its own inverse
  }

  applyMask(bestMask);
  drawFormatBits(bestMask);

  return { version, size, modules, mask: bestMask };
}

export interface QrSvgOptions {
  /** Pixels per module in the generated viewBox. Defaults to 4. */
  moduleSize?: number;
  /** Quiet-zone width in modules. Defaults to the standard 4. */
  quietZone?: number;
  dark?: string;
  light?: string;
  /** Accessible label announced by screen readers. */
  label?: string;
}

/**
 * Renders the matrix as a crisp, printable SVG string. The output contains no
 * external references and is safe to inline into print sheets.
 */
export function qrMatrixToSvg(matrix: QrMatrix, options: QrSvgOptions = {}): string {
  const moduleSize = options.moduleSize ?? 4;
  const quietZone = options.quietZone ?? 4;
  const dark = options.dark ?? '#0B1120';
  const light = options.light ?? '#FFFFFF';
  const totalModules = matrix.size + quietZone * 2;
  const viewBoxSize = totalModules * moduleSize;

  const segments: string[] = [];
  for (let y = 0; y < matrix.size; y += 1) {
    let x = 0;
    while (x < matrix.size) {
      if (!matrix.modules[y][x]) {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < matrix.size && matrix.modules[y][x + run]) run += 1;
      const px = (x + quietZone) * moduleSize;
      const py = (y + quietZone) * moduleSize;
      segments.push(`M${px} ${py}h${run * moduleSize}v${moduleSize}h-${run * moduleSize}z`);
      x += run;
    }
  }

  const label = (options.label ?? 'QR code').replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" role="img" aria-label="${label}" shape-rendering="crispEdges">`,
    `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="${light}"/>`,
    `<path d="${segments.join('')}" fill="${dark}"/>`,
    '</svg>',
  ].join('');
}
