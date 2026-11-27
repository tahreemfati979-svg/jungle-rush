import * as THREE from 'three';
import { MaterialLibrary } from './materials';
import { GeometryPool } from './models';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'land'
  | 'slide'
  | 'sit'
  | 'stand'
  | 'turnLeft'
  | 'turnRight'
  | 'stumble'
  | 'fall';

export interface HumanCharacterRig {
  root: THREE.Group;
  characterGroup: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<string, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  actions: Record<CharacterAnimState, THREE.AnimationAction>;
  shieldAura: THREE.Mesh;
  magnetRing: THREE.Mesh;
  boostAura: THREE.Group;
  contactShadow: THREE.Mesh;
  scarfUpper: THREE.Group;
  scarfTip: THREE.Group;
  modelName: string;
  isExternalModel: boolean;
  currentState: CharacterAnimState;
  transitionTo: (
    next: CharacterAnimState,
    fadeSec?: number,
    forceRestart?: boolean
  ) => void;
  setRunSpeedScale: (speed: number) => void;
  setWalkSpeedScale: (speed: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const BONE_NAMES = [
  'root', // 0
  'hips', // 1
  'spine', // 2
  'chest', // 3
  'neck', // 4
  'head', // 5
  'shoulderL', // 6
  'upperArmL', // 7
  'forearmL', // 8
  'handL', // 9
  'shoulderR', // 10
  'upperArmR', // 11
  'forearmR', // 12
  'handR', // 13
  'thighL', // 14
  'shinL', // 15
  'footL', // 16
  'thighR', // 17
  'shinR', // 18
  'footR', // 19
] as const;

const BONE_IDX: Record<string, number> = Object.fromEntries(
  BONE_NAMES.map((n, i) => [n, i])
);

/**
 * Creates a smooth continuous tubular limb/torso BufferGeometry with vertex skin weights
 * linearly blended across consecutive bones so joints deform organically with zero seams.
 */
function buildSkinnedTube(
  rings: {
    y: number;
    rx: number;
    rz: number;
    zOffset?: number;
    xOffset?: number;
    bones: [number, number];
    weights: [number, number];
  }[],
  radialSegs: number,
  geos: GeometryPool
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const stride = radialSegs + 1;
  const vertCount = ringCount * stride;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, ringCount - 1);
    const xo = ring.xOffset ?? 0;
    const zo = ring.zOffset ?? 0;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const idx = r * stride + s;

      positions[idx * 3] = xo + Math.cos(theta) * ring.rx;
      positions[idx * 3 + 1] = ring.y;
      positions[idx * 3 + 2] = zo + Math.sin(theta) * ring.rz;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      skinIndices[idx * 4] = ring.bones[0];
      skinIndices[idx * 4 + 1] = ring.bones[1];
      skinIndices[idx * 4 + 2] = 0;
      skinIndices[idx * 4 + 3] = 0;

      skinWeights[idx * 4] = ring.weights[0];
      skinWeights[idx * 4 + 1] = ring.weights[1];
      skinWeights[idx * 4 + 2] = 0;
      skinWeights[idx * 4 + 3] = 0;
    }
  }

  const flipWinding =
    ringCount >= 2 && rings[ringCount - 1].y < rings[0].y;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + (s + 1);
      const d = r * stride + (s + 1);
      if (flipWinding) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  const geo = geos.track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Binds all vertices of a regular local-bone-space BufferGeometry to a single bone index
 * by transforming it into skeleton-root bind-pose space first.
 */
function bindRigidGeometryToBone(
  src: THREE.BufferGeometry,
  boneIndex: number,
  boneMatrixWorld: THREE.Matrix4,
  geos: GeometryPool
): THREE.BufferGeometry {
  const geo = geos.track(src.clone());
  geo.applyMatrix4(boneMatrixWorld);
  const count = geo.attributes.position.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    skinIndices[i * 4] = boneIndex;
    skinWeights[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geo;
}

function makeQuatTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const q = new THREE.Quaternion();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(
    `${boneName}.quaternion`,
    times,
    values
  );
}

function makePosTrack(
  boneName: string,
  times: number[],
  positions: [number, number, number][]
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

function buildAnimationClips(): Record<CharacterAnimState, THREE.AnimationClip> {
  // 1. IDLE: subtle breathing, natural relaxed weight shift & head scan (3.2s loop)
  const idle = new THREE.AnimationClip('idle', 3.2, [
    makePosTrack('hips', [0, 0.8, 1.6, 2.4, 3.2], [
      [0, 0.96, 0],
      [0.012, 0.955, 0],
      [0, 0.965, 0],
      [-0.012, 0.955, 0],
      [0, 0.96, 0],
    ]),
    makeQuatTrack('hips', [0, 1.6, 3.2], [
      [0, 0.04, 0],
      [0, -0.04, 0],
      [0, 0.04, 0],
    ]),
    makeQuatTrack('spine', [0, 1.6, 3.2], [
      [-0.03, 0, 0],
      [-0.05, 0, 0],
      [-0.03, 0, 0],
    ]),
    makeQuatTrack('chest', [0, 0.8, 1.6, 2.4, 3.2], [
      [0.02, -0.04, 0],
      [0.05, 0, 0],
      [0.02, 0.04, 0],
      [0.05, 0, 0],
      [0.02, -0.04, 0],
    ]),
    makeQuatTrack('head', [0, 1.1, 2.2, 3.2], [
      [0.02, 0.04, 0],
      [0.04, -0.1, 0],
      [0.01, 0.09, 0],
      [0.02, 0.04, 0],
    ]),
    makeQuatTrack('upperArmL', [0, 1.6, 3.2], [
      [0.04, 0, -0.1],
      [-0.03, 0, -0.08],
      [0.04, 0, -0.1],
    ]),
    makeQuatTrack('forearmL', [0, 1.6, 3.2], [
      [0.24, 0, 0],
      [0.3, 0, 0],
      [0.24, 0, 0],
    ]),
    makeQuatTrack('upperArmR', [0, 1.6, 3.2], [
      [-0.03, 0, 0.1],
      [0.04, 0, 0.08],
      [-0.03, 0, 0.1],
    ]),
    makeQuatTrack('forearmR', [0, 1.6, 3.2], [
      [0.28, 0, 0],
      [0.22, 0, 0],
      [0.28, 0, 0],
    ]),
    makeQuatTrack('thighL', [0, 1.6, 3.2], [
      [0.04, 0, -0.02],
      [0.02, 0, -0.02],
      [0.04, 0, -0.02],
    ]),
    makeQuatTrack('shinL', [0, 1.6, 3.2], [
      [-0.08, 0, 0],
      [-0.05, 0, 0],
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('thighR', [0, 1.6, 3.2], [
      [-0.03, 0, 0.02],
      [-0.01, 0, 0.02],
      [-0.03, 0, 0.02],
    ]),
    makeQuatTrack('shinR', [0, 1.6, 3.2], [
      [-0.04, 0, 0],
      [-0.07, 0, 0],
      [-0.04, 0, 0],
    ]),
  ]);

  // 2. WALK: Zero-foot-slide human stride (1.0s cycle, 1.56m/s ground travel)
  const wT = [0, 0.25, 0.5, 0.75, 1.0];
  const walk = new THREE.AnimationClip('walk', 1.0, [
    makePosTrack('hips', wT, [
      [0, 0.91, 0], // Heel strike & toe-off double-support drop
      [0, 0.965, 0], // Mid-stance vault apex
      [0, 0.91, 0],
      [0, 0.965, 0],
      [0, 0.91, 0],
    ]),
    makeQuatTrack('hips', wT, [
      [0, 0.08, -0.025],
      [0, 0, 0.025],
      [0, -0.08, 0.025],
      [0, 0, -0.025],
      [0, 0.08, -0.025],
    ]),
    makeQuatTrack('spine', wT, [
      [-0.05, -0.04, 0],
      [-0.04, 0, 0],
      [-0.05, 0.04, 0],
      [-0.04, 0, 0],
      [-0.05, -0.04, 0],
    ]),
    makeQuatTrack('chest', wT, [
      [-0.03, -0.08, 0],
      [-0.02, 0, 0],
      [-0.03, 0.08, 0],
      [-0.02, 0, 0],
      [-0.03, -0.08, 0],
    ]),
    makeQuatTrack('head', wT, [
      [0.05, 0.06, 0],
      [0.04, 0, 0],
      [0.05, -0.06, 0],
      [0.04, 0, 0],
      [0.05, 0.06, 0],
    ]),
    // Stance leg sweeps smoothly backward from +0.46 to -0.44 while keeping sole grounded
    makeQuatTrack('thighL', wT, [
      [0.46, 0, 0], // L heel strike
      [0.02, 0, 0], // L mid-stance directly under hip
      [-0.44, 0, 0], // L push-off
      [0.24, 0, 0], // L swing pass
      [0.46, 0, 0],
    ]),
    makeQuatTrack('shinL', wT, [
      [-0.08, 0, 0],
      [-0.06, 0, 0],
      [-0.24, 0, 0],
      [-0.86, 0, 0], // Swing knee clearance
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('footL', wT, [
      [0.16, 0, 0], // Heel contact dorsiflexion
      [0.04, 0, 0], // Flat sole planted
      [-0.28, 0, 0], // Toe push-off
      [0.08, 0, 0],
      [0.16, 0, 0],
    ]),
    makeQuatTrack('thighR', wT, [
      [-0.44, 0, 0],
      [0.24, 0, 0],
      [0.46, 0, 0],
      [0.02, 0, 0],
      [-0.44, 0, 0],
    ]),
    makeQuatTrack('shinR', wT, [
      [-0.24, 0, 0],
      [-0.86, 0, 0],
      [-0.08, 0, 0],
      [-0.06, 0, 0],
      [-0.24, 0, 0],
    ]),
    makeQuatTrack('footR', wT, [
      [-0.28, 0, 0],
      [0.08, 0, 0],
      [0.16, 0, 0],
      [0.04, 0, 0],
      [-0.28, 0, 0],
    ]),
    makeQuatTrack('upperArmL', wT, [
      [-0.36, 0, -0.07],
      [0, 0, -0.07],
      [0.38, 0, -0.07],
      [0, 0, -0.07],
      [-0.36, 0, -0.07],
    ]),
    makeQuatTrack('forearmL', wT, [
      [0.32, 0, 0],
      [0.42, 0, 0],
      [0.62, 0, 0],
      [0.42, 0, 0],
      [0.32, 0, 0],
    ]),
    makeQuatTrack('upperArmR', wT, [
      [0.38, 0, 0.07],
      [0, 0, 0.07],
      [-0.36, 0, 0.07],
      [0, 0, 0.07],
      [0.38, 0, 0.07],
    ]),
    makeQuatTrack('forearmR', wT, [
      [0.62, 0, 0],
      [0.42, 0, 0],
      [0.32, 0, 0],
      [0.42, 0, 0],
      [0.62, 0, 0],
    ]),
  ]);

  // 3. RUN: Athletic 8-phase full human sprint cycle (0.64s base cycle, timeScale matched to speed)
  const rT = [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64];
  const run = new THREE.AnimationClip('run', 0.64, [
    makePosTrack('hips', rT, [
      [0, 0.9, 0], // L contact
      [0, 0.88, 0], // L mid-stance compression
      [0, 0.96, 0], // L push-off / flight
      [0, 0.99, 0], // flight apex
      [0, 0.9, 0], // R contact
      [0, 0.88, 0], // R mid-stance compression
      [0, 0.96, 0], // R push-off / flight
      [0, 0.99, 0], // flight apex
      [0, 0.9, 0],
    ]),
    makeQuatTrack('hips', rT, [
      [0, 0.14, -0.03],
      [0, 0.08, 0.02],
      [0, -0.06, 0.03],
      [0, -0.14, 0.02],
      [0, -0.14, 0.03],
      [0, -0.08, -0.02],
      [0, 0.06, -0.03],
      [0, 0.14, -0.02],
      [0, 0.14, -0.03],
    ]),
    makeQuatTrack('spine', rT, [
      [-0.14, -0.08, 0],
      [-0.15, -0.04, 0],
      [-0.14, 0.04, 0],
      [-0.13, 0.08, 0],
      [-0.14, 0.08, 0],
      [-0.15, 0.04, 0],
      [-0.14, -0.04, 0],
      [-0.13, -0.08, 0],
      [-0.14, -0.08, 0],
    ]),
    makeQuatTrack('chest', rT, [
      [-0.1, -0.14, 0],
      [-0.11, -0.08, 0],
      [-0.1, 0.06, 0],
      [-0.09, 0.14, 0],
      [-0.1, 0.14, 0],
      [-0.11, 0.08, 0],
      [-0.1, -0.06, 0],
      [-0.09, -0.14, 0],
      [-0.1, -0.14, 0],
    ]),
    // Head counter-rotates to stay level and focused downrange
    makeQuatTrack('head', rT, [
      [0.2, 0.16, 0],
      [0.21, 0.08, 0],
      [0.2, -0.08, 0],
      [0.19, -0.16, 0],
      [0.2, -0.16, 0],
      [0.21, -0.08, 0],
      [0.2, 0.08, 0],
      [0.19, 0.16, 0],
      [0.2, 0.16, 0],
    ]),
    // Left Leg (thigh forward = +, shin flex back = -)
    makeQuatTrack('thighL', rT, [
      [0.72, 0, 0],
      [0.18, 0, 0],
      [-0.58, 0, 0],
      [-0.35, 0, 0],
      [-0.08, 0, 0],
      [0.45, 0, 0],
      [1.08, 0, 0],
      [1.02, 0, 0],
      [0.72, 0, 0],
    ]),
    makeQuatTrack('shinL', rT, [
      [-0.22, 0, 0],
      [-0.45, 0, 0],
      [-0.35, 0, 0],
      [-1.35, 0, 0],
      [-1.68, 0, 0],
      [-1.55, 0, 0],
      [-0.95, 0, 0],
      [-0.42, 0, 0],
      [-0.22, 0, 0],
    ]),
    makeQuatTrack('footL', rT, [
      [0.16, 0, 0],
      [0.12, 0, 0],
      [-0.48, 0, 0],
      [-0.25, 0, 0],
      [0.05, 0, 0],
      [0.15, 0, 0],
      [0.22, 0, 0],
      [0.18, 0, 0],
      [0.16, 0, 0],
    ]),
    // Right Leg (180 degrees out of phase)
    makeQuatTrack('thighR', rT, [
      [-0.08, 0, 0],
      [0.45, 0, 0],
      [1.08, 0, 0],
      [1.02, 0, 0],
      [0.72, 0, 0],
      [0.18, 0, 0],
      [-0.58, 0, 0],
      [-0.35, 0, 0],
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('shinR', rT, [
      [-1.68, 0, 0],
      [-1.55, 0, 0],
      [-0.95, 0, 0],
      [-0.42, 0, 0],
      [-0.22, 0, 0],
      [-0.45, 0, 0],
      [-0.35, 0, 0],
      [-1.35, 0, 0],
      [-1.68, 0, 0],
    ]),
    makeQuatTrack('footR', rT, [
      [0.05, 0, 0],
      [0.15, 0, 0],
      [0.22, 0, 0],
      [0.18, 0, 0],
      [0.16, 0, 0],
      [0.12, 0, 0],
      [-0.48, 0, 0],
      [-0.25, 0, 0],
      [0.05, 0, 0],
    ]),
    // Arms swing opposite to legs with natural ~90-110 deg bent elbows
    makeQuatTrack('upperArmL', rT, [
      [-0.68, 0, -0.08],
      [-0.32, 0, -0.08],
      [0.25, 0, -0.08],
      [0.78, 0, -0.08],
      [0.88, 0, -0.08],
      [0.42, 0, -0.08],
      [-0.22, 0, -0.08],
      [-0.62, 0, -0.08],
      [-0.68, 0, -0.08],
    ]),
    makeQuatTrack('forearmL', rT, [
      [1.15, 0, 0],
      [1.22, 0, 0],
      [1.38, 0, 0],
      [1.62, 0, 0],
      [1.68, 0, 0],
      [1.52, 0, 0],
      [1.3, 0, 0],
      [1.18, 0, 0],
      [1.15, 0, 0],
    ]),
    makeQuatTrack('upperArmR', rT, [
      [0.88, 0, 0.08],
      [0.42, 0, 0.08],
      [-0.22, 0, 0.08],
      [-0.62, 0, 0.08],
      [-0.68, 0, 0.08],
      [-0.32, 0, 0.08],
      [0.25, 0, 0.08],
      [0.78, 0, 0.08],
      [0.88, 0, 0.08],
    ]),
    makeQuatTrack('forearmR', rT, [
      [1.68, 0, 0],
      [1.52, 0, 0],
      [1.3, 0, 0],
      [1.18, 0, 0],
      [1.15, 0, 0],
      [1.22, 0, 0],
      [1.38, 0, 0],
      [1.62, 0, 0],
      [1.68, 0, 0],
    ]),
  ]);

  // 4. JUMP: Coil -> push off -> arms lift -> mid-air tuck -> reach for landing (0.72s)
  const jT = [0, 0.1, 0.34, 0.56, 0.72];
  const jump = new THREE.AnimationClip('jump', 0.72, [
    makePosTrack('hips', jT, [
      [0, 0.82, 0],
      [0, 0.98, 0],
      [0, 1.02, 0],
      [0, 0.96, 0],
      [0, 0.92, 0],
    ]),
    makeQuatTrack('hips', jT, [
      [0, 0, 0],
      [0, 0.04, 0],
      [0, 0.06, 0],
      [0, 0.02, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('spine', jT, [
      [-0.22, 0, 0],
      [-0.08, 0, 0],
      [-0.18, 0, 0],
      [-0.14, 0, 0],
      [-0.12, 0, 0],
    ]),
    makeQuatTrack('chest', jT, [
      [-0.12, 0, 0],
      [0.05, 0, 0],
      [-0.12, 0, 0],
      [-0.08, 0, 0],
      [-0.06, 0, 0],
    ]),
    makeQuatTrack('head', jT, [
      [0.22, 0, 0],
      [0.04, 0, 0],
      [0.18, 0, 0],
      [0.14, 0, 0],
      [0.12, 0, 0],
    ]),
    makeQuatTrack('thighL', jT, [
      [0.55, 0, 0],
      [-0.25, 0, 0],
      [1.15, 0, 0],
      [0.85, 0, 0],
      [0.45, 0, 0],
    ]),
    makeQuatTrack('shinL', jT, [
      [-1.05, 0, 0],
      [-0.22, 0, 0],
      [-1.55, 0, 0],
      [-1.1, 0, 0],
      [-0.38, 0, 0],
    ]),
    makeQuatTrack('footL', jT, [
      [0.2, 0, 0],
      [-0.45, 0, 0],
      [-0.18, 0, 0],
      [0.08, 0, 0],
      [0.18, 0, 0],
    ]),
    makeQuatTrack('thighR', jT, [
      [0.45, 0, 0],
      [0.65, 0, 0],
      [0.55, 0, 0],
      [0.45, 0, 0],
      [0.25, 0, 0],
    ]),
    makeQuatTrack('shinR', jT, [
      [-0.95, 0, 0],
      [-0.95, 0, 0],
      [-1.25, 0, 0],
      [-0.75, 0, 0],
      [-0.35, 0, 0],
    ]),
    makeQuatTrack('footR', jT, [
      [0.18, 0, 0],
      [-0.35, 0, 0],
      [-0.22, 0, 0],
      [0.05, 0, 0],
      [0.15, 0, 0],
    ]),
    makeQuatTrack('upperArmL', jT, [
      [-0.45, 0, -0.15],
      [1.45, 0, -0.35],
      [1.75, 0, -0.45],
      [1.05, 0, -0.3],
      [0.35, 0, -0.2],
    ]),
    makeQuatTrack('forearmL', jT, [
      [1.1, 0, 0],
      [0.75, 0, 0],
      [0.95, 0, 0],
      [0.85, 0, 0],
      [0.95, 0, 0],
    ]),
    makeQuatTrack('upperArmR', jT, [
      [-0.45, 0, 0.15],
      [1.35, 0, 0.35],
      [1.55, 0, 0.45],
      [0.95, 0, 0.3],
      [0.35, 0, 0.2],
    ]),
    makeQuatTrack('forearmR', jT, [
      [1.1, 0, 0],
      [0.8, 0, 0],
      [1.0, 0, 0],
      [0.85, 0, 0],
      [0.95, 0, 0],
    ]),
  ]);

  // 5. LAND: Knee-flex impact absorption & upright recovery (0.24s)
  const lT = [0, 0.08, 0.24];
  const land = new THREE.AnimationClip('land', 0.24, [
    makePosTrack('hips', lT, [
      [0, 0.78, 0],
      [0, 0.74, 0],
      [0, 0.92, 0],
    ]),
    makeQuatTrack('hips', lT, [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('spine', lT, [
      [-0.22, 0, 0],
      [-0.28, 0, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('chest', lT, [
      [-0.12, 0, 0],
      [-0.16, 0, 0],
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('head', lT, [
      [0.24, 0, 0],
      [0.3, 0, 0],
      [0.16, 0, 0],
    ]),
    makeQuatTrack('thighL', lT, [
      [0.62, 0, 0],
      [0.72, 0, 0],
      [0.35, 0, 0],
    ]),
    makeQuatTrack('shinL', lT, [
      [-1.05, 0, 0],
      [-1.18, 0, 0],
      [-0.42, 0, 0],
    ]),
    makeQuatTrack('footL', lT, [
      [0.32, 0, 0],
      [0.38, 0, 0],
      [0.08, 0, 0],
    ]),
    makeQuatTrack('thighR', lT, [
      [0.52, 0, 0],
      [0.64, 0, 0],
      [0.15, 0, 0],
    ]),
    makeQuatTrack('shinR', lT, [
      [-0.95, 0, 0],
      [-1.08, 0, 0],
      [-0.35, 0, 0],
    ]),
    makeQuatTrack('footR', lT, [
      [0.3, 0, 0],
      [0.35, 0, 0],
      [0.08, 0, 0],
    ]),
    makeQuatTrack('upperArmL', lT, [
      [0.25, 0, -0.32],
      [-0.15, 0, -0.25],
      [-0.35, 0, -0.1],
    ]),
    makeQuatTrack('forearmL', lT, [
      [0.95, 0, 0],
      [1.1, 0, 0],
      [1.2, 0, 0],
    ]),
    makeQuatTrack('upperArmR', lT, [
      [0.25, 0, 0.32],
      [-0.15, 0, 0.25],
      [0.35, 0, 0.1],
    ]),
    makeQuatTrack('forearmR', lT, [
      [0.95, 0, 0],
      [1.1, 0, 0],
      [1.2, 0, 0],
    ]),
  ]);

  // 6. SLIDE: Low athletic forward-leaning crouch-slide (knees deeply bent, <= 0.72m clearance, 0.68s)
  const sT = [0, 0.11, 0.52, 0.68];
  const slide = new THREE.AnimationClip('slide', 0.68, [
    makePosTrack('hips', sT, [
      [0, 0.42, 0],
      [0, 0.34, 0.04],
      [0, 0.36, 0.04],
      [0, 0.84, 0],
    ]),
    makeQuatTrack('hips', sT, [
      [-0.14, 0.14, 0],
      [-0.18, 0.18, 0],
      [-0.15, 0.14, 0],
      [0, 0.06, 0],
    ]),
    makeQuatTrack('spine', sT, [
      [-0.24, -0.08, 0],
      [-0.32, -0.1, 0],
      [-0.28, -0.08, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('chest', sT, [
      [-0.18, -0.06, 0],
      [-0.24, -0.08, 0],
      [-0.2, -0.06, 0],
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('head', sT, [
      [0.48, 0, 0],
      [0.62, 0, 0],
      [0.54, 0, 0],
      [0.16, 0, 0],
    ]),
    // Lead knee bent forward and low
    makeQuatTrack('thighL', sT, [
      [1.18, 0.06, -0.08],
      [1.36, 0.08, -0.1],
      [1.28, 0.06, -0.08],
      [0.45, 0, 0],
    ]),
    makeQuatTrack('shinL', sT, [
      [-1.58, 0, 0],
      [-1.88, 0, 0],
      [-1.76, 0, 0],
      [-0.45, 0, 0],
    ]),
    makeQuatTrack('footL', sT, [
      [0.12, 0, 0],
      [0.18, 0, 0],
      [0.15, 0, 0],
      [0.08, 0, 0],
    ]),
    // Trailing knee tucked behind
    makeQuatTrack('thighR', sT, [
      [0.48, -0.14, 0.14],
      [0.62, -0.18, 0.18],
      [0.56, -0.16, 0.16],
      [0.1, 0, 0],
    ]),
    makeQuatTrack('shinR', sT, [
      [-1.62, 0, 0],
      [-1.92, 0, 0],
      [-1.8, 0, 0],
      [-0.42, 0, 0],
    ]),
    makeQuatTrack('footR', sT, [
      [-0.35, 0, 0],
      [-0.45, 0, 0],
      [-0.4, 0, 0],
      [0.06, 0, 0],
    ]),
    // Arms angled back/out for low balance
    makeQuatTrack('upperArmL', sT, [
      [-0.48, 0, -0.28],
      [-0.65, 0, -0.36],
      [-0.56, 0, -0.32],
      [-0.25, 0, -0.1],
    ]),
    makeQuatTrack('forearmL', sT, [
      [0.75, 0, 0],
      [0.68, 0, 0],
      [0.72, 0, 0],
      [1.1, 0, 0],
    ]),
    makeQuatTrack('upperArmR', sT, [
      [-0.38, 0, 0.28],
      [-0.55, 0, 0.36],
      [-0.48, 0, 0.32],
      [0.25, 0, 0.1],
    ]),
    makeQuatTrack('forearmR', sT, [
      [0.85, 0, 0],
      [0.75, 0, 0],
      [0.8, 0, 0],
      [1.1, 0, 0],
    ]),
  ]);

  // 7. SIT: Natural seated pose on bench/ledge (hips and knees bent ~90 deg, breathing)
  const sitT = [0, 1.5, 3.0];
  const sit = new THREE.AnimationClip('sit', 3.0, [
    makePosTrack('hips', sitT, [
      [0, 0.52, 0.04],
      [0, 0.515, 0.04],
      [0, 0.52, 0.04],
    ]),
    makeQuatTrack('hips', sitT, [
      [0.06, 0, 0],
      [0.06, 0, 0],
      [0.06, 0, 0],
    ]),
    makeQuatTrack('spine', sitT, [
      [-0.08, 0, 0],
      [-0.1, 0, 0],
      [-0.08, 0, 0],
    ]),
    makeQuatTrack('chest', sitT, [
      [0.02, 0, 0],
      [0.05, 0.04, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('head', sitT, [
      [0.04, 0.05, 0],
      [0.06, -0.08, 0],
      [0.04, 0.05, 0],
    ]),
    makeQuatTrack('thighL', sitT, [
      [1.48, 0.08, -0.04],
      [1.48, 0.08, -0.04],
      [1.48, 0.08, -0.04],
    ]),
    makeQuatTrack('shinL', sitT, [
      [-1.52, 0, 0],
      [-1.52, 0, 0],
      [-1.52, 0, 0],
    ]),
    makeQuatTrack('thighR', sitT, [
      [1.48, -0.08, 0.04],
      [1.48, -0.08, 0.04],
      [1.48, -0.08, 0.04],
    ]),
    makeQuatTrack('shinR', sitT, [
      [-1.52, 0, 0],
      [-1.52, 0, 0],
      [-1.52, 0, 0],
    ]),
    makeQuatTrack('upperArmL', sitT, [
      [0.42, 0, -0.14],
      [0.44, 0, -0.14],
      [0.42, 0, -0.14],
    ]),
    makeQuatTrack('forearmL', sitT, [
      [0.95, 0, 0],
      [0.92, 0, 0],
      [0.95, 0, 0],
    ]),
    makeQuatTrack('upperArmR', sitT, [
      [0.42, 0, 0.14],
      [0.44, 0, 0.14],
      [0.42, 0, 0.14],
    ]),
    makeQuatTrack('forearmR', sitT, [
      [0.95, 0, 0],
      [0.92, 0, 0],
      [0.95, 0, 0],
    ]),
  ]);

  // 8. STAND: Smooth rise from sitting -> standing posture (0.52s)
  const stT = [0, 0.22, 0.52];
  const stand = new THREE.AnimationClip('stand', 0.52, [
    makePosTrack('hips', stT, [
      [0, 0.52, 0.04],
      [0, 0.72, -0.04],
      [0, 0.96, 0],
    ]),
    makeQuatTrack('hips', stT, [
      [0.06, 0, 0],
      [-0.08, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('spine', stT, [
      [-0.1, 0, 0],
      [-0.25, 0, 0],
      [-0.03, 0, 0],
    ]),
    makeQuatTrack('chest', stT, [
      [0.02, 0, 0],
      [-0.08, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('head', stT, [
      [0.04, 0, 0],
      [0.18, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('thighL', stT, [
      [1.48, 0, 0],
      [0.75, 0, 0],
      [0.02, 0, 0],
    ]),
    makeQuatTrack('shinL', stT, [
      [-1.52, 0, 0],
      [-0.85, 0, 0],
      [-0.06, 0, 0],
    ]),
    makeQuatTrack('thighR', stT, [
      [1.48, 0, 0],
      [0.75, 0, 0],
      [-0.02, 0, 0],
    ]),
    makeQuatTrack('shinR', stT, [
      [-1.52, 0, 0],
      [-0.85, 0, 0],
      [-0.06, 0, 0],
    ]),
    makeQuatTrack('upperArmL', stT, [
      [0.42, 0, -0.14],
      [0.55, 0, -0.18],
      [0.02, 0, -0.09],
    ]),
    makeQuatTrack('forearmL', stT, [
      [0.95, 0, 0],
      [0.65, 0, 0],
      [0.28, 0, 0],
    ]),
    makeQuatTrack('upperArmR', stT, [
      [0.42, 0, 0.14],
      [0.55, 0, 0.18],
      [-0.02, 0, 0.09],
    ]),
    makeQuatTrack('forearmR', stT, [
      [0.95, 0, 0],
      [0.65, 0, 0],
      [0.28, 0, 0],
    ]),
  ]);

  // 9 & 10. TURN LEFT / TURN RIGHT: Natural athletic shoulder-lead lean & pivot (0.32s)
  const makeTurnClip = (name: string, sign: -1 | 1) =>
    new THREE.AnimationClip(name, 0.32, [
      makePosTrack('hips', [0, 0.16, 0.32], [
        [0, 0.92, 0],
        [0, 0.85, 0],
        [0, 0.92, 0],
      ]),
      makeQuatTrack('hips', [0, 0.16, 0.32], [
        [0, sign * 0.25, sign * 0.12],
        [0, sign * 0.45, sign * 0.2],
        [0, 0, 0],
      ]),
      makeQuatTrack('spine', [0, 0.16, 0.32], [
        [-0.14, sign * 0.1, 0],
        [-0.18, sign * 0.18, sign * 0.06],
        [-0.14, 0, 0],
      ]),
      makeQuatTrack('chest', [0, 0.16, 0.32], [
        [-0.12, sign * 0.2, sign * 0.08],
        [-0.16, sign * 0.35, sign * 0.14],
        [-0.1, 0, 0],
      ]),
      makeQuatTrack('head', [0, 0.16, 0.32], [
        [0.18, sign * 0.25, 0],
        [0.2, sign * 0.42, 0],
        [0.16, 0, 0],
      ]),
      makeQuatTrack('upperArmL', [0, 0.16, 0.32], [
        [0.4, 0, -0.25],
        [0.65, 0, -0.35],
        [0, 0, -0.08],
      ]),
      makeQuatTrack('forearmL', [0, 0.16, 0.32], [
        [1.2, 0, 0],
        [1.35, 0, 0],
        [1.15, 0, 0],
      ]),
      makeQuatTrack('upperArmR', [0, 0.16, 0.32], [
        [-0.3, 0, 0.25],
        [-0.45, 0, 0.35],
        [0, 0, 0.08],
      ]),
      makeQuatTrack('forearmR', [0, 0.16, 0.32], [
        [1.2, 0, 0],
        [1.35, 0, 0],
        [1.15, 0, 0],
      ]),
      makeQuatTrack('thighL', [0, 0.16, 0.32], [
        [0.5, 0, 0],
        [0.75, 0, 0],
        [0.2, 0, 0],
      ]),
      makeQuatTrack('shinL', [0, 0.16, 0.32], [
        [-0.6, 0, 0],
        [-0.95, 0, 0],
        [-0.3, 0, 0],
      ]),
      makeQuatTrack('thighR', [0, 0.16, 0.32], [
        [-0.2, 0, 0],
        [-0.35, 0, 0],
        [0.15, 0, 0],
      ]),
      makeQuatTrack('shinR', [0, 0.16, 0.32], [
        [-0.45, 0, 0],
        [-0.65, 0, 0],
        [-0.25, 0, 0],
      ]),
    ]);

  const turnLeft = makeTurnClip('turnLeft', 1);
  const turnRight = makeTurnClip('turnRight', -1);

  // 11. STUMBLE: Forward trip & balance recovery (0.48s)
  const sbT = [0, 0.14, 0.32, 0.48];
  const stumble = new THREE.AnimationClip('stumble', 0.48, [
    makePosTrack('hips', sbT, [
      [0, 0.88, 0],
      [0, 0.74, -0.08],
      [0, 0.84, 0],
      [0, 0.92, 0],
    ]),
    makeQuatTrack('hips', sbT, [
      [0, 0.1, 0],
      [-0.12, 0.16, 0.08],
      [0, -0.08, -0.05],
      [0, 0, 0],
    ]),
    makeQuatTrack('spine', sbT, [
      [-0.25, 0.1, 0],
      [-0.55, 0.18, 0],
      [-0.3, -0.1, 0],
      [-0.14, 0, 0],
    ]),
    makeQuatTrack('chest', sbT, [
      [-0.14, 0.08, 0],
      [-0.28, 0.12, 0],
      [-0.15, -0.06, 0],
      [-0.1, 0, 0],
    ]),
    makeQuatTrack('head', sbT, [
      [0.2, 0, 0],
      [0.45, -0.15, 0],
      [0.24, 0.08, 0],
      [0.18, 0, 0],
    ]),
    makeQuatTrack('upperArmL', sbT, [
      [0.65, 0, -0.45],
      [1.45, 0, -0.75],
      [0.85, 0, -0.35],
      [0.2, 0, -0.1],
    ]),
    makeQuatTrack('forearmL', sbT, [
      [0.65, 0, 0],
      [0.45, 0, 0],
      [0.85, 0, 0],
      [1.15, 0, 0],
    ]),
    makeQuatTrack('upperArmR', sbT, [
      [0.45, 0, 0.45],
      [1.25, 0, 0.75],
      [0.45, 0, 0.35],
      [-0.2, 0, 0.1],
    ]),
    makeQuatTrack('forearmR', sbT, [
      [0.65, 0, 0],
      [0.45, 0, 0],
      [0.85, 0, 0],
      [1.15, 0, 0],
    ]),
    makeQuatTrack('thighL', sbT, [
      [0.85, 0, 0],
      [1.15, 0, 0],
      [0.45, 0, 0],
      [0.25, 0, 0],
    ]),
    makeQuatTrack('shinL', sbT, [
      [-0.9, 0, 0],
      [-1.25, 0, 0],
      [-0.55, 0, 0],
      [-0.25, 0, 0],
    ]),
    makeQuatTrack('thighR', sbT, [
      [-0.45, 0, 0],
      [-0.2, 0, 0],
      [0.35, 0, 0],
      [-0.1, 0, 0],
    ]),
    makeQuatTrack('shinR', sbT, [
      [-0.45, 0, 0],
      [-0.75, 0, 0],
      [-0.55, 0, 0],
      [-0.3, 0, 0],
    ]),
  ]);

  // 12. FALL / DEATH: Knockback collapse to ground (0.75s)
  const fT = [0, 0.18, 0.45, 0.75];
  const fall = new THREE.AnimationClip('fall', 0.75, [
    makePosTrack('hips', fT, [
      [0, 0.92, 0],
      [0, 0.65, 0.18],
      [0, 0.25, 0.45],
      [0, 0.16, 0.62],
    ]),
    makeQuatTrack('hips', fT, [
      [0.15, 0, 0],
      [0.65, 0.12, 0.08],
      [1.25, 0.18, 0.12],
      [1.48, 0.2, 0.15],
    ]),
    makeQuatTrack('spine', fT, [
      [0.1, 0, 0],
      [0.25, 0, 0],
      [0.15, 0, 0],
      [0.05, 0, 0],
    ]),
    makeQuatTrack('chest', fT, [
      [0.08, 0, 0],
      [0.18, 0.06, 0],
      [0.1, 0.08, 0],
      [0.02, 0.08, 0],
    ]),
    makeQuatTrack('head', fT, [
      [-0.15, 0, 0],
      [-0.25, 0.15, 0],
      [-0.12, 0.2, 0],
      [0.08, 0.22, 0],
    ]),
    makeQuatTrack('upperArmL', fT, [
      [0.85, 0, -0.55],
      [1.35, 0, -0.85],
      [0.65, 0, -0.7],
      [0.25, 0, -0.65],
    ]),
    makeQuatTrack('forearmL', fT, [
      [0.55, 0, 0],
      [0.35, 0, 0],
      [0.45, 0, 0],
      [0.3, 0, 0],
    ]),
    makeQuatTrack('upperArmR', fT, [
      [0.75, 0, 0.55],
      [1.25, 0, 0.85],
      [0.55, 0, 0.7],
      [0.18, 0, 0.65],
    ]),
    makeQuatTrack('forearmR', fT, [
      [0.55, 0, 0],
      [0.35, 0, 0],
      [0.45, 0, 0],
      [0.3, 0, 0],
    ]),
    makeQuatTrack('thighL', fT, [
      [0.25, 0, -0.1],
      [0.45, 0, -0.15],
      [0.18, 0, -0.12],
      [0.08, 0, -0.12],
    ]),
    makeQuatTrack('shinL', fT, [
      [-0.45, 0, 0],
      [-0.75, 0, 0],
      [-0.35, 0, 0],
      [-0.15, 0, 0],
    ]),
    makeQuatTrack('thighR', fT, [
      [-0.15, 0, 0.12],
      [0.25, 0, 0.18],
      [0.12, 0, 0.14],
      [0.05, 0, 0.14],
    ]),
    makeQuatTrack('shinR', fT, [
      [-0.35, 0, 0],
      [-0.55, 0, 0],
      [-0.25, 0, 0],
      [-0.12, 0, 0],
    ]),
  ]);

  return {
    idle,
    walk,
    run,
    jump,
    land,
    slide,
    sit,
    stand,
    turnLeft,
    turnRight,
    stumble,
    fall,
  };
}

export function buildBaseHumanClips(): Record<CharacterAnimState, THREE.AnimationClip> {
  return buildAnimationClips();
}

export function createHumanCharacter(
  mats: MaterialLibrary,
  geos: GeometryPool
): HumanCharacterRig {
  const root = new THREE.Group();

  // Grounded contact shadow
  const shadowGeo = geos.track(new THREE.PlaneGeometry(1.36, 1.36));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Build 20-bone hierarchy matching bind pose positions
  const bones: Record<string, THREE.Bone> = {};
  const boneList: THREE.Bone[] = [];
  for (const name of BONE_NAMES) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
    boneList.push(b);
  }

  // Bone rest positions (human 1.80m athletic proportions)
  bones.root.position.set(0, 0, 0);
  bones.hips.position.set(0, 0.96, 0);
  bones.spine.position.set(0, 0.12, 0);
  bones.chest.position.set(0, 0.22, 0);
  bones.neck.position.set(0, 0.25, 0);
  bones.head.position.set(0, 0.11, 0);

  bones.shoulderL.position.set(-0.13, 0.2, 0);
  bones.upperArmL.position.set(-0.09, -0.02, 0);
  bones.forearmL.position.set(0, -0.28, 0);
  bones.handL.position.set(0, -0.25, 0);

  bones.shoulderR.position.set(0.13, 0.2, 0);
  bones.upperArmR.position.set(0.09, -0.02, 0);
  bones.forearmR.position.set(0, -0.28, 0);
  bones.handR.position.set(0, -0.25, 0);

  bones.thighL.position.set(-0.105, -0.04, 0);
  bones.shinL.position.set(0, -0.43, 0);
  bones.footL.position.set(0, -0.42, 0);

  bones.thighR.position.set(0.105, -0.04, 0);
  bones.shinR.position.set(0, -0.43, 0);
  bones.footR.position.set(0, -0.42, 0);

  // Wire parenting
  bones.root.add(bones.hips);
  bones.hips.add(bones.spine, bones.thighL, bones.thighR);
  bones.spine.add(bones.chest);
  bones.chest.add(bones.neck, bones.shoulderL, bones.shoulderR);
  bones.neck.add(bones.head);

  bones.shoulderL.add(bones.upperArmL);
  bones.upperArmL.add(bones.forearmL);
  bones.forearmL.add(bones.handL);

  bones.shoulderR.add(bones.upperArmR);
  bones.upperArmR.add(bones.forearmR);
  bones.forearmR.add(bones.handR);

  bones.thighL.add(bones.shinL);
  bones.shinL.add(bones.footL);

  bones.thighR.add(bones.shinR);
  bones.shinR.add(bones.footR);

  const characterGroup = new THREE.Group();
  root.add(characterGroup);
  characterGroup.add(bones.root);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);

  // Attach all SkinnedMeshes to `characterGroup` sharing the single `skeleton`
  const attachSkinnedMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow = true
  ) => {
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.castShadow = castShadow;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.bind(skeleton, new THREE.Matrix4());
    characterGroup.add(sm);
    return sm;
  };

  // 1. Crew-Neck Pale Heather-Grey T-Shirt Torso & Skin Neckline
  const torsoGeo = buildSkinnedTube(
    [
      { y: 0.91, rx: 0.16, rz: 0.118, bones: [BONE_IDX.hips, BONE_IDX.spine], weights: [1, 0] },
      { y: 1.0, rx: 0.166, rz: 0.124, bones: [BONE_IDX.hips, BONE_IDX.spine], weights: [0.85, 0.15] },
      { y: 1.11, rx: 0.156, rz: 0.118, bones: [BONE_IDX.hips, BONE_IDX.spine], weights: [0.35, 0.65] },
      { y: 1.22, rx: 0.168, rz: 0.125, bones: [BONE_IDX.spine, BONE_IDX.chest], weights: [0.6, 0.4] },
      { y: 1.35, rx: 0.194, rz: 0.132, bones: [BONE_IDX.spine, BONE_IDX.chest], weights: [0.15, 0.85] },
      { y: 1.48, rx: 0.212, rz: 0.13, bones: [BONE_IDX.chest, BONE_IDX.neck], weights: [0.95, 0.05] },
      { y: 1.545, rx: 0.105, rz: 0.088, bones: [BONE_IDX.chest, BONE_IDX.neck], weights: [0.65, 0.35] },
    ],
    18,
    geos
  );
  attachSkinnedMesh(torsoGeo, mats.shirt);

  // T-shirt left chest pocket (distinct detail from Nathan screenshot)
  const pocketGeo = bindRigidGeometryToBone(
    new THREE.BoxGeometry(0.068, 0.082, 0.012).translate(0.088, 0.08, -0.132),
    BONE_IDX.chest,
    boneList[BONE_IDX.chest].matrixWorld,
    geos
  );
  attachSkinnedMesh(pocketGeo, mats.tunic, false);

  // Crew-neck ribbed collar ring
  const collarGeo = bindRigidGeometryToBone(
    new THREE.TorusGeometry(0.086, 0.014, 8, 18)
      .rotateX(Math.PI / 2)
      .translate(0, 0.245, -0.005),
    BONE_IDX.chest,
    boneList[BONE_IDX.chest].matrixWorld,
    geos
  );
  attachSkinnedMesh(collarGeo, mats.tunic, false);

  // Natural bare neck skin rising smoothly into jawline
  const neckSkinGeo = buildSkinnedTube(
    [
      { y: 1.53, rx: 0.068, rz: 0.068, bones: [BONE_IDX.chest, BONE_IDX.neck], weights: [0.4, 0.6] },
      { y: 1.6, rx: 0.062, rz: 0.064, bones: [BONE_IDX.neck, BONE_IDX.head], weights: [0.7, 0.3] },
      { y: 1.69, rx: 0.058, rz: 0.062, bones: [BONE_IDX.neck, BONE_IDX.head], weights: [0.25, 0.75] },
    ],
    14,
    geos
  );
  attachSkinnedMesh(neckSkinGeo, mats.skinShade, false);

  // Denim Waistband + Dark Leather Belt + Brushed Silver Buckle
  const waistDenimGeo = buildSkinnedTube(
    [
      { y: 0.86, rx: 0.17, rz: 0.126, bones: [BONE_IDX.hips, BONE_IDX.spine], weights: [1, 0] },
      { y: 0.93, rx: 0.168, rz: 0.124, bones: [BONE_IDX.hips, BONE_IDX.spine], weights: [0.95, 0.05] },
    ],
    16,
    geos
  );
  attachSkinnedMesh(waistDenimGeo, mats.pants);

  const beltGeo = bindRigidGeometryToBone(
    new THREE.CylinderGeometry(0.176, 0.174, 0.042, 16)
      .scale(1.02, 1, 0.76)
      .translate(0, -0.02, 0),
    BONE_IDX.hips,
    boneList[BONE_IDX.hips].matrixWorld,
    geos
  );
  attachSkinnedMesh(beltGeo, mats.leather, false);

  const buckleGeo = bindRigidGeometryToBone(
    new THREE.BoxGeometry(0.062, 0.046, 0.022).translate(0, -0.02, -0.136),
    BONE_IDX.hips,
    boneList[BONE_IDX.hips].matrixWorld,
    geos
  );
  attachSkinnedMesh(buckleGeo, mats.silverWatch, false);

  // 2. Anatomical Left & Right Arms (Grey T-shirt short sleeve -> bare forearm -> hand + silver watch on left wrist)
  const buildSkinnedArm = (side: -1 | 1) => {
    const shIdx = side === -1 ? BONE_IDX.shoulderL : BONE_IDX.shoulderR;
    const uaIdx = side === -1 ? BONE_IDX.upperArmL : BONE_IDX.upperArmR;
    const faIdx = side === -1 ? BONE_IDX.forearmL : BONE_IDX.forearmR;
    const haIdx = side === -1 ? BONE_IDX.handL : BONE_IDX.handR;
    const ax = side * 0.22;

    // Short T-shirt sleeve ending mid-bicep
    const sleeveGeo = buildSkinnedTube(
      [
        { y: 1.54, rx: 0.066, rz: 0.066, xOffset: ax, bones: [shIdx, uaIdx], weights: [0.5, 0.5] },
        { y: 1.45, rx: 0.071, rz: 0.069, xOffset: ax, bones: [shIdx, uaIdx], weights: [0.15, 0.85] },
        { y: 1.35, rx: 0.067, rz: 0.065, xOffset: ax, bones: [uaIdx, faIdx], weights: [0.95, 0.05] },
      ],
      14,
      geos
    );
    attachSkinnedMesh(sleeveGeo, mats.shirt);

    // Continuous bare arm (bicep -> elbow -> forearm -> wrist)
    const armSkinGeo = buildSkinnedTube(
      [
        { y: 1.38, rx: 0.054, rz: 0.054, xOffset: ax, bones: [uaIdx, faIdx], weights: [1, 0] },
        { y: 1.28, rx: 0.053, rz: 0.052, xOffset: ax, bones: [uaIdx, faIdx], weights: [0.9, 0.1] },
        { y: 1.19, rx: 0.045, rz: 0.045, xOffset: ax, bones: [uaIdx, faIdx], weights: [0.5, 0.5] },
        { y: 1.09, rx: 0.048, rz: 0.046, xOffset: ax, bones: [uaIdx, faIdx], weights: [0.1, 0.9] },
        { y: 0.98, rx: 0.034, rz: 0.032, xOffset: ax, bones: [faIdx, haIdx], weights: [0.75, 0.25] },
        { y: 0.92, rx: 0.03, rz: 0.023, xOffset: ax, bones: [faIdx, haIdx], weights: [0.15, 0.85] },
      ],
      14,
      geos
    );
    attachSkinnedMesh(armSkinGeo, mats.skin);

    // Silver wristwatch on LEFT wrist (character faces -Z, so left arm is side === -1)
    if (side === -1) {
      const watchStrapGeo = bindRigidGeometryToBone(
        new THREE.CylinderGeometry(0.037, 0.036, 0.024, 14).translate(0, -0.215, 0),
        faIdx,
        boneList[faIdx].matrixWorld,
        geos
      );
      const watchDialGeo = bindRigidGeometryToBone(
        new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12)
          .rotateZ(Math.PI / 2)
          .translate(-0.035, -0.215, -0.005),
        faIdx,
        boneList[faIdx].matrixWorld,
        geos
      );
      attachSkinnedMesh(watchStrapGeo, mats.silverWatch, false);
      attachSkinnedMesh(watchDialGeo, mats.silverWatch, false);
    }

    // Sculpted palm & fingers
    const handGeo = bindRigidGeometryToBone(
      new THREE.BoxGeometry(0.046, 0.095, 0.056).translate(0, -0.045, -0.004),
      haIdx,
      boneList[haIdx].matrixWorld,
      geos
    );
    const thumbGeo = bindRigidGeometryToBone(
      new THREE.BoxGeometry(0.02, 0.046, 0.022).translate(-side * 0.018, -0.026, -0.032),
      haIdx,
      boneList[haIdx].matrixWorld,
      geos
    );
    attachSkinnedMesh(handGeo, mats.skin);
    attachSkinnedMesh(thumbGeo, mats.skin, false);
  };
  buildSkinnedArm(-1);
  buildSkinnedArm(1);

  // 3. Blue Denim Jeans + Black Sneakers with White Stripes
  const buildSkinnedLeg = (side: -1 | 1) => {
    const thIdx = side === -1 ? BONE_IDX.thighL : BONE_IDX.thighR;
    const shIdx = side === -1 ? BONE_IDX.shinL : BONE_IDX.shinR;
    const ftIdx = side === -1 ? BONE_IDX.footL : BONE_IDX.footR;
    const lx = side * 0.102;

    const legGeo = buildSkinnedTube(
      [
        { y: 0.92, rx: 0.094, rz: 0.094, xOffset: lx, bones: [BONE_IDX.hips, thIdx], weights: [0.55, 0.45] },
        { y: 0.81, rx: 0.092, rz: 0.091, xOffset: lx, bones: [BONE_IDX.hips, thIdx], weights: [0.1, 0.9] },
        { y: 0.66, rx: 0.08, rz: 0.08, xOffset: lx, bones: [thIdx, shIdx], weights: [0.9, 0.1] },
        { y: 0.5, rx: 0.069, rz: 0.069, xOffset: lx, bones: [thIdx, shIdx], weights: [0.5, 0.5] },
        { y: 0.36, rx: 0.073, rz: 0.074, xOffset: lx, zOffset: 0.008, bones: [thIdx, shIdx], weights: [0.08, 0.92] },
        { y: 0.19, rx: 0.062, rz: 0.063, xOffset: lx, bones: [shIdx, ftIdx], weights: [0.85, 0.15] },
        { y: 0.09, rx: 0.061, rz: 0.063, xOffset: lx, bones: [shIdx, ftIdx], weights: [0.35, 0.65] },
      ],
      16,
      geos
    );
    attachSkinnedMesh(legGeo, mats.pants);

    // Multi-part Black Athletic Sneaker with White Side Stripes & Midsole
    const sneakerBody = bindRigidGeometryToBone(
      new THREE.BoxGeometry(0.104, 0.072, 0.21).translate(0, -0.022, -0.04),
      ftIdx,
      boneList[ftIdx].matrixWorld,
      geos
    );
    const sneakerToe = bindRigidGeometryToBone(
      new THREE.SphereGeometry(0.053, 12, 8)
        .scale(0.98, 0.66, 1.18)
        .translate(0, -0.032, -0.14),
      ftIdx,
      boneList[ftIdx].matrixWorld,
      geos
    );
    const sneakerMidsole = bindRigidGeometryToBone(
      new THREE.BoxGeometry(0.11, 0.018, 0.246).translate(0, -0.052, -0.054),
      ftIdx,
      boneList[ftIdx].matrixWorld,
      geos
    );
    const sneakerOutsole = bindRigidGeometryToBone(
      new THREE.BoxGeometry(0.112, 0.014, 0.248).translate(0, -0.063, -0.054),
      ftIdx,
      boneList[ftIdx].matrixWorld,
      geos
    );
    attachSkinnedMesh(sneakerBody, mats.sneakerUpper);
    attachSkinnedMesh(sneakerToe, mats.bootRubber);
    attachSkinnedMesh(sneakerMidsole, mats.sneakerSole, false);
    attachSkinnedMesh(sneakerOutsole, mats.bootRubber, false);
  };
  buildSkinnedLeg(-1);
  buildSkinnedLeg(1);

  // 4. Sculpted Realistic Male Face, Short Brown Hair & Trimmed Beard (Nathan reference)
  const headGroup = new THREE.Group();
  bones.head.add(headGroup);

  const cranium = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.128, 18, 16)),
    mats.skin
  );
  cranium.scale.set(0.88, 1.08, 0.98);
  cranium.position.y = 0.115;
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.102, 14, 12)),
    mats.skin
  );
  jaw.scale.set(0.82, 0.86, 0.9);
  jaw.position.set(0, 0.045, -0.02);
  headGroup.add(jaw);

  // Short neatly trimmed beard & goatee/mustache wrapping the lower jaw & chin
  const beardJaw = new THREE.Mesh(
    geos.track(
      new THREE.SphereGeometry(0.104, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)
    ),
    mats.beard
  );
  beardJaw.scale.set(0.83, 0.84, 0.91);
  beardJaw.position.set(0, 0.042, -0.022);
  headGroup.add(beardJaw);

  const mustache = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.056, 0.014, 0.02)),
    mats.beard
  );
  mustache.position.set(0, 0.056, -0.109);
  headGroup.add(mustache);

  const nose = new THREE.Mesh(
    geos.track(new THREE.ConeGeometry(0.018, 0.056, 8)),
    mats.skinShade
  );
  nose.rotation.x = -Math.PI / 2.45;
  nose.position.set(0, 0.095, -0.126);
  headGroup.add(nose);

  const earGeo = geos.track(new THREE.SphereGeometry(0.028, 8, 8));
  earGeo.scale(0.42, 1.0, 0.72);
  const earL = new THREE.Mesh(earGeo, mats.skinShade);
  earL.position.set(-0.115, 0.102, 0.01);
  const earR = new THREE.Mesh(earGeo, mats.skinShade);
  earR.position.set(0.115, 0.102, 0.01);
  headGroup.add(earL, earR);

  const scleraGeo = geos.track(new THREE.SphereGeometry(0.017, 10, 8));
  const irisGeo = geos.track(new THREE.SphereGeometry(0.01, 10, 8));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(scleraGeo, mats.eyeWhite);
    eye.position.set(side * 0.04, 0.122, -0.108);
    const iris = new THREE.Mesh(irisGeo, mats.eyeIris);
    iris.position.set(side * 0.04, 0.122, -0.119);
    const brow = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.038, 0.012, 0.015)),
      mats.hair
    );
    brow.position.set(side * 0.04, 0.146, -0.112);
    brow.rotation.z = side * 0.05;
    headGroup.add(eye, iris, brow);
  }

  // Short neatly styled chestnut-brown hair (crown, back, side-swept top & sideburns)
  const hairCrown = new THREE.Mesh(
    geos.track(
      new THREE.SphereGeometry(
        0.132,
        16,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.56
      )
    ),
    mats.hair
  );
  hairCrown.scale.set(0.9, 1.02, 0.99);
  hairCrown.position.set(0, 0.13, 0.008);
  hairCrown.rotation.x = 0.2;
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  const hairTop = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.088, 12, 10)),
    mats.hair
  );
  hairTop.scale.set(0.96, 0.54, 1.12);
  hairTop.position.set(-0.008, 0.215, -0.025);
  hairTop.rotation.z = 0.08;
  headGroup.add(hairTop);

  for (const side of [-1, 1]) {
    const sideburn = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.018, 0.055, 0.028)),
      mats.hair
    );
    sideburn.position.set(side * 0.104, 0.105, -0.012);
    headGroup.add(sideburn);
  }

  // Keep empty scarf groups on rig interface for structural compatibility (no explorer scarf!)
  const scarfUpper = new THREE.Group();
  const scarfTip = new THREE.Group();

  // Power-up Auras on root
  const shieldAura = new THREE.Mesh(
    geos.track(new THREE.IcosahedronGeometry(1.18, 1)),
    mats.shieldCrystal.clone()
  );
  (shieldAura.material as THREE.MeshPhysicalMaterial).opacity = 0.28;
  (shieldAura.material as THREE.MeshPhysicalMaterial).depthWrite = false;
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  root.add(shieldAura);

  const magnetRing = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.95, 0.045, 8, 28)),
    mats.magnetRed
  );
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.position.y = 0.95;
  magnetRing.visible = false;
  root.add(magnetRing);

  const boostAura = new THREE.Group();
  const wingGeo = geos.track(new THREE.ConeGeometry(0.16, 0.95, 6));
  wingGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const streak = new THREE.Mesh(wingGeo, mats.flameCore);
    streak.position.set((i - 1) * 0.36, 0.9 + (i % 2) * 0.25, 0.65);
    boostAura.add(streak);
  }
  boostAura.visible = false;
  root.add(boostAura);

  // AnimationMixer + Clips + Smooth Blending State Machine
  const mixer = new THREE.AnimationMixer(bones.root);
  const clips = buildAnimationClips();
  const actions = {} as Record<CharacterAnimState, THREE.AnimationAction>;

  (Object.keys(clips) as CharacterAnimState[]).forEach((key) => {
    const action = mixer.clipAction(clips[key]);
    const isOneShot =
      key === 'jump' ||
      key === 'land' ||
      key === 'slide' ||
      key === 'stand' ||
      key === 'turnLeft' ||
      key === 'turnRight' ||
      key === 'stumble' ||
      key === 'fall';
    if (isOneShot) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[key] = action;
  });

  let currentState: CharacterAnimState = 'idle';
  let activeAction = actions.idle;
  activeAction.play();

  const transitionTo = (
    next: CharacterAnimState,
    fadeSec = 0.14,
    forceRestart = false
  ) => {
    if (next === currentState && !forceRestart) return;
    const prevAction = activeAction;
    const nextAction = actions[next];
    if (!nextAction) return;

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    if (next !== 'run' && next !== 'walk') {
      nextAction.setEffectiveTimeScale(1);
    }
    nextAction.play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    currentState = next;
    activeAction = nextAction;
  };

  // Automatically blend finished one-shots back smoothly!
  mixer.addEventListener('finished', (e) => {
    const finishedClip = e.action.getClip().name as CharacterAnimState;
    if (
      finishedClip === 'land' ||
      finishedClip === 'turnLeft' ||
      finishedClip === 'turnRight' ||
      finishedClip === 'stumble' ||
      finishedClip === 'slide'
    ) {
      if (currentState === finishedClip) {
        transitionTo('run', 0.14);
      }
    } else if (finishedClip === 'stand') {
      if (currentState === 'stand') {
        transitionTo('walk', 0.22);
      }
    }
  });

  const rig: HumanCharacterRig = {
    root,
    characterGroup,
    skeleton,
    bones,
    mixer,
    actions,
    shieldAura,
    magnetRing,
    boostAura,
    contactShadow,
    scarfUpper,
    scarfTip,
    modelName: 'Nathan (Built-in Rigged Human)',
    isExternalModel: false,
    get currentState() {
      return currentState;
    },
    transitionTo,
    setRunSpeedScale: (speed: number) => {
      actions.run.setEffectiveTimeScale(
        THREE.MathUtils.clamp(speed / 12.8, 0.95, 2.15)
      );
    },
    setWalkSpeedScale: (speed: number) => {
      actions.walk.setEffectiveTimeScale(
        THREE.MathUtils.clamp(speed / 1.56, 0.5, 2.0)
      );
    },
    update: (dt: number, _elapsed: number) => {
      mixer.update(dt);
    },
    dispose: () => {
      mixer.stopAllAction();
      (shieldAura.material as THREE.Material).dispose();
      skeleton.dispose();
    },
  };

  return rig;
}
