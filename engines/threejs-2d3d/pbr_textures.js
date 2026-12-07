import * as THREE from 'three';

const _cache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbStr(r, g, b, a = 1) {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a < 1 ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
}

/**
 * Converts a grayscale height canvas into a tangent-space normal map via Sobel 3x3 filter.
 */
export function heightToNormalMap(heightCanvas, strength = 2.6, repeat = [1, 1]) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d');
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d');
  const out = oCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  oCtx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  return tex;
}

function finalizeTexture(canvas, { isColor = true, repeat = [1, 1] } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Weathered architectural brick PBR texture set (albedo + roughness + Sobel normal).
 */
export function createBrickPBR({
  brick = '#b4533c',
  mortar = '#dfd6c8',
  repeat = [3, 2],
  size = 512,
  seed = 101,
} = {}) {
  const key = `brick|${brick}|${mortar}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [br, bg, bb] = hexToRgb(brick);

  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  // Recessed rough mortar base
  cCtx.fillStyle = mortar;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const bh = size / rows;
  const bw = size / cols;
  const gap = Math.max(4, Math.round(size * 0.011));

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const jitter = (rand() - 0.5) * 34;
      const warm = (rand() - 0.5) * 14;

      // Rich per-brick color + slight vertical shadow gradient
      const g = cCtx.createLinearGradient(x, y, x, y + bh);
      g.addColorStop(0, rgbStr(br + jitter + warm + 10, bg + jitter + 6, bb + jitter + 2));
      g.addColorStop(1, rgbStr(br + jitter - 12, bg + jitter - 10, bb + jitter - 10));
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.roundRect(x + gap, y + gap, bw - gap * 2, bh - gap * 2, 4);
      cCtx.fill();

      // Subtle mineral speckles on each brick
      for (let s = 0; s < 14; s++) {
        cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,245,235,0.08)' : 'rgba(20,10,5,0.12)';
        cCtx.fillRect(
          x + gap + rand() * (bw - gap * 2 - 4),
          y + gap + rand() * (bh - gap * 2 - 4),
          2 + rand() * 5,
          2 + rand() * 3
        );
      }

      // Elevated height for brick face (beveled edge via soft stroke)
      const hVal = Math.round(185 + (rand() - 0.5) * 38);
      hCtx.fillStyle = rgbStr(hVal, hVal, hVal);
      hCtx.beginPath();
      hCtx.roundRect(x + gap + 1, y + gap + 1, bw - gap * 2 - 2, bh - gap * 2 - 2, 5);
      hCtx.fill();

      // Roughness per brick (slightly smoother than chalky mortar)
      const rVal = Math.round(175 + (rand() - 0.5) * 40);
      rCtx.fillStyle = rgbStr(rVal, rVal, rVal);
      rCtx.fillRect(x + gap, y + gap, bw - gap * 2, bh - gap * 2);
    }
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 2.8, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Architectural Yorkstone / stone slab pavement PBR texture set.
 */
export function createPavementPBR({
  cool = false,
  repeat = [10, 10],
  size = 512,
  seed = 202,
} = {}) {
  const key = `pave|${cool}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [br, bg, bb] = cool ? [196, 206, 218] : [224, 218, 208];

  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  // Deep seam grout
  cCtx.fillStyle = cool ? '#7b8798' : '#8d8478';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#303030';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const th = size / rows;
  const tw = size / cols;
  const seam = 5;

  for (let row = 0; row < rows; row++) {
    const off = row % 2 === 0 ? 0 : tw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * tw + off;
      const y = row * th;
      const dv = (rand() - 0.5) * 20;

      const grad = cCtx.createLinearGradient(x, y, x + tw, y + th);
      grad.addColorStop(0, rgbStr(br + dv + 6, bg + dv + 5, bb + dv + 4));
      grad.addColorStop(1, rgbStr(br + dv - 8, bg + dv - 7, bb + dv - 6));
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.roundRect(x + seam, y + seam, tw - seam * 2, th - seam * 2, 5);
      cCtx.fill();

      // Stone mineral grain speckles
      for (let i = 0; i < 65; i++) {
        cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(40,35,30,0.08)';
        const sz = 2 + rand() * 5;
        cCtx.fillRect(x + seam + rand() * (tw - seam * 2), y + seam + rand() * (th - seam * 2), sz, sz);
      }

      const hVal = Math.round(205 + (rand() - 0.5) * 24);
      hCtx.fillStyle = rgbStr(hVal, hVal, hVal);
      hCtx.beginPath();
      hCtx.roundRect(x + seam + 2, y + seam + 2, tw - seam * 2 - 4, th - seam * 2 - 4, 6);
      hCtx.fill();

      // Slight sheen variation across worn foot-traffic stone
      const rVal = Math.round((cool ? 150 : 172) + (rand() - 0.5) * 34);
      rCtx.fillStyle = rgbStr(rVal, rVal, rVal);
      rCtx.fillRect(x + seam, y + seam, tw - seam * 2, th - seam * 2);
    }
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 2.2, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Gritty urban asphalt PBR texture set with subtle mineral aggregate & worn tar sheen.
 */
export function createAsphaltPBR({
  repeat = [8, 2],
  withLaneDash = false,
  wet = false,
  size = 512,
  seed = 303,
} = {}) {
  const key = `asphalt|${repeat.join(',')}|${withLaneDash}|${wet}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = wet ? '#1e2631' : '#2d3542';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = wet ? '#686868' : '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle tire wear tracks (slightly smoother & darker)
  for (const ty of [size * 0.28, size * 0.72]) {
    const tg = cCtx.createLinearGradient(0, ty - 55, 0, ty + 55);
    tg.addColorStop(0, 'rgba(15,20,28,0)');
    tg.addColorStop(0.5, 'rgba(12,16,24,0.22)');
    tg.addColorStop(1, 'rgba(15,20,28,0)');
    cCtx.fillStyle = tg;
    cCtx.fillRect(0, ty - 55, size, 110);

    const rg = rCtx.createLinearGradient(0, ty - 55, 0, ty + 55);
    rg.addColorStop(0, 'rgba(140,140,140,0)');
    rg.addColorStop(0.5, wet ? 'rgba(40,40,40,0.45)' : 'rgba(110,110,110,0.35)');
    rg.addColorStop(1, 'rgba(140,140,140,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, ty - 55, size, 110);
  }

  // Fine mineral gravel grit
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sz = 1 + rand() * 2.6;
    const lum = Math.round(35 + rand() * 55);
    cCtx.fillStyle = rgbStr(lum, lum + 3, lum + 8, 0.45);
    cCtx.fillRect(x, y, sz, sz);
    const hv = Math.round(90 + rand() * 110);
    hCtx.fillStyle = rgbStr(hv, hv, hv, 0.65);
    hCtx.fillRect(x, y, sz, sz);
  }

  if (withLaneDash) {
    cCtx.fillStyle = 'rgba(248, 250, 252, 0.82)';
    cCtx.fillRect(36, size * 0.47, 175, 22);
    cCtx.fillRect(292, size * 0.47, 175, 22);
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 1.9, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Warm satin wood plank PBR texture set.
 */
export function createWoodPBR({
  base = '#855532',
  grain = '#5b361c',
  repeat = [4, 4],
  size = 512,
  seed = 404,
} = {}) {
  const key = `wood|${base}|${grain}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [br, bg, bb] = hexToRgb(base);

  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  const planks = 8;
  const ph = size / planks;

  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const dv = (rand() - 0.5) * 26;
    cCtx.fillStyle = rgbStr(br + dv, bg + dv * 0.85, bb + dv * 0.7);
    cCtx.fillRect(0, y, size, ph);

    const hVal = Math.round(195 + (rand() - 0.5) * 20);
    hCtx.fillStyle = rgbStr(hVal, hVal, hVal);
    hCtx.fillRect(0, y + 2, size, ph - 4);
    hCtx.fillStyle = '#252525';
    hCtx.fillRect(0, y, size, 3);

    const rVal = Math.round(120 + (rand() - 0.5) * 30);
    rCtx.fillStyle = rgbStr(rVal, rVal, rVal);
    rCtx.fillRect(0, y, size, ph);

    // Fine fiber grain
    cCtx.strokeStyle = grain;
    cCtx.globalAlpha = 0.22;
    for (let f = 0; f < 16; f++) {
      cCtx.lineWidth = 1 + rand() * 2;
      cCtx.beginPath();
      const fy = y + 4 + rand() * (ph - 8);
      cCtx.moveTo(0, fy);
      cCtx.bezierCurveTo(size * 0.33, fy + (rand() - 0.5) * 8, size * 0.66, fy + (rand() - 0.5) * 8, size, fy);
      cCtx.stroke();
    }
    cCtx.globalAlpha = 1;
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 2.0, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Brushed architectural aluminum / steel PBR texture set.
 */
export function createBrushedMetalPBR({
  base = '#cbd5e1',
  repeat = [2, 2],
  size = 256,
  seed = 505,
} = {}) {
  const key = `metal|${base}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = base;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const y = rand() * size;
    const bright = rand() > 0.5;
    cCtx.fillStyle = bright ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
    cCtx.fillRect(0, y, size, 1 + rand() * 1.5);
    const hv = bright ? 165 : 95;
    hCtx.fillStyle = rgbStr(hv, hv, hv, 0.5);
    hCtx.fillRect(0, y, size, 1.5);
    const rv = bright ? 75 : 120;
    rCtx.fillStyle = rgbStr(rv, rv, rv, 0.45);
    rCtx.fillRect(0, y, size, 1.5);
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 1.1, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Rich textured park turf / grass PBR texture set (never flat solid green!).
 */
export function createTurfPBR({
  base = '#3b7a44',
  repeat = [10, 10],
  size = 512,
  seed = 606,
} = {}) {
  const key = `turf|${base}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [br, bg, bb] = hexToRgb(base);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;
  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = base;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  // Subtle mowed lawn stripes
  for (let i = 0; i < 4; i++) {
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,220,0.06)' : 'rgba(0,30,10,0.06)';
    cCtx.fillRect((i * size) / 4, 0, size / 4, size);
  }
  // Grass blade micro-tufts
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const jitter = (rand() - 0.5) * 42;
    cCtx.fillStyle = rgbStr(br + jitter * 0.6, bg + jitter, bb + jitter * 0.4, 0.72);
    cCtx.fillRect(x, y, 2 + rand() * 3, 5 + rand() * 8);
    const hv = 100 + Math.round(rand() * 115);
    hCtx.fillStyle = rgbStr(hv, hv, hv, 0.65);
    hCtx.fillRect(x, y, 2.5, 6);
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 1.8, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Glossy ceramic / lab tile PBR texture set with subtle grout lines and specular variation.
 */
export function createTilePBR({
  base = '#cbd5e1',
  grout = '#64748b',
  repeat = [10, 10],
  size = 512,
  seed = 707,
} = {}) {
  const key = `tile|${base}|${grout}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [br, bg, bb] = hexToRgb(base);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;
  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = grout;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const cells = 4;
  const step = size / cells;
  const gap = 5;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const j = (rand() - 0.5) * 16;
      const x = c * step + gap;
      const y = r * step + gap;
      const w = step - gap * 2;
      const grad = cCtx.createLinearGradient(x, y, x + w, y + w);
      grad.addColorStop(0, rgbStr(br + j + 8, bg + j + 8, bb + j + 8));
      grad.addColorStop(1, rgbStr(br + j - 8, bg + j - 8, bb + j - 8));
      cCtx.fillStyle = grad;
      cCtx.fillRect(x, y, w, w);

      hCtx.fillStyle = '#d8d8d8';
      hCtx.fillRect(x, y, w, w);
      const rv = 55 + Math.round(rand() * 35);
      rCtx.fillStyle = rgbStr(rv, rv, rv);
      rCtx.fillRect(x, y, w, w);
    }
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 1.9, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * European weathered cobblestone street PBR texture set.
 */
export function createCobblestonePBR({
  stone = '#8c8379',
  mortar = '#4a433d',
  repeat = [10, 10],
  size = 512,
  seed = 808,
} = {}) {
  const key = `cobble|${stone}|${mortar}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const [sr, sg, sb] = hexToRgb(stone);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;
  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = mortar;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#2a2a2a';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e6e6e6';
  rCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 7;
  const bh = size / rows;
  const bw = size / cols;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 === 0 ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + off + 4;
      const y = row * bh + 4;
      const w = bw - 8;
      const h = bh - 8;
      const j = (rand() - 0.5) * 44;
      const warm = (rand() - 0.5) * 16;
      cCtx.fillStyle = rgbStr(sr + j + warm, sg + j, sb + j - warm * 0.5);
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 10);
      cCtx.fill();

      const hv = 165 + Math.round(rand() * 65);
      hCtx.fillStyle = rgbStr(hv, hv, hv);
      hCtx.beginPath();
      hCtx.roundRect(x, y, w, h, 10);
      hCtx.fill();

      const rv = 155 + Math.round(rand() * 55);
      rCtx.fillStyle = rgbStr(rv, rv, rv);
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 10);
      rCtx.fill();
    }
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 2.8, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Polished veined architectural marble PBR texture set.
 */
export function createMarblePBR({
  base = '#e2e8f0',
  vein = '#94a3b8',
  repeat = [6, 6],
  size = 512,
  seed = 909,
} = {}) {
  const key = `marble|${base}|${vein}|${repeat.join(',')}|${size}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const colC = document.createElement('canvas');
  const hgtC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = hgtC.width = rghC.width = size;
  colC.height = hgtC.height = rghC.height = size;
  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = base;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#c8c8c8';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  // Subtle organic marble veins
  cCtx.strokeStyle = vein;
  for (let i = 0; i < 18; i++) {
    cCtx.lineWidth = 1 + rand() * 3.5;
    cCtx.globalAlpha = 0.14 + rand() * 0.22;
    cCtx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    cCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rand() - 0.35) * 90;
      y += (rand() - 0.35) * 90;
      cCtx.lineTo(x, y);
    }
    cCtx.stroke();
  }
  cCtx.globalAlpha = 1;
  // Subtle large slab seams
  cCtx.strokeStyle = 'rgba(100,116,139,0.22)';
  cCtx.lineWidth = 3;
  cCtx.strokeRect(1.5, 1.5, size - 3, size - 3);
  cCtx.beginPath();
  cCtx.moveTo(size / 2, 0);
  cCtx.lineTo(size / 2, size);
  cCtx.moveTo(0, size / 2);
  cCtx.lineTo(size, size / 2);
  cCtx.stroke();

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat }),
    roughnessMap: finalizeTexture(rghC, { isColor: false, repeat }),
    normalMap: heightToNormalMap(hgtC, 0.8, repeat),
  };
  _cache.set(key, out);
  return out;
}

/**
 * Windowed architectural facade texture (albedo + emissive lit windows) so background skyline
 * buildings NEVER look like naked untextured boxes!
 */
export function createWindowedFacadeTexture({
  wallColor = '#64748b',
  windowColor = '#fef08a',
  darkWindowColor = '#1e293b',
  night = false,
  cols = 6,
  rows = 10,
  seed = 313,
} = {}) {
  const key = `facade|${wallColor}|${windowColor}|${night}|${cols}|${rows}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const rand = mulberry32(seed);
  const w = 256;
  const h = 512;
  const colC = document.createElement('canvas');
  const emC = document.createElement('canvas');
  colC.width = emC.width = w;
  colC.height = emC.height = h;
  const cCtx = colC.getContext('2d');
  const eCtx = emC.getContext('2d');

  cCtx.fillStyle = wallColor;
  cCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle horizontal floor bands
  const rh = h / rows;
  const cw = w / cols;
  for (let r = 0; r < rows; r++) {
    cCtx.fillStyle = 'rgba(0,0,0,0.12)';
    cCtx.fillRect(0, r * rh, w, 3);
    for (let c = 0; c < cols; c++) {
      const lit = night ? rand() > 0.42 : rand() > 0.72;
      const wx = c * cw + cw * 0.2;
      const wy = r * rh + rh * 0.22;
      const ww = cw * 0.6;
      const wh = rh * 0.56;
      cCtx.fillStyle = lit ? windowColor : darkWindowColor;
      cCtx.fillRect(wx, wy, ww, wh);
      cCtx.strokeStyle = 'rgba(15,23,42,0.45)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(wx, wy, ww, wh);
      if (lit) {
        eCtx.fillStyle = windowColor;
        eCtx.fillRect(wx, wy, ww, wh);
      }
    }
  }

  const out = {
    map: finalizeTexture(colC, { isColor: true, repeat: [1, 1] }),
    emissiveMap: finalizeTexture(emC, { isColor: true, repeat: [1, 1] }),
  };
  _cache.set(key, out);
  return out;
}
