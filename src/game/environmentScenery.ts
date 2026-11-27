import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MaterialLibrary } from './materials';
import { ProceduralTextures } from './textures';
import { BiomeType } from './types';

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 31.7) * 43758.5453123;
  return x - Math.floor(x);
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 2.13 + y * 3.47 + z * 1.91 + seed * 17.3);
  const m = Math.cos(x * 4.31 - y * 2.89 + z * 3.77 + seed * 9.1);
  return (n * 0.6 + m * 0.4);
}

/**
 * Ensures every BufferGeometry part is non-indexed and has position, normal, and uv
 * before merging into a single optimized draw-call geometry.
 */
export function normalizeAndMerge(
  parts: THREE.BufferGeometry[]
): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  for (const raw of parts) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes like tangent/color if inconsistent across parts
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Sculpted fractured jungle rock / boulder / cliff outcrop with flattened ground base
 * and multi-octave strata ridges (zero geometric polyhedron look).
 */
export function createDisplacedRockGeometry(
  radius: number,
  seed: number,
  detail = 2,
  scaleX = 1.0,
  scaleY = 0.85,
  scaleZ = 1.0
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n1 = noise3(x / radius, y / radius, z / radius, seed);
    const n2 = noise3((x * 2.2) / radius, (y * 2.2) / radius, (z * 2.2) / radius, seed + 5.1);
    const strata = Math.sin((y / radius) * 5.2 + n1 * 1.4) * 0.08;
    const disp = 1.0 + n1 * 0.24 + n2 * 0.11 + strata;

    x *= disp * scaleX;
    y *= disp * scaleY;
    z *= disp * scaleZ;

    // Flatten bottom slightly so rock sits firmly grounded in soil
    if (y < -radius * scaleY * 0.35) {
      y = -radius * scaleY * 0.35 + (y + radius * scaleY * 0.35) * 0.2;
    }
    pos.setXYZ(i, x, y + radius * scaleY * 0.35, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Twisting gnarled tree root cluster built from tapered TubeGeometry splines.
 */
export function createExposedRootGeometry(seed = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 3; r++) {
    const angle = (r / 3) * Math.PI * 2 + seed * 0.7;
    const len = 1.5 + hash1(seed * 13 + r) * 1.1;
    const pts = [
      new THREE.Vector3(0, 0.32 + r * 0.06, 0),
      new THREE.Vector3(
        Math.cos(angle) * len * 0.38,
        0.16 + hash1(seed + r * 3) * 0.12,
        Math.sin(angle) * len * 0.38
      ),
      new THREE.Vector3(
        Math.cos(angle + 0.35) * len * 0.75,
        0.04,
        Math.sin(angle + 0.35) * len * 0.75
      ),
      new THREE.Vector3(
        Math.cos(angle + 0.2) * len,
        -0.08,
        Math.sin(angle + 0.2) * len
      ),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 10, 0.11 - r * 0.015, 6, false);
    parts.push(tube);
  }
  return normalizeAndMerge(parts);
}

/**
 * Ancient weathered fluted broken temple column + fallen toppled drum.
 */
export function createBrokenPillarGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Stepped square base plinth with slight tilt
  const plinth = new THREE.BoxGeometry(1.15, 0.28, 1.15, 2, 1, 2);
  plinth.translate(0, 0.14, 0);
  parts.push(plinth);

  const collar = new THREE.CylinderGeometry(0.46, 0.52, 0.22, 10);
  collar.translate(0, 0.38, 0);
  parts.push(collar);

  // Standing fluted column shaft fractured obliquely at top
  const shaft = new THREE.CylinderGeometry(0.36, 0.42, 1.95, 10, 6);
  const pos = shaft.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Fluting ridges around circumference
    const ang = Math.atan2(z, x);
    const flute = 1 - Math.max(0, Math.cos(ang * 10)) * 0.06;
    let ny = y;
    if (y > 0.55) {
      // Jagged broken fracture top
      ny += x * 0.42 + Math.sin(ang * 3) * 0.12;
    }
    pos.setXYZ(i, x * flute, ny, z * flute);
  }
  shaft.computeVertexNormals();
  shaft.translate(0, 1.44, 0);
  shaft.rotateZ(0.05);
  parts.push(shaft);

  // Fallen broken drum half-buried nearby
  const fallen = new THREE.CylinderGeometry(0.35, 0.37, 1.15, 10);
  fallen.rotateZ(Math.PI / 2 - 0.12);
  fallen.rotateY(0.55);
  fallen.translate(1.05, 0.22, 0.55);
  parts.push(fallen);

  return normalizeAndMerge(parts);
}

/**
 * Weathered stone curb strip replacing plain flat track curb boxes.
 * Tiles seamlessly every 24m along Z.
 */
export function createWeatheredCurbGeometry(segmentLength: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.54, 0.42, segmentLength, 2, 2, 28);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const period = (Math.PI * 2) / segmentLength;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Periodic noise so z = -12 and z = +12 match identically
    const w1 = Math.sin(z * period * 3.0 + x * 4.0) * 0.035;
    const w2 = Math.cos(z * period * 7.0) * 0.022;
    const chip = y > 0.1 ? (w1 + w2) : 0;
    const bevelX = y > 0.1 ? Math.sign(x) * -0.05 : 0;
    pos.setXYZ(i, x + bevelX + w2 * 0.4, y + chip, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Seamlessly tiling contoured jungle riverbank & forest floor mesh extending out from
 * track edge (x = 3.7m) to x = 36m with organic mud banks, mossy rises, and vertex colors.
 */
export function createContouredTerrainGeometry(
  side: -1 | 1,
  segmentLength: number
): THREE.BufferGeometry {
  const width = 33;
  const segX = 16;
  const segZ = 18;
  const geo = new THREE.PlaneGeometry(width, segmentLength, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const centerX = side * (3.75 + width * 0.5);
  const periodZ = (Math.PI * 2) / segmentLength;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = lx + centerX;
    // Normalized distance outward from the stone track curb (0 at curb, 1 at far edge)
    const distFromTrack = Math.max(0, Math.abs(wx) - 3.75);

    // Periodic along Z so adjacent 24m segments connect seamlessly with zero tear
    const hill =
      Math.sin(lz * periodZ * 2 + distFromTrack * 0.25) * 0.42 +
      Math.cos(lz * periodZ * 4 - distFromTrack * 0.4) * 0.22;
    const micro = Math.sin(lz * periodZ * 6 + wx * 0.7) * 0.1;

    // Near curb stays gently below track lip (-0.12), dipping into subtle stream hollows,
    // then rises organically into rich jungle mounds outward
    let h = -0.14;
    if (distFromTrack > 1.2) {
      const bankRise = Math.min(2.6, Math.pow((distFromTrack - 1.2) * 0.18, 1.15) * 1.45);
      const gully = Math.sin(distFromTrack * 0.45 + side) * 0.35;
      h = -0.16 + bankRise + (hill + micro) * Math.min(1, distFromTrack * 0.16) + gully;
    } else {
      h = -0.18 + (distFromTrack / 1.2) * 0.06 + micro * 0.25;
    }

    pos.setXYZ(i, wx, h, lz);

    // Rich vertex shading: damp darker mud in low hollows, warm mossy olive on rises
    const damp = h < 0.05 ? 0.72 : 1.0;
    const mossMix = Math.min(1, Math.max(0, (h + 0.1) * 0.55));
    colors[i * 3] = (0.68 - mossMix * 0.14) * damp;
    colors[i * 3 + 1] = (0.76 + mossMix * 0.16) * damp;
    colors[i * 3 + 2] = (0.58 - mossMix * 0.12) * damp;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// =========================================================================
// SCULPTED BOTANICAL TREE & PLANT ARCHETYPES (Zero geometric blobs!)
// =========================================================================

function createKapokTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Sinuous main trunk built via TubeGeometry
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.3, 0),
    new THREE.Vector3(0.08, 2.2, -0.05),
    new THREE.Vector3(-0.06, 5.2, 0.08),
    new THREE.Vector3(0.14, 8.4, -0.04),
  ]);
  const trunk = new THREE.TubeGeometry(trunkCurve, 14, 0.42, 9, false);
  // Taper trunk upward organically
  const tPos = trunk.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    const taper = Math.max(0.45, 1.15 - y * 0.08);
    const center = trunkCurve.getPointAt(Math.min(1, Math.max(0, (y + 0.3) / 8.7)));
    tPos.setX(i, center.x + (tPos.getX(i) - center.x) * taper);
    tPos.setZ(i, center.z + (tPos.getZ(i) - center.z) * taper);
  }
  trunk.computeVertexNormals();
  parts.push(trunk);

  // 4 Flared tropical buttress roots gripping the earth
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + 0.35;
    const buttressCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.16, 1.9, Math.sin(ang) * 0.16),
      new THREE.Vector3(Math.cos(ang) * 0.65, 0.72, Math.sin(ang) * 0.65),
      new THREE.Vector3(Math.cos(ang) * 1.25, -0.18, Math.sin(ang) * 1.25),
    ]);
    parts.push(new THREE.TubeGeometry(buttressCurve, 7, 0.18, 6, false));
  }

  // 4 High spreading canopy boughs
  for (let br = 0; br < 4; br++) {
    const ang = (br / 4) * Math.PI * 2 + 0.7;
    const startY = 6.2 + (br % 2) * 1.1;
    const brCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, startY, 0),
      new THREE.Vector3(Math.cos(ang) * 1.4, startY + 1.0, Math.sin(ang) * 1.4),
      new THREE.Vector3(Math.cos(ang) * 2.9, startY + 1.55, Math.sin(ang) * 2.9),
    ]);
    parts.push(new THREE.TubeGeometry(brCurve, 7, 0.14, 6, false));
  }

  // 2 Hanging woody liana vines
  for (let v = 0; v < 2; v++) {
    const vx = v === 0 ? -1.45 : 1.35;
    const vz = v === 0 ? 0.85 : -0.75;
    const vCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vx, 7.6, vz),
      new THREE.Vector3(vx * 0.96, 4.9, vz * 0.92),
      new THREE.Vector3(vx * 1.02, 2.3, vz * 1.04),
    ]);
    parts.push(new THREE.TubeGeometry(vCurve, 6, 0.032, 5, false));
  }

  return normalizeAndMerge(parts);
}

/**
 * Builds an airy, multi-plane 3D leaf-card crown (intersecting curved foliage sheets
 * oriented at natural angles) — replaces solid geometric sphere/dodecahedron blobs!
 */
function createLayeredLeafCrownGeometry(
  baseY: number,
  radiusX: number,
  radiusY: number,
  cardCount: number,
  seed: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cardCount; i++) {
    const t = i / cardCount;
    const ang = i * 2.39996 + seed; // Golden-angle phyllotaxis distribution
    const r = Math.sqrt(t) * radiusX;
    const cx = Math.cos(ang) * r;
    const cz = Math.sin(ang) * r;
    const cy = baseY + (1 - t * 0.65) * radiusY + (hash1(i + seed) - 0.5) * 0.7;

    const cardSize = (1.6 + hash1(i * 3 + seed) * 1.25) * (radiusX / 2.8);
    const card = new THREE.PlaneGeometry(cardSize, cardSize, 2, 2);
    // Gently arch each leaf card like a real leafy bough cluster
    const pos = card.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      const bend = -(px * px + py * py) * 0.14;
      pos.setZ(v, bend);
    }
    card.computeVertexNormals();
    card.rotateX(-Math.PI * 0.34 + (hash1(i * 7 + seed) - 0.5) * 0.62);
    card.rotateY(ang + hash1(i * 11 + seed) * 1.2);
    card.rotateZ((hash1(i * 17 + seed) - 0.5) * 0.45);
    card.translate(cx, cy, cz);
    parts.push(card);
  }
  return normalizeAndMerge(parts);
}

function createPalmTrunkGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.3, 0),
    new THREE.Vector3(0.35, 2.2, 0.12),
    new THREE.Vector3(0.85, 4.9, 0.22),
    new THREE.Vector3(1.15, 7.2, 0.14),
  ]);
  const geo = new THREE.TubeGeometry(curve, 16, 0.23, 8, false);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.min(1, Math.max(0, (y + 0.3) / 7.5));
    const center = curve.getPointAt(t);
    // Taper + characteristic palm bark ring segments
    const ringBump = 1 + Math.sin(y * 12) * 0.06;
    const taper = (1.28 - t * 0.56) * ringBump;
    pos.setX(i, center.x + (pos.getX(i) - center.x) * taper);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function createPalmCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tip = new THREE.Vector3(1.15, 7.2, 0.14);
  const frondCount = 11;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const len = 2.7 + (i % 3) * 0.45;
    const width = 1.25;
    const card = new THREE.PlaneGeometry(width, len, 2, 6);
    card.translate(0, len * 0.5, 0);
    // Bend frond outward into a graceful parabolic palm arch
    const pos = card.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      const frac = py / len;
      const archZ = frac * frac * 1.15;
      const archY = py * (1 - frac * 0.28);
      // Slight V-fold along leaflet midrib
      const midFold = Math.abs(px) * 0.18;
      pos.setXYZ(v, px, archY - midFold, archZ);
    }
    card.computeVertexNormals();
    card.rotateX(0.62 + (i % 3) * 0.18);
    card.rotateY(ang);
    card.translate(tip.x, tip.y, tip.z);
    parts.push(card);
  }
  return normalizeAndMerge(parts);
}

function createStranglerFigTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 3; s++) {
    const ang = (s / 3) * Math.PI * 2;
    const twist = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.58, -0.3, Math.sin(ang) * 0.58),
      new THREE.Vector3(Math.cos(ang + 0.7) * 0.34, 1.8, Math.sin(ang + 0.7) * 0.34),
      new THREE.Vector3(Math.cos(ang + 1.4) * 0.26, 3.9, Math.sin(ang + 1.4) * 0.26),
      new THREE.Vector3(Math.cos(ang + 1.8) * 1.45, 5.6, Math.sin(ang + 1.8) * 1.45),
    ]);
    parts.push(new THREE.TubeGeometry(twist, 12, 0.19 - s * 0.02, 7, false));
  }
  // Aerial roots hanging from boughs
  for (let a = 0; a < 3; a++) {
    const ang = (a / 3) * Math.PI * 2 + 0.5;
    const drop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 1.15, 4.9, Math.sin(ang) * 1.15),
      new THREE.Vector3(Math.cos(ang) * 1.22, 2.5, Math.sin(ang) * 1.22),
      new THREE.Vector3(Math.cos(ang) * 1.1, -0.2, Math.sin(ang) * 1.1),
    ]);
    parts.push(new THREE.TubeGeometry(drop, 6, 0.045, 5, false));
  }
  return normalizeAndMerge(parts);
}

function createFernBushGeometry(
  frondCount: number,
  frondLen: number,
  frondWidth: number,
  spreadTilt: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.22;
    const tierScale = i % 2 === 0 ? 1.0 : 0.78;
    const len = frondLen * tierScale;
    const card = new THREE.PlaneGeometry(frondWidth * tierScale, len, 2, 4);
    card.translate(0, len * 0.48, 0);
    const pos = card.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const py = pos.getY(v);
      const frac = py / len;
      pos.setZ(v, frac * frac * len * 0.36);
    }
    card.computeVertexNormals();
    card.rotateX(spreadTilt + (i % 2) * 0.22);
    card.rotateY(ang);
    parts.push(card);
  }
  return normalizeAndMerge(parts);
}

function createMountainRidgeGeometry(): THREE.BufferGeometry {
  const w = 86;
  const d = 145;
  const geo = new THREE.PlaneGeometry(w, d, 18, 22);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Ridge peaks highest near x=0 of ridge strip, tapering down at edges
    const envelope = Math.max(0, 1 - Math.abs(x / (w * 0.5)));
    const ridgeNoise =
      Math.abs(Math.sin(z * 0.055 + x * 0.03)) * 18 +
      Math.cos(z * 0.11 - x * 0.07) * 7.5 +
      Math.sin(z * 0.24 + x * 0.18) * 3.2;
    const y = Math.max(-2, envelope * (14 + ridgeNoise) - 2);
    pos.setY(i, y);

    const hNorm = Math.min(1, Math.max(0, y / 34));
    // Rich dark emerald base shifting toward misty slate-blue peaks
    colors[i * 3] = 0.22 + hNorm * 0.24;
    colors[i * 3 + 1] = 0.36 + hNorm * 0.22;
    colors[i * 3 + 2] = 0.26 + hNorm * 0.28;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createAncientZigguratSilhouette(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let t = 0; t < 4; t++) {
    const size = 18 - t * 3.8;
    const tier = new THREE.BoxGeometry(size, 3.6, size);
    tier.translate(0, t * 3.4 + 1.8, 0);
    parts.push(tier);
  }
  const shrine = new THREE.BoxGeometry(4.6, 3.8, 4.6);
  shrine.translate(0, 4 * 3.4 + 1.9, 0);
  parts.push(shrine);
  return normalizeAndMerge(parts);
}

// =========================================================================
// ATMOSPHERIC SKY DOME SHADER
// =========================================================================

export interface AtmosphericSkyDome {
  mesh: THREE.Mesh;
  setColors: (
    zenith: THREE.Color,
    horizon: THREE.Color,
    sun: THREE.Color
  ) => void;
  dispose: () => void;
}

export function createAtmosphericSkyDome(): AtmosphericSkyDome {
  const geo = new THREE.SphereGeometry(225, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x16382b) },
      uHorizon: { value: new THREE.Color(0x28563d) },
      uSunColor: { value: new THREE.Color(0xffe19c) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 1.35 + 0.06, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.72));
        float sunAmt = max(0.0, dot(dir, uSunDir));
        col += uSunColor * (pow(sunAmt, 14.0) * 0.28 + pow(sunAmt, 120.0) * 0.55);
        // Subtle humid mist band along horizon
        float mistBand = exp(-abs(dir.y) * 9.5) * 0.16;
        col = mix(col, uHorizon * 1.18, mistBand);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return {
    mesh,
    setColors: (zenith, horizon, sun) => {
      mat.uniforms.uZenith.value.copy(zenith);
      mat.uniforms.uHorizon.value.copy(horizon);
      mat.uniforms.uSunColor.value.copy(sun);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

// =========================================================================
// INSTANCED JUNGLE SCENERY RING & PARALLAX LAYERS (Low Draw Calls, Zero GC)
// =========================================================================

interface RingInstanceMeta {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX: number;
  rotZ: number;
  scale: number;
  parallax: number;
}

const SPAN_Z = 205;
const RECYCLE_MAX_Z = 18;
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

export class JungleScenerySystem {
  public readonly group = new THREE.Group();

  private meshes: THREE.InstancedMesh[] = [];
  private geometries: THREE.BufferGeometry[] = [];

  // Paired meshes (trunk + crown share exact transform indices)
  private kapokTrunks!: THREE.InstancedMesh;
  private kapokCrowns!: THREE.InstancedMesh;
  private kapokMeta: RingInstanceMeta[] = [];

  private palmTrunks!: THREE.InstancedMesh;
  private palmCrowns!: THREE.InstancedMesh;
  private palmMeta: RingInstanceMeta[] = [];

  private figTrunks!: THREE.InstancedMesh;
  private figCrowns!: THREE.InstancedMesh;
  private figMeta: RingInstanceMeta[] = [];

  private bushesMesh!: THREE.InstancedMesh;
  private bushMeta: RingInstanceMeta[] = [];

  private fernsMesh!: THREE.InstancedMesh;
  private fernMeta: RingInstanceMeta[] = [];

  private grassMesh!: THREE.InstancedMesh;
  private grassMeta: RingInstanceMeta[] = [];

  private rocksMesh!: THREE.InstancedMesh;
  private rockMeta: RingInstanceMeta[] = [];

  private rootsMesh!: THREE.InstancedMesh;
  private rootMeta: RingInstanceMeta[] = [];

  private ruinsMesh!: THREE.InstancedMesh;
  private ruinMeta: RingInstanceMeta[] = [];

  private ridgesMesh!: THREE.InstancedMesh;
  private ridgeMeta: RingInstanceMeta[] = [];

  private zigguratMesh!: THREE.InstancedMesh;
  private zigguratMeta: RingInstanceMeta[] = [];

  constructor(mats: MaterialLibrary) {
    // 1. Geometries
    const gKapokTrunk = createKapokTrunkGeometry();
    const gKapokCrown = createLayeredLeafCrownGeometry(7.8, 3.6, 2.3, 18, 1);
    const gPalmTrunk = createPalmTrunkGeometry();
    const gPalmCrown = createPalmCrownGeometry();
    const gFigTrunk = createStranglerFigTrunkGeometry();
    const gFigCrown = createLayeredLeafCrownGeometry(5.5, 3.4, 1.9, 16, 9);
    const gBush = createLayeredLeafCrownGeometry(0.95, 1.35, 0.9, 8, 17);
    const gFern = createFernBushGeometry(8, 1.45, 0.56, 0.85);
    const gGrass = createFernBushGeometry(6, 0.78, 0.44, 0.52);
    const gRock = createDisplacedRockGeometry(0.95, 3.4, 2, 1.25, 0.78, 1.1);
    const gRoot = createExposedRootGeometry(2);
    const gRuin = createBrokenPillarGeometry();
    const gRidge = createMountainRidgeGeometry();
    const gZiggurat = createAncientZigguratSilhouette();

    this.geometries.push(
      gKapokTrunk,
      gKapokCrown,
      gPalmTrunk,
      gPalmCrown,
      gFigTrunk,
      gFigCrown,
      gBush,
      gFern,
      gGrass,
      gRock,
      gRoot,
      gRuin,
      gRidge,
      gZiggurat
    );

    const makeInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      count: number,
      castShadow: boolean,
      receiveShadow: boolean
    ) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      m.frustumCulled = false;
      this.meshes.push(m);
      this.group.add(m);
      return m;
    };

    // Instanced capacities balanced for lush density & mobile/desktop 60fps
    this.kapokTrunks = makeInst(gKapokTrunk, mats.bark, 48, true, true);
    this.kapokCrowns = makeInst(gKapokCrown, mats.leafCanopy, 48, false, true);

    this.palmTrunks = makeInst(gPalmTrunk, mats.bark, 40, false, true);
    this.palmCrowns = makeInst(gPalmCrown, mats.palmLeaf, 40, false, true);

    this.figTrunks = makeInst(gFigTrunk, mats.bark, 36, false, true);
    this.figCrowns = makeInst(gFigCrown, mats.leafCanopy, 36, false, true);

    this.bushesMesh = makeInst(gBush, mats.leafCanopy, 76, false, true);
    this.fernsMesh = makeInst(gFern, mats.fernLeaf, 96, false, true);
    this.grassMesh = makeInst(gGrass, mats.forestFloorGrass, 120, false, true);
    this.rocksMesh = makeInst(gRock, mats.cliffRock, 64, true, true);
    this.rootsMesh = makeInst(gRoot, mats.bark, 40, false, true);
    this.ruinsMesh = makeInst(gRuin, mats.mossStone, 32, true, true);

    // Distant Parallax Mountains & Ancient Temple Ziggurats
    this.ridgesMesh = makeInst(gRidge, mats.distantMountain, 10, false, false);
    this.zigguratMesh = makeInst(gZiggurat, mats.mossStone, 8, false, false);

    this.populateInitial('temple_courtyard');
  }

  private applyMetaTransform(
    mesh: THREE.InstancedMesh,
    idx: number,
    meta: RingInstanceMeta
  ): void {
    _dummyObj.position.set(meta.x, meta.y, meta.z);
    _dummyObj.rotation.set(meta.rotX, meta.rotY, meta.rotZ);
    _dummyObj.scale.setScalar(meta.scale);
    _dummyObj.updateMatrix();
    mesh.setMatrixAt(idx, _dummyObj.matrix);
  }

  private placeSingle(
    kind:
      | 'kapok'
      | 'palm'
      | 'fig'
      | 'bush'
      | 'fern'
      | 'grass'
      | 'rock'
      | 'root'
      | 'ruin'
      | 'ridge'
      | 'ziggurat',
    idx: number,
    zPos: number,
    biome: BiomeType,
    seed: number
  ): void {
    const r1 = hash1(seed * 1.13 + idx * 7.1);
    const r2 = hash1(seed * 2.71 + idx * 13.7);
    const r3 = hash1(seed * 3.97 + idx * 19.3);
    const side = idx % 2 === 0 ? -1 : 1;
    const isBridge = biome === 'canopy_bridge';
    const isSanctuary = biome === 'sunken_sanctuary';
    const isCatacomb = biome === 'torch_catacomb';

    if (kind === 'kapok') {
      const distX = isBridge ? 11.5 + r1 * 21 : 7.8 + r1 * 22;
      const y = isBridge ? -3.1 + r2 * 0.4 : -0.2 + Math.min(1.5, (distX - 7) * 0.08);
      const scale = 0.85 + r2 * 0.58;
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: (r1 - 0.5) * 0.06,
        rotZ: (r2 - 0.5) * 0.06,
        scale,
        parallax: 1.0,
      };
      this.kapokMeta[idx] = meta;
      this.applyMetaTransform(this.kapokTrunks, idx, meta);
      this.applyMetaTransform(this.kapokCrowns, idx, meta);
      _tmpColor.setHSL(0.27 + (r1 - 0.5) * 0.06, 0.36 + r2 * 0.14, 0.38 + r3 * 0.14);
      this.kapokCrowns.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'palm') {
      const distX = isBridge ? 12.2 + r1 * 18 : 6.4 + r1 * 19;
      const y = isBridge ? -2.9 : -0.15 + Math.min(1.2, (distX - 6) * 0.06);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: (side === -1 ? 0.35 : Math.PI - 0.35) + (r3 - 0.5) * 1.1,
        rotX: 0,
        rotZ: 0,
        scale: 0.82 + r2 * 0.46,
        parallax: 1.0,
      };
      this.palmMeta[idx] = meta;
      this.applyMetaTransform(this.palmTrunks, idx, meta);
      this.applyMetaTransform(this.palmCrowns, idx, meta);
      _tmpColor.setHSL(0.24 + (r2 - 0.5) * 0.05, 0.42 + r1 * 0.12, 0.42 + r3 * 0.12);
      this.palmCrowns.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'fig') {
      const distX = isBridge ? 14 + r1 * 20 : 9.2 + r1 * 20;
      const y = isBridge ? -3.0 : -0.1 + Math.min(1.4, (distX - 8) * 0.07);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: 0,
        rotZ: 0,
        scale: (isCatacomb ? 1.15 : 0.9) + r2 * 0.45,
        parallax: 1.0,
      };
      this.figMeta[idx] = meta;
      this.applyMetaTransform(this.figTrunks, idx, meta);
      this.applyMetaTransform(this.figCrowns, idx, meta);
      _tmpColor.setHSL(0.29 + (r1 - 0.5) * 0.05, 0.32, isCatacomb ? 0.28 : 0.36);
      this.figCrowns.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'bush') {
      const distX = isBridge ? 11 + r1 * 12 : 4.7 + r1 * 11;
      const y = isBridge ? -2.8 : -0.25 + Math.min(1.0, (distX - 4.7) * 0.07);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: 0,
        rotZ: 0,
        scale: 0.72 + r2 * 0.65,
        parallax: 1.0,
      };
      this.bushMeta[idx] = meta;
      this.applyMetaTransform(this.bushesMesh, idx, meta);
      _tmpColor.setHSL(0.26 + (r2 - 0.5) * 0.07, 0.4, 0.34 + r1 * 0.16);
      this.bushesMesh.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'fern') {
      const distX = isBridge ? 10.5 + r1 * 10 : 4.35 + r1 * 7.8;
      const y = isBridge ? -2.75 : -0.14 + Math.min(0.65, (distX - 4.3) * 0.07);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: 0,
        rotZ: 0,
        scale: 0.68 + r2 * 0.55,
        parallax: 1.0,
      };
      this.fernMeta[idx] = meta;
      this.applyMetaTransform(this.fernsMesh, idx, meta);
      _tmpColor.setHSL(0.25 + (r1 - 0.5) * 0.05, 0.44, 0.4 + r2 * 0.14);
      this.fernsMesh.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'grass') {
      const distX = isBridge ? 10.8 + r1 * 8 : 4.18 + r1 * 7.2;
      const y = isBridge ? -2.7 : -0.15 + Math.min(0.55, (distX - 4.1) * 0.06);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: 0,
        rotZ: 0,
        scale: 0.6 + r2 * 0.52,
        parallax: 1.0,
      };
      this.grassMeta[idx] = meta;
      this.applyMetaTransform(this.grassMesh, idx, meta);
      _tmpColor.setHSL(0.24 + (r2 - 0.5) * 0.07, 0.38, 0.36 + r1 * 0.16);
      this.grassMesh.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'rock') {
      const distX = isBridge ? 9.5 + r1 * 14 : isSanctuary ? 4.5 + r1 * 11 : 5.1 + r1 * 14;
      const y = isBridge ? -2.95 : -0.22 + Math.min(0.85, (distX - 5) * 0.06);
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: (r1 - 0.5) * 0.16,
        rotZ: (r2 - 0.5) * 0.16,
        scale: (isSanctuary ? 0.95 : 0.72) + r2 * 1.15,
        parallax: 1.0,
      };
      this.rockMeta[idx] = meta;
      this.applyMetaTransform(this.rocksMesh, idx, meta);
      _tmpColor.setHSL(0.24, 0.12 + r1 * 0.08, 0.44 + r3 * 0.18);
      this.rocksMesh.setColorAt(idx, _tmpColor);
      return;
    }

    if (kind === 'root') {
      const distX = isBridge ? 12 + r1 * 10 : 4.55 + r1 * 7.5;
      const y = isBridge ? -2.8 : -0.14;
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: 0,
        rotZ: 0,
        scale: 0.75 + r2 * 0.6,
        parallax: 1.0,
      };
      this.rootMeta[idx] = meta;
      this.applyMetaTransform(this.rootsMesh, idx, meta);
      return;
    }

    if (kind === 'ruin') {
      const distX = isBridge ? 14.5 + r1 * 10 : 6.2 + r1 * 9.5;
      const y = isBridge ? -2.95 : -0.1;
      const meta: RingInstanceMeta = {
        x: side * distX,
        y,
        z: zPos,
        rotY: r3 * Math.PI * 2,
        rotX: (r1 - 0.5) * 0.08,
        rotZ: (r2 - 0.5) * 0.08,
        scale: 0.8 + r2 * 0.45,
        parallax: 1.0,
      };
      this.ruinMeta[idx] = meta;
      this.applyMetaTransform(this.ruinsMesh, idx, meta);
      return;
    }

    if (kind === 'ridge') {
      const distX = 54 + r1 * 26;
      const meta: RingInstanceMeta = {
        x: side * distX,
        y: -3.5,
        z: zPos,
        rotY: side === -1 ? 0.14 : Math.PI - 0.14,
        rotX: 0,
        rotZ: 0,
        scale: 1.0 + r2 * 0.35,
        parallax: 0.24,
      };
      this.ridgeMeta[idx] = meta;
      this.applyMetaTransform(this.ridgesMesh, idx, meta);
      return;
    }

    // Ziggurat ancient temple pyramids in distant jungle skyline
    const distX = 48 + r1 * 32;
    const meta: RingInstanceMeta = {
      x: side * distX,
      y: -1.5,
      z: zPos,
      rotY: r3 * 0.5,
      rotX: 0,
      rotZ: 0,
      scale: 0.95 + r2 * 0.55,
      parallax: 0.18,
    };
    this.zigguratMeta[idx] = meta;
    this.applyMetaTransform(this.zigguratMesh, idx, meta);
  }

  public populateInitial(biome: BiomeType): void {
    const fillLayer = (
      kind: Parameters<JungleScenerySystem['placeSingle']>[0],
      count: number,
      span: number,
      startZ: number
    ) => {
      for (let i = 0; i < count; i++) {
        const z = startZ - (i / count) * span - hash1(i * 19.1) * (span / count) * 0.6;
        this.placeSingle(kind, i, z, biome, i + 1);
      }
    };

    fillLayer('kapok', 48, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('palm', 40, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('fig', 36, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('bush', 76, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('fern', 96, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('grass', 120, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('rock', 64, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('root', 40, SPAN_Z, RECYCLE_MAX_Z);
    fillLayer('ruin', 32, SPAN_Z, RECYCLE_MAX_Z);

    // Distant ridges & temples spread across a deep horizon span
    fillLayer('ridge', 10, 420, 40);
    fillLayer('ziggurat', 8, 360, 10);

    for (const m of this.meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  public update(worldScroll: number, horizonBiome: BiomeType, elapsed: number): void {
    if (worldScroll <= 0.0001) return;

    const advancePair = (
      trunkMesh: THREE.InstancedMesh,
      crownMesh: THREE.InstancedMesh,
      metas: RingInstanceMeta[],
      kind: 'kapok' | 'palm' | 'fig'
    ) => {
      const arrT = trunkMesh.instanceMatrix.array as Float32Array;
      const arrC = crownMesh.instanceMatrix.array as Float32Array;
      let matrixDirty = false;
      let colorDirty = false;
      for (let i = 0; i < metas.length; i++) {
        const m = metas[i];
        m.z += worldScroll * m.parallax;
        if (m.z > RECYCLE_MAX_Z) {
          this.placeSingle(kind, i, m.z - SPAN_Z, horizonBiome, elapsed * 37 + i);
          matrixDirty = true;
          colorDirty = true;
        } else {
          arrT[i * 16 + 14] = m.z;
          arrC[i * 16 + 14] = m.z;
          matrixDirty = true;
        }
      }
      if (matrixDirty) {
        trunkMesh.instanceMatrix.needsUpdate = true;
        crownMesh.instanceMatrix.needsUpdate = true;
      }
      if (colorDirty && crownMesh.instanceColor) {
        crownMesh.instanceColor.needsUpdate = true;
      }
    };

    const advanceSingle = (
      mesh: THREE.InstancedMesh,
      metas: RingInstanceMeta[],
      kind: 'bush' | 'fern' | 'grass' | 'rock' | 'root' | 'ruin' | 'ridge' | 'ziggurat',
      spanZ: number,
      maxZ: number
    ) => {
      const arr = mesh.instanceMatrix.array as Float32Array;
      let colorDirty = false;
      for (let i = 0; i < metas.length; i++) {
        const m = metas[i];
        m.z += worldScroll * m.parallax;
        if (m.z > maxZ) {
          this.placeSingle(kind, i, m.z - spanZ, horizonBiome, elapsed * 53 + i);
          colorDirty = true;
        } else {
          arr[i * 16 + 14] = m.z;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (colorDirty && mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    };

    advancePair(this.kapokTrunks, this.kapokCrowns, this.kapokMeta, 'kapok');
    advancePair(this.palmTrunks, this.palmCrowns, this.palmMeta, 'palm');
    advancePair(this.figTrunks, this.figCrowns, this.figMeta, 'fig');

    advanceSingle(this.bushesMesh, this.bushMeta, 'bush', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.fernsMesh, this.fernMeta, 'fern', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.grassMesh, this.grassMeta, 'grass', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.rocksMesh, this.rockMeta, 'rock', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.rootsMesh, this.rootMeta, 'root', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.ruinsMesh, this.ruinMeta, 'ruin', SPAN_Z, RECYCLE_MAX_Z);
    advanceSingle(this.ridgesMesh, this.ridgeMeta, 'ridge', 420, 120);
    advanceSingle(this.zigguratMesh, this.zigguratMeta, 'ziggurat', 360, 60);
  }

  public dispose(): void {
    this.meshes.forEach((m) => m.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.geometries = [];
    this.meshes = [];
  }
}

// =========================================================================
// SUBTLE LIVING WORLD EFFECTS (Sunbeams, Mist, Birds, Falling Leaves, Fireflies)
// =========================================================================

interface BirdState {
  mesh: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
}

export class JungleAtmosphereSystem {
  public readonly group = new THREE.Group();

  private shaftGeo: THREE.PlaneGeometry;
  private shafts: { mesh: THREE.Mesh; baseX: number; z: number }[] = [];

  private mistGeo: THREE.PlaneGeometry;
  private mists: { mesh: THREE.Mesh; baseX: number; y: number; z: number; drift: number }[] = [];

  private birdGeo: THREE.BufferGeometry;
  private birds: BirdState[] = [];

  private leafPoints: THREE.Points;
  private leafGeo: THREE.BufferGeometry;
  private leafMat: THREE.PointsMaterial;
  private leafCount = 46;

  private fireflyPoints: THREE.Points;
  private fireflyGeo: THREE.BufferGeometry;
  private fireflyMat: THREE.PointsMaterial;
  private fireflyCount = 56;

  constructor(mats: MaterialLibrary, textures: ProceduralTextures) {
    // 1. Canopy Light Rays / God-Rays
    this.shaftGeo = new THREE.PlaneGeometry(5.5, 34);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.shaftGeo, mats.sunShaft);
      const baseX = (i % 2 === 0 ? -1 : 1) * (4.5 + (i % 3) * 4.5);
      const z = -12 - i * 24;
      m.position.set(baseX, 11.5, z);
      m.rotation.z = -0.34;
      m.rotation.y = (i % 2 === 0 ? 0.25 : -0.25);
      this.group.add(m);
      this.shafts.push({ mesh: m, baseX, z });
    }

    // 2. Low Drifting Mist Layers between trees and over water
    this.mistGeo = new THREE.PlaneGeometry(18, 7.5);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.mistGeo, mats.mistSheet);
      const baseX = (i % 2 === 0 ? -1 : 1) * (9 + (i % 3) * 5.5);
      const y = 1.4 + (i % 3) * 0.8;
      const z = -10 - i * 18;
      m.position.set(baseX, y, z);
      this.group.add(m);
      this.mists.push({ mesh: m, baseX, y, z, drift: 0.4 + (i % 3) * 0.25 });
    }

    // 3. Distant Soaring Jungle Birds (subtle silhouettes high in sky)
    const wingShape = new THREE.BufferGeometry();
    wingShape.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, 0.16,
          0.62, 0.08, -0.06,
          0, 0, -0.18,
        ]),
        3
      )
    );
    wingShape.computeVertexNormals();
    this.birdGeo = wingShape;

    for (let b = 0; b < 7; b++) {
      const bg = new THREE.Group();
      const wingR = new THREE.Mesh(this.birdGeo, mats.birdSilhouette);
      const wingL = new THREE.Mesh(this.birdGeo, mats.birdSilhouette);
      wingL.scale.x = -1;
      bg.add(wingR, wingL);
      const scale = 0.65 + (b % 3) * 0.22;
      bg.scale.setScalar(scale);
      const bx = -22 + b * 7.5;
      const by = 17 + (b % 4) * 2.8;
      const bz = -48 - (b % 3) * 22;
      bg.position.set(bx, by, bz);
      this.group.add(bg);
      this.birds.push({
        mesh: bg,
        wingL,
        wingR,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speed: 1.4 + (b % 3) * 0.45,
        phase: b * 1.37,
      });
    }

    // 4. Falling Canopy Leaves
    const lPos = new Float32Array(this.leafCount * 3);
    for (let i = 0; i < this.leafCount; i++) {
      lPos[i * 3] = (Math.random() - 0.5) * 24;
      lPos[i * 3 + 1] = 1.0 + Math.random() * 11;
      lPos[i * 3 + 2] = 6 - Math.random() * 80;
    }
    this.leafGeo = new THREE.BufferGeometry();
    this.leafGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    this.leafMat = new THREE.PointsMaterial({
      size: 0.34,
      map: textures.leafParticle,
      color: 0xb7cf72,
      transparent: true,
      alphaTest: 0.25,
      opacity: 0.85,
      depthWrite: false,
    });
    this.leafPoints = new THREE.Points(this.leafGeo, this.leafMat);
    this.leafPoints.frustumCulled = false;
    this.group.add(this.leafPoints);

    // 5. Jungle Fireflies (glow softly in Sanctuary & Catacomb sections)
    const fPos = new Float32Array(this.fireflyCount * 3);
    const fCol = new Float32Array(this.fireflyCount * 3);
    for (let i = 0; i < this.fireflyCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      fPos[i * 3] = side * (4.4 + Math.random() * 11);
      fPos[i * 3 + 1] = 0.6 + Math.random() * 4.2;
      fPos[i * 3 + 2] = 4 - Math.random() * 78;
      // Mix of warm amber and emerald-lime bioluminescence
      if (i % 3 === 0) {
        fCol[i * 3] = 0.45;
        fCol[i * 3 + 1] = 1.0;
        fCol[i * 3 + 2] = 0.62;
      } else {
        fCol[i * 3] = 1.0;
        fCol[i * 3 + 1] = 0.82;
        fCol[i * 3 + 2] = 0.32;
      }
    }
    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    this.fireflyGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      size: 0.36,
      map: textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflyPoints = new THREE.Points(this.fireflyGeo, this.fireflyMat);
    this.fireflyPoints.frustumCulled = false;
    this.group.add(this.fireflyPoints);
  }

  public resetBiome(biome: BiomeType, mats: MaterialLibrary): void {
    mats.sunShaft.opacity =
      biome === 'temple_courtyard'
        ? 0.075
        : biome === 'canopy_bridge'
          ? 0.085
          : biome === 'sunken_sanctuary'
            ? 0.055
            : 0.025;
    mats.mistSheet.opacity =
      biome === 'sunken_sanctuary' || biome === 'canopy_bridge' ? 0.28 : 0.16;
    this.fireflyMat.opacity =
      biome === 'torch_catacomb'
        ? 0.88
        : biome === 'sunken_sanctuary'
          ? 0.68
          : 0.28;
  }

  public update(
    dt: number,
    elapsed: number,
    worldScroll: number,
    biome: BiomeType,
    mats: MaterialLibrary
  ): void {
    // Tune sunbeams, mist, and fireflies smoothly per biome
    const targetShaftOpacity =
      biome === 'temple_courtyard'
        ? 0.075
        : biome === 'canopy_bridge'
          ? 0.085
          : biome === 'sunken_sanctuary'
            ? 0.055
            : 0.025;
    mats.sunShaft.opacity = THREE.MathUtils.damp(
      mats.sunShaft.opacity,
      targetShaftOpacity,
      2.2,
      dt
    );

    const targetMistOpacity =
      biome === 'sunken_sanctuary' || biome === 'canopy_bridge' ? 0.28 : 0.16;
    mats.mistSheet.opacity = THREE.MathUtils.damp(
      mats.mistSheet.opacity,
      targetMistOpacity,
      2.2,
      dt
    );

    const targetFireflyOpacity =
      biome === 'torch_catacomb'
        ? 0.88
        : biome === 'sunken_sanctuary'
          ? 0.68
          : 0.28;
    this.fireflyMat.opacity = THREE.MathUtils.damp(
      this.fireflyMat.opacity,
      targetFireflyOpacity,
      2.0,
      dt
    );

    // Scroll canopy light shafts subtly
    for (let i = 0; i < this.shafts.length; i++) {
      const s = this.shafts[i];
      s.z += worldScroll * 0.62;
      if (s.z > 14) s.z -= 144;
      s.mesh.position.z = s.z;
      s.mesh.position.x = s.baseX + Math.sin(elapsed * 0.4 + i) * 0.6;
    }

    // Drift low jungle mist
    for (let i = 0; i < this.mists.length; i++) {
      const m = this.mists[i];
      m.z += worldScroll * 0.82;
      if (m.z > 14) m.z -= 144;
      m.mesh.position.set(
        m.baseX + Math.sin(elapsed * 0.35 + i * 1.4) * m.drift,
        m.y + Math.cos(elapsed * 0.45 + i) * 0.18,
        m.z
      );
    }

    // Distant soaring birds
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      const t = elapsed * b.speed + b.phase;
      const flap = Math.sin(elapsed * 6.5 + b.phase) * 0.42;
      b.wingL.rotation.z = -flap;
      b.wingR.rotation.z = flap;
      b.mesh.position.x = b.baseX + Math.sin(t * 0.22) * 14;
      b.mesh.position.y = b.baseY + Math.cos(t * 0.38) * 1.2;
      b.mesh.position.z = b.baseZ + Math.cos(t * 0.18) * 10;
    }

    // Falling leaves fluttering softly downward
    const lAttr = this.leafGeo.getAttribute('position') as THREE.BufferAttribute;
    const lArr = lAttr.array as Float32Array;
    for (let i = 0; i < lArr.length; i += 3) {
      lArr[i] += Math.sin(elapsed * 2.1 + i) * 0.85 * dt;
      lArr[i + 1] -= (1.1 + (i % 5) * 0.18) * dt;
      lArr[i + 2] += worldScroll;
      if (lArr[i + 1] < 0.15) {
        lArr[i + 1] = 10.5 + (i % 4);
        lArr[i] = (Math.random() - 0.5) * 24;
      }
      if (lArr[i + 2] > 10) {
        lArr[i + 2] = -76;
        lArr[i] = (Math.random() - 0.5) * 24;
      }
    }
    lAttr.needsUpdate = true;

    // Gentle firefly bobbing
    const fAttr = this.fireflyGeo.getAttribute('position') as THREE.BufferAttribute;
    const fArr = fAttr.array as Float32Array;
    for (let i = 0; i < fArr.length; i += 3) {
      fArr[i] += Math.sin(elapsed * 2.4 + i) * 0.45 * dt;
      fArr[i + 1] += Math.cos(elapsed * 2.9 + i * 0.7) * 0.38 * dt;
      fArr[i + 2] += worldScroll * 0.92;
      if (fArr[i + 2] > 10) {
        fArr[i + 2] = -74;
        const side = i % 2 === 0 ? -1 : 1;
        fArr[i] = side * (4.4 + Math.random() * 11);
      }
    }
    fAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.shaftGeo.dispose();
    this.mistGeo.dispose();
    this.birdGeo.dispose();
    this.leafGeo.dispose();
    this.leafMat.dispose();
    this.fireflyGeo.dispose();
    this.fireflyMat.dispose();
  }
}
