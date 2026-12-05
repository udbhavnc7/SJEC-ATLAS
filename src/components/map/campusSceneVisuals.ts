import type * as THREE_NS from 'three';

type ThreeLib = typeof THREE_NS;

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function configureRepeatTexture(
  THREE: ThreeLib,
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE_NS.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}

/**
 * Multi-scale organic Mangalorean grass texture without rigid mowing-band grids.
 */
export function createNaturalTurfTexture(
  THREE: ThreeLib,
  maxAnisotropy: number
): THREE_NS.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.fillStyle = '#58783A';
    ctx.fillRect(0, 0, 256, 256);

    // Broad organic soil & clover patches (wrapped across edges)
    for (let i = 0; i < 160; i++) {
      const x = (i * 79 + (i % 13) * 29) % 256;
      const y = (i * 53 + (i % 11) * 37) % 256;
      const rx = 10 + ((i * 19) % 28);
      const ry = 7 + ((i * 23) % 20);
      const isWarm = i % 7 === 0;
      const shade = 72 + ((i * 17) % 34);
      ctx.fillStyle = isWarm
        ? `rgba(${shade + 22}, ${shade + 12}, ${shade - 32}, 0.14)`
        : `rgba(${shade - 22}, ${shade + 18}, ${shade - 38}, 0.17)`;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, rx, ry, (i % 10) * 0.31, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fine grass tuft grain & shadowed micro-blades
    for (let i = 0; i < 1500; i++) {
      const x = (i * 61 + (i % 17) * 19) % 256;
      const y = (i * 43 + (i % 19) * 13) % 256;
      const tone = 56 + ((i * 11) % 48);
      ctx.strokeStyle =
        i % 3 === 0
          ? `rgba(${tone - 16}, ${tone + 14}, ${tone - 30}, 0.34)`
          : `rgba(${tone + 14}, ${tone + 36}, ${tone - 14}, 0.32)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 5) - 2) * 0.85, y - 2.2 - (i % 4));
      ctx.stroke();
    }
  }
  return configureRepeatTexture(THREE, canvas, maxAnisotropy);
}

/**
 * Leaf-cluster dappled albedo map applied to tree crowns to break up smooth spheres.
 */
export function createFoliageCanopyTexture(
  THREE: ThreeLib,
  maxAnisotropy: number
): THREE_NS.CanvasTexture {
  const { canvas, ctx } = makeCanvas(128, 128);
  if (ctx) {
    ctx.fillStyle = '#B8BCAC';
    ctx.fillRect(0, 0, 128, 128);

    // Shadowed interior leaf gaps
    for (let i = 0; i < 240; i++) {
      const x = (i * 37 + (i % 7) * 17) % 128;
      const y = (i * 53 + (i % 11) * 13) % 128;
      const r = 2.5 + (i % 5) * 1.1;
      const dark = 128 + ((i * 13) % 44);
      ctx.fillStyle = `rgba(${dark}, ${dark + 4}, ${dark - 6}, 0.45)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sun-catching outer leaf clusters
    for (let i = 0; i < 420; i++) {
      const x = (i * 41 + (i % 13) * 11) % 128;
      const y = (i * 29 + (i % 9) * 19) % 128;
      const rx = 1.6 + (i % 4) * 0.85;
      const ry = 1.1 + (i % 3) * 0.7;
      const bright = 212 + ((i * 7) % 42);
      ctx.fillStyle = `rgba(${bright}, ${Math.min(255, bright + 4)}, ${bright - 10}, 0.65)`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (i % 8) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return configureRepeatTexture(THREE, canvas, maxAnisotropy, 3, 3);
}

/**
 * Staggered Mangalore terracotta clay roof tile texture with ridge courses.
 */
export function createTerracottaTileTexture(
  THREE: ThreeLib,
  maxAnisotropy: number
): THREE_NS.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.fillStyle = '#89402D';
    ctx.fillRect(0, 0, 256, 256);
    const cols = 16;
    const rows = 10;
    const tileW = 256 / cols;
    const tileH = 256 / rows;

    for (let r = 0; r < rows; r++) {
      const stagger = (r % 2) * (tileW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const tx = c * tileW + stagger;
        const ty = r * tileH;
        const n = (r * 31 + (c + 2) * 17) % 9;
        const red = 128 + n * 4;
        const green = 56 + n * 2;
        const blue = 38 + (n % 4) * 3;
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        ctx.fillRect(tx + 0.5, ty + 0.5, tileW - 1, tileH - 1.5);
        // Curved barrel tile highlight + course shadow
        ctx.fillStyle = 'rgba(255, 224, 198, 0.14)';
        ctx.fillRect(tx + tileW * 0.25, ty + 1, tileW * 0.38, tileH - 3);
        ctx.fillStyle = 'rgba(38, 12, 8, 0.34)';
        ctx.fillRect(tx, ty + tileH - 2.2, tileW, 2.2);
      }
    }
  }
  return configureRepeatTexture(THREE, canvas, maxAnisotropy, 1 / 2.8, 1 / 2.8);
}

/**
 * Subtle neutral plaster/stucco map multiplied over architectural wall colours.
 */
export function createPlasterTexture(
  THREE: ThreeLib,
  maxAnisotropy: number
): THREE_NS.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.fillStyle = '#F5F4F0';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 47 + (i % 13) * 19) % 256;
      const y = (i * 83 + (i % 17) * 11) % 256;
      const v = 224 + ((i * 7) % 28);
      ctx.fillStyle = `rgba(${v}, ${v - 2}, ${v - 5}, 0.28)`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle vertical weathering streaks
    for (let i = 0; i < 42; i++) {
      const x = (i * 23) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 122, 110, 0.045)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x, 0, 4 + (i % 6), 256);
    }
  }
  return configureRepeatTexture(THREE, canvas, maxAnisotropy, 1 / 6, 1 / 6);
}

/**
 * Generates an offscreen sky+ground PMREM environment map for glass & water reflections.
 */
export function createSkyEnvironment(
  THREE: ThreeLib,
  renderer: THREE_NS.WebGLRenderer,
  nightMode: boolean,
  isDark: boolean
): THREE_NS.Texture {
  const { canvas, ctx } = makeCanvas(128, 64);
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    if (nightMode) {
      grad.addColorStop(0, '#0C1730');
      grad.addColorStop(0.45, '#1D3050');
      grad.addColorStop(0.52, '#2B3E59');
      grad.addColorStop(0.55, '#17231C');
      grad.addColorStop(1, '#0E1512');
    } else if (isDark) {
      grad.addColorStop(0, '#1B3452');
      grad.addColorStop(0.45, '#4A6E8C');
      grad.addColorStop(0.52, '#7D8D96');
      grad.addColorStop(0.56, '#273823');
      grad.addColorStop(1, '#1A2617');
    } else {
      grad.addColorStop(0, '#4E94D4');
      grad.addColorStop(0.38, '#A9D3F2');
      grad.addColorStop(0.5, '#EEF3EC');
      grad.addColorStop(0.54, '#6A8352');
      grad.addColorStop(1, '#445735');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);

    if (!nightMode) {
      const sunGrad = ctx.createRadialGradient(84, 18, 1, 84, 18, 18);
      sunGrad.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
      sunGrad.addColorStop(0.35, 'rgba(255, 240, 200, 0.35)');
      sunGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(64, 0, 40, 38);
    }
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envTarget.texture;
}

/**
 * Extended coastal hillside ring surrounding the campus footprint so the ground
 * transitions gently into atmospheric haze instead of cutting off in mid-air.
 */
export function createSurroundingCountryside(
  THREE: ThreeLib,
  nightMode: boolean,
  isDark: boolean
): THREE_NS.Mesh {
  const geo = new THREE.RingGeometry(155, 1150, 72, 22);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const lowColor = new THREE.Color(nightMode ? '#142118' : isDark ? '#1F3120' : '#4E6B33');
  const ridgeColor = new THREE.Color(nightMode ? '#1E3124' : isDark ? '#2B422B' : '#3E5929');
  const mistColor = new THREE.Color(nightMode ? '#121D31' : isDark ? '#18222C' : '#D4E1E4');
  const temp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    // Stay flat underneath CampusInnerLawn (which reaches r ~455 m east)
    // before rising gently into distant coastal Karnataka ridges.
    const blend = Math.max(0, Math.min(1, (r - 455) / 420));
    const smooth = blend * blend * (3 - 2 * blend);

    const hills =
      Math.sin(x * 0.011 + 0.6) * Math.cos(z * 0.013 - 0.3) * 14 +
      Math.sin((x + z) * 0.0065) * 8 +
      Math.cos(x * 0.023 - z * 0.019) * 4 +
      10;
    const y = -0.14 + smooth * Math.max(0, hills);
    pos.setY(i, y);

    const ridgeMix = Math.max(0, Math.min(1, (y / 24) + Math.sin(x * 0.035 + z * 0.031) * 0.16));
    const farFade = Math.max(0, Math.min(1, (r - 560) / 520));
    temp.copy(lowColor).lerp(ridgeColor, ridgeMix).lerp(mistColor, farFade * 0.82);
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'CampusSurroundingHills';
  mesh.receiveShadow = true;
  return mesh;
}
