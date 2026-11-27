import * as THREE from 'three';

export interface ProceduralTextures {
  stonePath: THREE.CanvasTexture;
  stonePathNormal: THREE.DataTexture;
  stonePathRoughness: THREE.DataTexture;
  bridgeWood: THREE.CanvasTexture;
  bridgeWoodNormal: THREE.DataTexture;
  ruinStone: THREE.CanvasTexture;
  ruinStoneNormal: THREE.DataTexture;
  ruinStoneRoughness: THREE.DataTexture;
  jungleGround: THREE.CanvasTexture;
  jungleGroundNormal: THREE.DataTexture;
  jungleGroundRoughness: THREE.DataTexture;
  waterRipple: THREE.CanvasTexture;
  waterNormal: THREE.DataTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.DataTexture;
  leafCluster: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  leafParticle: THREE.CanvasTexture;
  heatherShirt: THREE.CanvasTexture;
  denimJeans: THREE.CanvasTexture;
  sneaker: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  data: Uint8Array,
  size: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  format: THREE.PixelFormat = THREE.RGBAFormat
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, format);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic tileable 2D value noise + fBm for natural rock, bark & soil heightfields
function hash2(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, freq);
  const b = hash2(ix + 1, iy, freq);
  const c = hash2(ix, iy + 1, freq);
  const d = hash2(ix + 1, iy + 1, freq);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += tileableNoise(u, v, f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/**
 * Converts a scalar heightfield [0..1] (row-major size*size) into a tileable tangent-space normal map.
 */
function heightToNormalData(
  height: Float32Array,
  size: number,
  strength: number
): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 4;
      out[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function buildRoughnessRgba(
  rough: Float32Array,
  size: number
): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    const idx = i * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
    out[idx + 3] = 255;
  }
  return out;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer
): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  // =========================================================================
  // 1. WEATHERED ANCIENT TEMPLE FLAGSTONE PATH (Albedo + Normal + Roughness)
  // =========================================================================
  const stoneSize = 256;
  const [stoneCanvas, sCtx] = makeCanvas(512, 512);
  const stoneHeight = new Float32Array(stoneSize * stoneSize);
  const stoneRough = new Float32Array(stoneSize * stoneSize);

  // Build tileable flagstone heightfield & pixel albedo first at 256x256 then detail-paint at 512x512
  const cols = 6;
  const rows = 8;
  const cw512 = 512 / cols;
  const ch512 = 512 / rows;

  // Fill deep mossy mortar bed
  sCtx.fillStyle = '#2b3228';
  sCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < stoneSize; y++) {
    const v = y / stoneSize;
    const row = Math.floor(v * rows);
    const vInRow = (v * rows) - row;
    const rowShift = row % 2 === 0 ? 0 : 0.5 / cols;

    for (let x = 0; x < stoneSize; x++) {
      const u = (x / stoneSize + rowShift) % 1;
      const col = Math.floor(u * cols);
      const uInCol = (u * cols) - col;

      const edgeDist = Math.min(uInCol, 1 - uInCol, vInRow, 1 - vInRow);
      const micro = tileableFbm(x / stoneSize, y / stoneSize, 8, 4);
      const grain = tileableFbm(x / stoneSize + 0.31, y / stoneSize + 0.17, 24, 3);
      const chip = tileableNoise(x / stoneSize, y / stoneSize, 16);

      // Chiseled beveled stone height with deep mortar joints
      const bevel = Math.min(1, Math.max(0, (edgeDist - 0.035) / 0.075));
      const tileVar = hash2(col, row, 16) * 0.12;
      const h = bevel * (0.62 + tileVar + micro * 0.28 + grain * 0.12 - (chip < 0.16 && edgeDist < 0.16 ? 0.22 : 0));

      const idx = y * stoneSize + x;
      stoneHeight[idx] = h;
      // Mortar & damp moss crevices are rougher; worn center stones slightly smoother
      const edgeProx = Math.abs(x / stoneSize - 0.5) * 2;
      const mossMask = edgeProx > 0.72 ? (edgeProx - 0.72) * 2.2 : 0;
      stoneRough[idx] = Math.min(
        0.98,
        Math.max(0.55, 0.76 + (1 - bevel) * 0.2 + (micro - 0.5) * 0.18 + mossMask * 0.14)
      );
    }
  }

  // Paint high-detail 512x512 stone pavers with mineral mottling, cracks, and mossy edges
  for (let r = 0; r < rows; r++) {
    const xShift = r % 2 === 0 ? 0 : cw512 * 0.5;
    for (let c = -1; c <= cols; c++) {
      const px = c * cw512 + xShift;
      const py = r * ch512;
      const hVal = hash2(c + 8, r + 8, 32);
      const base = 76 + Math.floor(hVal * 32);
      const warm = Math.floor(hash2(c + 3, r + 11, 32) * 14);

      const grad = sCtx.createLinearGradient(px, py, px + cw512, py + ch512);
      grad.addColorStop(0, `rgb(${base + warm + 10}, ${base + 11}, ${base - 4})`);
      grad.addColorStop(0.5, `rgb(${base + warm}, ${base + 4}, ${base - 9})`);
      grad.addColorStop(1, `rgb(${base + warm - 10}, ${base - 4}, ${base - 14})`);
      sCtx.fillStyle = grad;
      sCtx.fillRect(px + 2.5, py + 2.5, cw512 - 5, ch512 - 5);

      // Sunlit chisel bevel
      sCtx.fillStyle = 'rgba(255, 244, 215, 0.11)';
      sCtx.fillRect(px + 3, py + 3, cw512 - 6, 3);
      sCtx.fillStyle = 'rgba(18, 22, 18, 0.24)';
      sCtx.fillRect(px + 3, py + ch512 - 6, cw512 - 6, 3);

      // Hairline fracture cracks
      if (((r * 7 + c * 13) & 3) === 0) {
        sCtx.strokeStyle = 'rgba(20, 24, 18, 0.44)';
        sCtx.lineWidth = 1.4;
        sCtx.beginPath();
        sCtx.moveTo(px + 10, py + 8);
        sCtx.lineTo(px + cw512 * 0.48, py + ch512 * 0.48);
        sCtx.lineTo(px + cw512 * 0.72, py + ch512 * 0.82);
        sCtx.stroke();
      }
    }
  }

  // Natural worn mineral speckle & patina across stone
  for (let i = 0; i < 1200; i++) {
    const sx = (hash2(i, 1, 2048) * 512) | 0;
    const sy = (hash2(1, i, 2048) * 512) | 0;
    const r = 1 + hash2(i, i, 512) * 3.5;
    sCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(230, 218, 190, 0.06)'
        : i % 3 === 1
          ? 'rgba(26, 30, 22, 0.14)'
          : 'rgba(92, 86, 62, 0.08)';
    sCtx.beginPath();
    sCtx.arc(sx, sy, r, 0, Math.PI * 2);
    sCtx.fill();
  }

  // Subtle carved lane guide inlay (gold-weathered recessed channels between the 3 lanes)
  sCtx.fillStyle = 'rgba(196, 158, 78, 0.2)';
  sCtx.fillRect(Math.floor(512 / 3) - 3, 0, 6, 512);
  sCtx.fillRect(Math.floor((512 * 2) / 3) - 3, 0, 6, 512);

  // Lush creeping moss along the outer curb edges of the stone causeway
  for (let i = 0; i < 360; i++) {
    const sideLeft = i % 2 === 0;
    const mx = sideLeft
      ? hash2(i, 7, 512) * 74
      : 512 - hash2(i, 13, 512) * 74;
    const my = hash2(i, 29, 512) * 512;
    const mr = 3 + hash2(i, 41, 512) * 14;
    sCtx.fillStyle = `rgba(${34 + (i % 24)}, ${76 + (i % 38)}, ${30 + (i % 16)}, 0.42)`;
    sCtx.beginPath();
    sCtx.arc(mx, my, mr, 0, Math.PI * 2);
    sCtx.fill();
  }

  const stonePath = configureColorTexture(stoneCanvas, 1, 3, maxAniso);
  const stonePathNormal = configureDataTexture(
    heightToNormalData(stoneHeight, stoneSize, 4.2),
    stoneSize,
    1,
    3,
    maxAniso
  );
  const stonePathRoughness = configureDataTexture(
    buildRoughnessRgba(stoneRough, stoneSize),
    stoneSize,
    1,
    3,
    maxAniso
  );

  // =========================================================================
  // 2. WEATHERED BRIDGE TIMBER PLANKS (Albedo + Normal)
  // =========================================================================
  const woodSize = 256;
  const [woodCanvas, wCtx] = makeCanvas(512, 512);
  const woodHeight = new Float32Array(woodSize * woodSize);
  wCtx.fillStyle = '#29180d';
  wCtx.fillRect(0, 0, 512, 512);

  const plankCount = 10;
  const ph512 = 512 / plankCount;
  for (let y = 0; y < woodSize; y++) {
    const v = y / woodSize;
    const pIdx = Math.floor(v * plankCount);
    const pFrac = v * plankCount - pIdx;
    const bevel = Math.min(1, Math.min(pFrac, 1 - pFrac) / 0.08);
    for (let x = 0; x < woodSize; x++) {
      const u = x / woodSize;
      const grain = tileableFbm(u * 0.4, v * 3.2 + pIdx * 0.21, 16, 3);
      woodHeight[y * woodSize + x] = bevel * (0.5 + grain * 0.5);
    }
  }

  for (let i = 0; i < plankCount; i++) {
    const py = i * ph512 + 3;
    const tone = (i * 19) % 24;
    wCtx.fillStyle = `rgb(${94 + tone}, ${60 + Math.floor(tone * 0.65)}, ${34 + Math.floor(tone * 0.4)})`;
    wCtx.fillRect(6, py, 500, ph512 - 6);
    wCtx.strokeStyle = 'rgba(32, 16, 8, 0.38)';
    wCtx.lineWidth = 2;
    for (let g = 0; g < 5; g++) {
      wCtx.beginPath();
      const gy = py + 5 + g * ((ph512 - 12) / 5);
      wCtx.moveTo(10, gy);
      wCtx.bezierCurveTo(
        170,
        gy + ((i + g) % 3) - 1,
        340,
        gy - ((i + g) % 3) + 1,
        502,
        gy
      );
      wCtx.stroke();
    }
    // Mossy damp stains near outer plank edges
    wCtx.fillStyle = 'rgba(42, 74, 34, 0.25)';
    wCtx.fillRect(6, py, 36, ph512 - 6);
    wCtx.fillRect(470, py, 36, ph512 - 6);
    // Rope lashings & aged iron rivets
    wCtx.fillStyle = '#a88954';
    wCtx.fillRect(16, py + 4, 14, ph512 - 14);
    wCtx.fillRect(482, py + 4, 14, ph512 - 14);
  }
  const bridgeWood = configureColorTexture(woodCanvas, 1, 3, maxAniso);
  const bridgeWoodNormal = configureDataTexture(
    heightToNormalData(woodHeight, woodSize, 3.6),
    woodSize,
    1,
    3,
    maxAniso
  );

  // =========================================================================
  // 3. ANCIENT WEATHERED RUIN STONE / CLIFF ROCK (Albedo + Normal + Roughness)
  // =========================================================================
  const ruinSize = 256;
  const [ruinCanvas, rCtx] = makeCanvas(512, 512);
  const ruinHeight = new Float32Array(ruinSize * ruinSize);
  const ruinRough = new Float32Array(ruinSize * ruinSize);

  const rRows = 8;
  const rCols = 4;
  for (let y = 0; y < ruinSize; y++) {
    const v = y / ruinSize;
    const row = Math.floor(v * rRows);
    const vf = v * rRows - row;
    const shift = row % 2 === 0 ? 0 : 0.5 / rCols;
    for (let x = 0; x < ruinSize; x++) {
      const u = (x / ruinSize + shift) % 1;
      const col = Math.floor(u * rCols);
      const uf = u * rCols - col;
      const edge = Math.min(uf, 1 - uf, vf, 1 - vf);
      const bevel = Math.min(1, Math.max(0, (edge - 0.03) / 0.08));
      const fbm = tileableFbm(x / ruinSize, y / ruinSize, 6, 4);
      const crag = tileableFbm(x / ruinSize + 0.5, y / ruinSize + 0.25, 16, 3);
      const idx = y * ruinSize + x;
      ruinHeight[idx] = bevel * (0.55 + fbm * 0.3 + crag * 0.15);
      ruinRough[idx] = Math.min(0.98, 0.78 + (1 - bevel) * 0.16 + (crag - 0.5) * 0.18);
    }
  }

  rCtx.fillStyle = '#3c4036';
  rCtx.fillRect(0, 0, 512, 512);
  const blockH = 512 / rRows;
  const blockW = 512 / rCols;
  for (let r = 0; r < rRows; r++) {
    const xOff = r % 2 === 0 ? 0 : blockW * 0.5;
    for (let c = -1; c <= rCols; c++) {
      const bx = c * blockW + xOff;
      const by = r * blockH;
      const tone = 72 + Math.floor(hash2(c + 4, r + 4, 32) * 34);
      const warm = Math.floor(hash2(c + 9, r + 2, 32) * 14);
      rCtx.fillStyle = `rgb(${tone + warm}, ${tone + 2}, ${tone - 10})`;
      rCtx.fillRect(bx + 3, by + 3, blockW - 6, blockH - 6);

      // Chipped stone edge highlights
      rCtx.fillStyle = 'rgba(240, 232, 210, 0.08)';
      rCtx.fillRect(bx + 3, by + 3, blockW - 6, 4);
      rCtx.fillStyle = 'rgba(14, 18, 14, 0.28)';
      rCtx.fillRect(bx + 3, by + blockH - 7, blockW - 6, 4);

      // Recessed carved temple glyph border on select courses
      if ((r + c) % 3 === 0) {
        rCtx.strokeStyle = 'rgba(180, 148, 86, 0.16)';
        rCtx.lineWidth = 2;
        rCtx.strokeRect(bx + 12, by + 10, blockW - 24, blockH - 20);
      }
    }
  }
  // Weathering fissures, damp streaks & mossy lichen spots
  for (let i = 0; i < 240; i++) {
    const mx = hash2(i, 3, 512) * 512;
    const my = hash2(i, 19, 512) * 512;
    const rad = 5 + hash2(i, 37, 512) * 18;
    rCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(42, 78, 36, 0.34)'
        : i % 3 === 1
          ? 'rgba(24, 28, 22, 0.28)'
          : 'rgba(128, 122, 98, 0.14)';
    rCtx.beginPath();
    rCtx.arc(mx, my, rad, 0, Math.PI * 2);
    rCtx.fill();
  }
  const ruinStone = configureColorTexture(ruinCanvas, 1, 1, maxAniso);
  const ruinStoneNormal = configureDataTexture(
    heightToNormalData(ruinHeight, ruinSize, 4.8),
    ruinSize,
    1,
    1,
    maxAniso
  );
  const ruinStoneRoughness = configureDataTexture(
    buildRoughnessRgba(ruinRough, ruinSize),
    ruinSize,
    1,
    1,
    maxAniso
  );

  // =========================================================================
  // 4. REALISTIC JUNGLE FOREST FLOOR (Soil, Leaf Litter, Moss, Pebbles)
  // =========================================================================
  const gSize = 256;
  const [groundCanvas, gCtx] = makeCanvas(512, 512);
  const gHeight = new Float32Array(gSize * gSize);
  const gRough = new Float32Array(gSize * gSize);

  for (let y = 0; y < gSize; y++) {
    const v = y / gSize;
    for (let x = 0; x < gSize; x++) {
      const u = x / gSize;
      const mound = tileableFbm(u, v, 4, 4);
      const litter = tileableFbm(u + 0.19, v + 0.43, 16, 3);
      const idx = y * gSize + x;
      gHeight[idx] = mound * 0.65 + litter * 0.35;
      // Mud puddles smoother (0.58), dry humus & leaf litter rougher (0.95)
      gRough[idx] = mound < 0.36 ? 0.54 + mound * 0.4 : 0.86 + litter * 0.12;
    }
  }

  gCtx.fillStyle = '#241d14';
  gCtx.fillRect(0, 0, 512, 512);

  // Rich organic patches: dark mud, mossy mats, humus loam
  for (let i = 0; i < 650; i++) {
    const x = hash2(i, 5, 1024) * 512;
    const y = hash2(i, 11, 1024) * 512;
    const rad = 5 + hash2(i, 23, 1024) * 20;
    const pick = i % 5;
    gCtx.fillStyle =
      pick === 0
        ? 'rgba(34, 68, 28, 0.44)' // moss patch
        : pick === 1
          ? 'rgba(46, 86, 34, 0.36)' // sunlit clover/moss
          : pick === 2
            ? 'rgba(54, 38, 24, 0.48)' // rich soil
            : pick === 3
              ? 'rgba(26, 20, 14, 0.5)' // damp mud
              : 'rgba(74, 54, 32, 0.32)'; // dry loam
    gCtx.beginPath();
    gCtx.arc(x, y, rad, 0, Math.PI * 2);
    gCtx.fill();
  }

  // Scattered fallen dried leaves, twigs & small river pebbles
  for (let i = 0; i < 420; i++) {
    const lx = hash2(i, 61, 1024) * 512;
    const ly = hash2(i, 73, 1024) * 512;
    const ang = hash2(i, 89, 1024) * Math.PI * 2;
    gCtx.save();
    gCtx.translate(lx, ly);
    gCtx.rotate(ang);
    if (i % 4 === 0) {
      // Pebble
      gCtx.fillStyle = 'rgba(116, 114, 102, 0.52)';
      gCtx.beginPath();
      gCtx.ellipse(0, 0, 3.2, 2.2, 0, 0, Math.PI * 2);
      gCtx.fill();
    } else {
      // Fallen leaf
      gCtx.fillStyle =
        i % 3 === 0
          ? 'rgba(98, 72, 34, 0.55)'
          : i % 3 === 1
            ? 'rgba(66, 88, 36, 0.5)'
            : 'rgba(118, 80, 38, 0.46)';
      gCtx.beginPath();
      gCtx.ellipse(0, 0, 5.5, 2.1, 0, 0, Math.PI * 2);
      gCtx.fill();
    }
    gCtx.restore();
  }

  const jungleGround = configureColorTexture(groundCanvas, 3, 3, maxAniso);
  const jungleGroundNormal = configureDataTexture(
    heightToNormalData(gHeight, gSize, 4.0),
    gSize,
    3,
    3,
    maxAniso
  );
  const jungleGroundRoughness = configureDataTexture(
    buildRoughnessRgba(gRough, gSize),
    gSize,
    3,
    3,
    maxAniso
  );

  // =========================================================================
  // 5. WATER RIPPLE + NORMAL MAP (River & Waterfall Reflections)
  // =========================================================================
  const wSize = 256;
  const [waterCanvas, waCtx] = makeCanvas(256, 256);
  const waterHeight = new Float32Array(wSize * wSize);
  for (let y = 0; y < wSize; y++) {
    const v = y / wSize;
    for (let x = 0; x < wSize; x++) {
      const u = x / wSize;
      const w1 = tileableFbm(u * 2, v * 3, 6, 3);
      const w2 = Math.sin(u * Math.PI * 8 + v * Math.PI * 4) * 0.14;
      waterHeight[y * wSize + x] = w1 * 0.82 + w2;
    }
  }
  const wGrad = waCtx.createLinearGradient(0, 0, 256, 0);
  wGrad.addColorStop(0, '#0a333b');
  wGrad.addColorStop(0.5, '#13606c');
  wGrad.addColorStop(1, '#0a333b');
  waCtx.fillStyle = wGrad;
  waCtx.fillRect(0, 0, 256, 256);
  waCtx.strokeStyle = 'rgba(190, 248, 252, 0.28)';
  waCtx.lineWidth = 2;
  for (let i = 0; i < 48; i++) {
    const wx = hash2(i, 7, 256) * 224 + 16;
    const wy = hash2(i, 19, 256) * 256;
    waCtx.beginPath();
    waCtx.moveTo(wx, wy);
    waCtx.quadraticCurveTo(wx + 9, wy + 18, wx - 5, wy + 38);
    waCtx.stroke();
  }
  const waterRipple = configureColorTexture(waterCanvas, 2, 4, maxAniso);
  const waterNormal = configureDataTexture(
    heightToNormalData(waterHeight, wSize, 2.8),
    wSize,
    2,
    4,
    maxAniso
  );

  // =========================================================================
  // 6. DEEP-FURROWED TROPICAL TREE BARK (Albedo + Normal)
  // =========================================================================
  const bSize = 256;
  const [barkCanvas, bCtx] = makeCanvas(256, 512);
  const barkHeight = new Float32Array(bSize * bSize);
  for (let y = 0; y < bSize; y++) {
    const v = y / bSize;
    for (let x = 0; x < bSize; x++) {
      const u = x / bSize;
      // Stretched vertically for deep bark fissures
      const ridge = tileableFbm(u * 2.5, v * 0.5, 12, 4);
      const fine = tileableNoise(u, v, 32) * 0.2;
      barkHeight[y * bSize + x] = ridge * 0.8 + fine;
    }
  }
  bCtx.fillStyle = '#3b2b1e';
  bCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 160; i++) {
    const bx = hash2(i, 3, 256) * 250;
    const by = hash2(i, 17, 512) * 512;
    const bw = 2 + hash2(i, 31, 256) * 7;
    const bh = 28 + hash2(i, 43, 512) * 90;
    bCtx.fillStyle =
      i % 4 === 0
        ? 'rgba(18, 12, 8, 0.52)'
        : i % 4 === 1
          ? 'rgba(84, 65, 48, 0.34)'
          : i % 4 === 2
            ? 'rgba(42, 70, 34, 0.24)' // tree moss lichen
            : 'rgba(62, 48, 35, 0.35)';
    bCtx.fillRect(bx, by, bw, bh);
  }
  const bark = configureColorTexture(barkCanvas, 1, 2, maxAniso);
  const barkNormal = configureDataTexture(
    heightToNormalData(barkHeight, bSize, 5.0),
    bSize,
    1,
    2,
    maxAniso
  );

  // =========================================================================
  // 7. TROPICAL LEAF CLUSTER ATLAS (512x512 RGBA Alpha-Tested Canopy Cards)
  // =========================================================================
  const [leafCanvas, lCtx] = makeCanvas(512, 512);
  lCtx.clearRect(0, 0, 512, 512);

  const drawBotanicalLeaf = (
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    toneOffset: number
  ) => {
    lCtx.save();
    lCtx.translate(cx, cy);
    lCtx.rotate(angle);

    const gVal = Math.max(58, Math.min(165, 108 + toneOffset));
    const rVal = Math.max(24, Math.min(92, 44 + Math.floor(toneOffset * 0.45)));
    const bVal = Math.max(18, Math.min(60, 28 + Math.floor(toneOffset * 0.2)));

    const grad = lCtx.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0, `rgb(${rVal - 10}, ${gVal - 22}, ${bVal - 6})`);
    grad.addColorStop(0.55, `rgb(${rVal}, ${gVal}, ${bVal})`);
    grad.addColorStop(1, `rgb(${rVal + 18}, ${gVal + 24}, ${bVal + 6})`);

    lCtx.fillStyle = grad;
    lCtx.beginPath();
    lCtx.moveTo(0, 0);
    lCtx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.72, 0, -len);
    lCtx.bezierCurveTo(wid * 0.85, -len * 0.72, wid, -len * 0.28, 0, 0);
    lCtx.closePath();
    lCtx.fill();

    // Central midrib & lateral veins
    lCtx.strokeStyle = 'rgba(175, 210, 110, 0.35)';
    lCtx.lineWidth = 2;
    lCtx.beginPath();
    lCtx.moveTo(0, -4);
    lCtx.lineTo(0, -len * 0.92);
    lCtx.stroke();

    lCtx.lineWidth = 1.2;
    for (let v = 1; v <= 4; v++) {
      const y = -len * (v * 0.19);
      const vw = wid * 0.56 * (1 - v * 0.14);
      lCtx.beginPath();
      lCtx.moveTo(0, y);
      lCtx.lineTo(-vw, y - len * 0.09);
      lCtx.moveTo(0, y);
      lCtx.lineTo(vw, y - len * 0.09);
      lCtx.stroke();
    }

    lCtx.restore();
  };

  // Woody central twigs connecting leaf rosettes
  lCtx.strokeStyle = '#3d2c1c';
  lCtx.lineWidth = 5;
  lCtx.beginPath();
  lCtx.moveTo(256, 480);
  lCtx.quadraticCurveTo(250, 320, 256, 175);
  lCtx.moveTo(254, 340);
  lCtx.lineTo(135, 240);
  lCtx.moveTo(258, 320);
  lCtx.lineTo(380, 230);
  lCtx.stroke();

  // Dense multi-layered overlapping tropical leaves
  const leafSeeds = 44;
  for (let i = 0; i < leafSeeds; i++) {
    const ring = i < 18 ? 1 : i < 34 ? 0.68 : 0.38;
    const ang = (i / leafSeeds) * Math.PI * 2 + hash2(i, 5, 64) * 0.5;
    const dist = ring * (95 + hash2(i, 11, 64) * 85);
    const cx = 256 + Math.cos(ang) * dist;
    const cy = 265 + Math.sin(ang) * dist * 0.92;
    const len = 72 + hash2(i, 19, 64) * 58;
    const wid = 24 + hash2(i, 29, 64) * 18;
    const tone = Math.round((hash2(i, 37, 64) - 0.45) * 46);
    drawBotanicalLeaf(cx, cy, len, wid, ang + Math.PI / 2, tone);
  }
  const leafCluster = configureColorTexture(leafCanvas, 1, 1, maxAniso, true);

  // =========================================================================
  // 8. PINNATE PALM / FERN FROND CARD (512x512 RGBA Alpha-Tested)
  // =========================================================================
  const [palmCanvas, pCtx] = makeCanvas(512, 512);
  pCtx.clearRect(0, 0, 512, 512);

  // Central stem rachis
  pCtx.strokeStyle = '#4e6b2a';
  pCtx.lineWidth = 7;
  pCtx.beginPath();
  pCtx.moveTo(256, 502);
  pCtx.quadraticCurveTo(258, 256, 256, 18);
  pCtx.stroke();

  const pairs = 19;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const py = 472 - t * 430;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * 185 + 24;
    const droop = 18 + t * 28;
    const width = 10 + (1 - t) * 7;

    for (const side of [-1, 1]) {
      const shade = 92 + Math.floor(t * 36 + ((i % 3) - 1) * 12);
      pCtx.fillStyle = `rgb(${Math.floor(shade * 0.42)}, ${shade}, ${Math.floor(shade * 0.28)})`;
      pCtx.beginPath();
      pCtx.moveTo(256, py);
      pCtx.quadraticCurveTo(
        256 + side * span * 0.55,
        py - droop - width,
        256 + side * span,
        py - droop * 0.35
      );
      pCtx.quadraticCurveTo(
        256 + side * span * 0.52,
        py - droop + width * 0.85,
        256,
        py + 4
      );
      pCtx.closePath();
      pCtx.fill();
    }
  }
  const palmFrond = configureColorTexture(palmCanvas, 1, 1, maxAniso, true);

  // =========================================================================
  // 9. SOFT VOLUMETRIC MIST SPRITE & FALLING LEAF PARTICLE
  // =========================================================================
  const [mistCanvas, mCtx] = makeCanvas(256, 256);
  mCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    const mx = 128 + (hash2(i, 1, 16) - 0.5) * 90;
    const my = 128 + (hash2(i, 2, 16) - 0.5) * 45;
    const mr = 55 + hash2(i, 3, 16) * 55;
    const mg = mCtx.createRadialGradient(mx, my, 4, mx, my, mr);
    mg.addColorStop(0, 'rgba(235, 248, 242, 0.34)');
    mg.addColorStop(0.55, 'rgba(205, 232, 224, 0.14)');
    mg.addColorStop(1, 'rgba(180, 220, 210, 0)');
    mCtx.fillStyle = mg;
    mCtx.beginPath();
    mCtx.arc(mx, my, mr, 0, Math.PI * 2);
    mCtx.fill();
  }
  const mistSprite = configureColorTexture(mistCanvas, 1, 1, 1, true);

  const [leafPartCanvas, lpCtx] = makeCanvas(64, 64);
  lpCtx.clearRect(0, 0, 64, 64);
  lpCtx.fillStyle = '#c8d67e';
  lpCtx.beginPath();
  lpCtx.moveTo(32, 6);
  lpCtx.bezierCurveTo(52, 20, 50, 46, 32, 58);
  lpCtx.bezierCurveTo(14, 46, 12, 20, 32, 6);
  lpCtx.closePath();
  lpCtx.fill();
  const leafParticle = configureColorTexture(leafPartCanvas, 1, 1, 1, true);

  // =========================================================================
  // 10. NATHAN CHARACTER CLOTHING TEXTURES (Preserved Exactly)
  // =========================================================================
  const [shirtCanvas, shrtCtx] = makeCanvas(256, 256);
  shrtCtx.fillStyle = '#c1cad3';
  shrtCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    shrtCtx.fillStyle =
      y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(65,78,94,0.06)';
    shrtCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 650; i++) {
    shrtCtx.fillStyle =
      i % 2 === 0 ? 'rgba(240,245,250,0.12)' : 'rgba(90,104,120,0.10)';
    shrtCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 1);
  }
  const heatherShirt = configureColorTexture(shirtCanvas, 2, 2, maxAniso);

  const [denimCanvas, dCtx] = makeCanvas(256, 256);
  const dGrad = dCtx.createLinearGradient(0, 0, 256, 0);
  dGrad.addColorStop(0, '#273852');
  dGrad.addColorStop(0.28, '#385073');
  dGrad.addColorStop(0.5, '#466188');
  dGrad.addColorStop(0.72, '#354b6d');
  dGrad.addColorStop(1, '#26364f');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 256, 256);
  dCtx.strokeStyle = 'rgba(18, 28, 44, 0.22)';
  dCtx.lineWidth = 1;
  for (let i = -256; i < 512; i += 4) {
    dCtx.beginPath();
    dCtx.moveTo(i, 0);
    dCtx.lineTo(i + 256, 256);
    dCtx.stroke();
  }
  for (let y = 40; y < 220; y += 18) {
    dCtx.fillStyle = 'rgba(160, 188, 224, 0.055)';
    dCtx.fillRect(36, y, 184, 3);
  }
  const denimJeans = configureColorTexture(denimCanvas, 1, 1, maxAniso);

  const [snkCanvas, snkCtx] = makeCanvas(128, 128);
  snkCtx.fillStyle = '#1b1d22';
  snkCtx.fillRect(0, 0, 128, 128);
  snkCtx.fillStyle = '#eef2f6';
  for (let s = 0; s < 3; s++) {
    snkCtx.beginPath();
    snkCtx.moveTo(42 + s * 16, 20);
    snkCtx.lineTo(50 + s * 16, 20);
    snkCtx.lineTo(36 + s * 16, 108);
    snkCtx.lineTo(28 + s * 16, 108);
    snkCtx.closePath();
    snkCtx.fill();
  }
  const sneaker = configureColorTexture(snkCanvas, 1, 1, maxAniso);

  // Radial Contact Shadow (linear alpha texture)
  const [shadowCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.needsUpdate = true;

  // Soft Particle Glow Sprite
  const [glowCanvas, glCtx] = makeCanvas(64, 64);
  const glGrad = glCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  glGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glGrad.addColorStop(0.35, 'rgba(255, 240, 180, 0.7)');
  glGrad.addColorStop(1, 'rgba(255, 200, 90, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(glowCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;
  particleGlow.needsUpdate = true;

  return {
    stonePath,
    stonePathNormal,
    stonePathRoughness,
    bridgeWood,
    bridgeWoodNormal,
    ruinStone,
    ruinStoneNormal,
    ruinStoneRoughness,
    jungleGround,
    jungleGroundNormal,
    jungleGroundRoughness,
    waterRipple,
    waterNormal,
    bark,
    barkNormal,
    leafCluster,
    palmFrond,
    mistSprite,
    leafParticle,
    heatherShirt,
    denimJeans,
    sneaker,
    contactShadow,
    particleGlow,
    dispose: () => {
      stonePath.dispose();
      stonePathNormal.dispose();
      stonePathRoughness.dispose();
      bridgeWood.dispose();
      bridgeWoodNormal.dispose();
      ruinStone.dispose();
      ruinStoneNormal.dispose();
      ruinStoneRoughness.dispose();
      jungleGround.dispose();
      jungleGroundNormal.dispose();
      jungleGroundRoughness.dispose();
      waterRipple.dispose();
      waterNormal.dispose();
      bark.dispose();
      barkNormal.dispose();
      leafCluster.dispose();
      palmFrond.dispose();
      mistSprite.dispose();
      leafParticle.dispose();
      heatherShirt.dispose();
      denimJeans.dispose();
      sneaker.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
    },
  };
}
