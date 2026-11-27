import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  buildBaseHumanClips,
  CharacterAnimState,
  HumanCharacterRig,
} from './humanCharacter';
import { MaterialLibrary } from './materials';
import { GeometryPool } from './models';

export interface StoredModelRecord {
  name: string;
  ext: 'glb' | 'gltf' | 'fbx';
  buffer: ArrayBuffer;
}

export interface ExternalLoadResult {
  rig: HumanCharacterRig;
  boneCount: number;
  mappedBones: number;
  embeddedClips: string[];
}

type CanonicalBoneKey =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'shoulderR'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

// Auto-discover any Nathan .glb / .gltf / .fbx dropped into src/assets/models/ (zero 404s when empty)
const WORKSPACE_MODELS = import.meta.glob<string>(
  '../assets/models/*.{glb,gltf,fbx}',
  {
    query: '?url',
    import: 'default',
    eager: true,
  }
);

const DB_NAME = 'jungle_rush_character_db';
const DB_STORE = 'models';
const DB_KEY = 'nathan_model';

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveStoredModelAsset(
  record: StoredModelRecord
): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(record, DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB quota/private mode failures gracefully
  }
}

export async function loadStoredModelAsset(): Promise<StoredModelRecord | null> {
  try {
    const db = await openAssetDb();
    const record = await new Promise<StoredModelRecord | null>(
      (resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(DB_KEY);
        req.onsuccess = () => resolve((req.result as StoredModelRecord) || null);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function clearStoredModelAsset(): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export function getWorkspaceModelAsset(): {
  name: string;
  url: string;
  ext: 'glb' | 'gltf' | 'fbx';
} | null {
  const entries = Object.entries(WORKSPACE_MODELS);
  if (entries.length === 0) return null;
  // Prefer files mentioning "nathan" if multiple exist
  const preferred =
    entries.find(([p]) => /nathan/i.test(p)) || entries[0];
  const [path, url] = preferred;
  const filename = path.split('/').pop() || 'nathan.glb';
  const lower = filename.toLowerCase();
  const ext: 'glb' | 'gltf' | 'fbx' = lower.endsWith('.fbx')
    ? 'fbx'
    : lower.endsWith('.gltf')
      ? 'gltf'
      : 'glb';
  return { name: filename, url, ext };
}

function normalizeBoneName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^mixamorig\d*[:_]?/, '')
    .replace(/^rp_?nathan_?(animated_?\d*_?(walking_?)?)?/i, '')
    .replace(/^bip\d+[_ ]?/i, '')
    .replace(/[^a-z0-9]/g, '');
}

const BONE_PATTERNS: Record<CanonicalBoneKey, RegExp[]> = {
  hips: [/^hips?$/, /^pelvis$/, /^rootmotion$/, /^hip$/],
  spine: [/^spine1?$/, /^spine01$/, /^abdomen$/, /^waist$/],
  chest: [/^spine2$/, /^spine3$/, /^spine02$/, /^spine03$/, /^chest$/, /^upperchest$/, /^thorax$/],
  neck: [/^neck\d*$/],
  head: [/^head$/],
  shoulderL: [/^leftshoulder$/, /^shoulderl$/, /^claviclel$/, /^lclavicle$/, /^lshoulder$/],
  upperArmL: [/^leftarm$/, /^leftupperarm$/, /^upperarml$/, /^arml$/, /^lupperarm$/, /^larm$/],
  forearmL: [/^leftforearm$/, /^leftlowerarm$/, /^forearml$/, /^lowerarml$/, /^llowerarm$/, /^lforearm$/],
  handL: [/^lefthand$/, /^handl$/, /^lhand$/, /^wristl$/],
  shoulderR: [/^rightshoulder$/, /^shoulderr$/, /^clavicler$/, /^rclavicle$/, /^rshoulder$/],
  upperArmR: [/^rightarm$/, /^rightupperarm$/, /^upperarmr$/, /^armr$/, /^rupperarm$/, /^rarm$/],
  forearmR: [/^rightforearm$/, /^rightlowerarm$/, /^forearmr$/, /^lowerarmr$/, /^rlowerarm$/, /^rforearm$/],
  handR: [/^righthand$/, /^handr$/, /^rhand$/, /^wristr$/],
  thighL: [/^leftupleg$/, /^leftthigh$/, /^thighl$/, /^uplegl$/, /^lthigh$/, /^lupperleg$/],
  shinL: [/^leftleg$/, /^leftshin$/, /^leftcalf$/, /^calfl$/, /^shinl$/, /^legl$/, /^lcalf$/, /^lshin$/, /^llowerleg$/],
  footL: [/^leftfoot$/, /^footl$/, /^lfoot$/, /^anklel$/],
  thighR: [/^rightupleg$/, /^rightthigh$/, /^thighr$/, /^uplegr$/, /^rthigh$/, /^rupperleg$/],
  shinR: [/^rightleg$/, /^rightshin$/, /^rightcalf$/, /^calfr$/, /^shinr$/, /^legr$/, /^rcalf$/, /^rshin$/, /^rlowerleg$/],
  footR: [/^rightfoot$/, /^footr$/, /^rfoot$/, /^ankler$/],
};

function mapExternalHumanoidBones(root: THREE.Object3D): {
  allBones: THREE.Bone[];
  mapped: Partial<Record<CanonicalBoneKey, THREE.Bone>>;
} {
  const allBones: THREE.Bone[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      allBones.push(obj as THREE.Bone);
    }
  });

  const mapped: Partial<Record<CanonicalBoneKey, THREE.Bone>> = {};
  const used = new Set<THREE.Bone>();

  for (const key of Object.keys(BONE_PATTERNS) as CanonicalBoneKey[]) {
    const patterns = BONE_PATTERNS[key];
    for (const pat of patterns) {
      const found = allBones.find(
        (b) => !used.has(b) && pat.test(normalizeBoneName(b.name))
      );
      if (found) {
        mapped[key] = found;
        used.add(found);
        break;
      }
    }
  }

  // Fallback for single-spine rigs: reuse spine if chest wasn't matched
  if (!mapped.chest && mapped.spine) {
    mapped.chest = mapped.spine;
  }

  return { allBones, mapped };
}

function getCanonicalDownDir(
  bone: THREE.Bone | undefined,
  childBone: THREE.Bone | undefined,
  expectedWorldDir: THREE.Vector3
): THREE.Quaternion {
  const qAlign = new THREE.Quaternion();
  if (!bone || !childBone) return qAlign;

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  bone.getWorldPosition(p0);
  childBone.getWorldPosition(p1);
  const actualDir = p1.sub(p0);
  if (actualDir.lengthSq() < 1e-6) return qAlign;
  actualDir.normalize();
  qAlign.setFromUnitVectors(actualDir, expectedWorldDir);
  return qAlign;
}

function sanitizeEmbeddedClip(
  clip: THREE.AnimationClip,
  hipsBone: THREE.Bone | undefined
): THREE.AnimationClip {
  const cloned = clip.clone();
  if (!hipsBone) return cloned;
  const hipRestPos = hipsBone.position.clone();
  for (const track of cloned.tracks) {
    if (
      track.name === `${hipsBone.name}.position` &&
      track instanceof THREE.VectorKeyframeTrack
    ) {
      // Keep vertical hip bounce, lock horizontal XZ root-motion in place on the runner track
      const vals = track.values;
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = hipRestPos.x;
        vals[i + 2] = hipRestPos.z;
      }
    }
  }
  return cloned;
}

function retargetClipsToExternalRig(
  modelWrapper: THREE.Object3D,
  mapped: Partial<Record<CanonicalBoneKey, THREE.Bone>>,
  embeddedClips: THREE.AnimationClip[]
): Record<CharacterAnimState, THREE.AnimationClip> {
  modelWrapper.updateMatrixWorld(true);
  const baseClips = buildBaseHumanClips();

  // Compute rest transforms & A/T-pose alignment for every mapped bone
  const restLocalQuat = new Map<CanonicalBoneKey, THREE.Quaternion>();
  const parentWorldQuat = new Map<CanonicalBoneKey, THREE.Quaternion>();
  const parentWorldQuatInv = new Map<CanonicalBoneKey, THREE.Quaternion>();
  const alignQuat = new Map<CanonicalBoneKey, THREE.Quaternion>();

  const DOWN = new THREE.Vector3(0, -1, 0);
  const UP = new THREE.Vector3(0, 1, 0);

  for (const key of Object.keys(mapped) as CanonicalBoneKey[]) {
    const bone = mapped[key];
    if (!bone) continue;
    restLocalQuat.set(key, bone.quaternion.clone());
    const pWorld = new THREE.Quaternion();
    if (bone.parent) {
      bone.parent.getWorldQuaternion(pWorld);
    }
    parentWorldQuat.set(key, pWorld);
    parentWorldQuatInv.set(key, pWorld.clone().invert());
  }

  // Align A-pose / T-pose limbs cleanly to canonical downward/upward bind pose
  alignQuat.set('upperArmL', getCanonicalDownDir(mapped.upperArmL, mapped.forearmL, DOWN));
  alignQuat.set('forearmL', getCanonicalDownDir(mapped.forearmL, mapped.handL, DOWN));
  alignQuat.set('upperArmR', getCanonicalDownDir(mapped.upperArmR, mapped.forearmR, DOWN));
  alignQuat.set('forearmR', getCanonicalDownDir(mapped.forearmR, mapped.handR, DOWN));
  alignQuat.set('thighL', getCanonicalDownDir(mapped.thighL, mapped.shinL, DOWN));
  alignQuat.set('shinL', getCanonicalDownDir(mapped.shinL, mapped.footL, DOWN));
  alignQuat.set('thighR', getCanonicalDownDir(mapped.thighR, mapped.shinR, DOWN));
  alignQuat.set('shinR', getCanonicalDownDir(mapped.shinR, mapped.footR, DOWN));
  alignQuat.set('spine', getCanonicalDownDir(mapped.spine, mapped.chest, UP));
  alignQuat.set('neck', getCanonicalDownDir(mapped.neck, mapped.head, UP));

  const hipsBone = mapped.hips;
  const hipsWorldPos = new THREE.Vector3();
  if (hipsBone) hipsBone.getWorldPosition(hipsWorldPos);
  const hipsHeightRatio = hipsWorldPos.y > 0.2 ? hipsWorldPos.y / 0.96 : 1;
  const hipsRestLocalPos = hipsBone ? hipsBone.position.clone() : new THREE.Vector3();
  const hipsParentScale = new THREE.Vector3(1, 1, 1);
  if (hipsBone?.parent) {
    hipsBone.parent.getWorldScale(hipsParentScale);
  }
  const hipsParentInvQuat =
    parentWorldQuatInv.get('hips') || new THREE.Quaternion();

  const tmpWorldDelta = new THREE.Quaternion();
  const tmpDesiredWorld = new THREE.Quaternion();
  const tmpLocal = new THREE.Quaternion();
  const tmpOffset = new THREE.Vector3();

  const retargeted = {} as Record<CharacterAnimState, THREE.AnimationClip>;

  for (const state of Object.keys(baseClips) as CharacterAnimState[]) {
    // Check if the user's GLB/FBX already embeds an animation for this state (e.g. Nathan Walking)
    const embeddedMatch = embeddedClips.find((clip) => {
      const n = clip.name.toLowerCase();
      if (state === 'walk') return /walk/.test(n);
      if (state === 'run') return /run|sprint|jog/.test(n);
      if (state === 'idle') return /idle|stand_idle|breath/.test(n);
      if (state === 'jump') return /jump/.test(n);
      if (state === 'slide') return /slide|crouch|roll/.test(n);
      if (state === 'sit') return /sit/.test(n);
      if (state === 'fall') return /fall|death|die|knock/.test(n);
      return false;
    });

    if (embeddedMatch && embeddedMatch.tracks.length > 4) {
      const safe = sanitizeEmbeddedClip(embeddedMatch, hipsBone);
      safe.name = state;
      retargeted[state] = safe;
      continue;
    }

    const src = baseClips[state];
    const newTracks: THREE.KeyframeTrack[] = [];

    for (const track of src.tracks) {
      const dotIdx = track.name.indexOf('.');
      if (dotIdx < 0) continue;
      const boneKey = track.name.slice(0, dotIdx) as CanonicalBoneKey;
      const prop = track.name.slice(dotIdx + 1);
      const targetBone = mapped[boneKey];
      if (!targetBone) continue;

      if (
        prop === 'position' &&
        boneKey === 'hips' &&
        track instanceof THREE.VectorKeyframeTrack
      ) {
        const outVals = new Float32Array(track.values.length);
        for (let i = 0; i < track.values.length; i += 3) {
          const dx = track.values[i] * hipsHeightRatio;
          const dy = (track.values[i + 1] - 0.96) * hipsHeightRatio;
          const dz = track.values[i + 2] * hipsHeightRatio;
          tmpOffset.set(dx, dy, dz).applyQuaternion(hipsParentInvQuat);
          outVals[i] =
            hipsRestLocalPos.x +
            tmpOffset.x / Math.max(0.0001, hipsParentScale.x);
          outVals[i + 1] =
            hipsRestLocalPos.y +
            tmpOffset.y / Math.max(0.0001, hipsParentScale.y);
          outVals[i + 2] =
            hipsRestLocalPos.z +
            tmpOffset.z / Math.max(0.0001, hipsParentScale.z);
        }
        newTracks.push(
          new THREE.VectorKeyframeTrack(
            `${targetBone.name}.position`,
            track.times.slice(),
            outVals
          )
        );
      } else if (
        prop === 'quaternion' &&
        track instanceof THREE.QuaternionKeyframeTrack
      ) {
        const qParentInv = parentWorldQuatInv.get(boneKey);
        const qParent = parentWorldQuat.get(boneKey);
        const qRest = restLocalQuat.get(boneKey);
        if (!qParentInv || !qParent || !qRest) continue;
        const qAlign = alignQuat.get(boneKey);

        const outVals = new Float32Array(track.values.length);
        for (let i = 0; i < track.values.length; i += 4) {
          tmpWorldDelta.set(
            track.values[i],
            track.values[i + 1],
            track.values[i + 2],
            track.values[i + 3]
          );
          if (qAlign) {
            tmpDesiredWorld.copy(tmpWorldDelta).multiply(qAlign);
          } else {
            tmpDesiredWorld.copy(tmpWorldDelta);
          }
          tmpLocal
            .copy(qParentInv)
            .multiply(tmpDesiredWorld)
            .multiply(qParent)
            .multiply(qRest)
            .normalize();
          outVals[i] = tmpLocal.x;
          outVals[i + 1] = tmpLocal.y;
          outVals[i + 2] = tmpLocal.z;
          outVals[i + 3] = tmpLocal.w;
        }

        newTracks.push(
          new THREE.QuaternionKeyframeTrack(
            `${targetBone.name}.quaternion`,
            track.times.slice(),
            outVals
          )
        );
      }
    }

    retargeted[state] = new THREE.AnimationClip(state, src.duration, newTracks);
  }

  return retargeted;
}

function buildRigFromLoadedScene(
  loadedObject: THREE.Object3D,
  embeddedClips: THREE.AnimationClip[],
  modelName: string,
  mats: MaterialLibrary,
  geos: GeometryPool
): ExternalLoadResult {
  const root = new THREE.Group();

  const shadowGeo = geos.track(new THREE.PlaneGeometry(1.36, 1.36));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const characterGroup = new THREE.Group();
  root.add(characterGroup);

  const modelWrapper = new THREE.Group();
  modelWrapper.add(loadedObject);
  characterGroup.add(modelWrapper);

  // Ensure bind pose on any SkinnedMesh and configure PBR shadows/textures
  const skeletons: THREE.Skeleton[] = [];
  loadedObject.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const matList = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of matList) {
        if (m && 'envMapIntensity' in m) {
          (m as THREE.MeshStandardMaterial).envMapIntensity = 0.9;
        }
      }
    }
    const sm = child as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) {
      sm.skeleton.pose();
      skeletons.push(sm.skeleton);
    }
  });

  // Scale uniformly to natural human height (1.80m) & center horizontally
  loadedObject.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelWrapper);
  const size = box.getSize(new THREE.Vector3());
  const scaleFactor = size.y > 0.01 ? 1.8 / size.y : 1;
  modelWrapper.scale.setScalar(scaleFactor);
  modelWrapper.updateMatrixWorld(true);

  const { allBones, mapped } = mapExternalHumanoidBones(modelWrapper);

  // Align character forward direction to -Z using left/right shoulder or thigh X order
  const leftRef = mapped.shoulderL || mapped.upperArmL || mapped.thighL;
  const rightRef = mapped.shoulderR || mapped.upperArmR || mapped.thighR;
  if (leftRef && rightRef) {
    const lp = new THREE.Vector3();
    const rp = new THREE.Vector3();
    leftRef.getWorldPosition(lp);
    rightRef.getWorldPosition(rp);
    // Facing -Z means character's LEFT has smaller X than character's RIGHT
    if (lp.x > rp.x) {
      modelWrapper.rotation.y = Math.PI;
      modelWrapper.updateMatrixWorld(true);
    }
  }

  // Re-center X/Z and place feet flush at y = 0.0
  const alignedBox = new THREE.Box3().setFromObject(modelWrapper);
  const alignedCenter = alignedBox.getCenter(new THREE.Vector3());
  modelWrapper.position.x -= alignedCenter.x;
  modelWrapper.position.z -= alignedCenter.z;
  modelWrapper.position.y -= alignedBox.min.y;
  modelWrapper.updateMatrixWorld(true);

  const clips = retargetClipsToExternalRig(modelWrapper, mapped, embeddedClips);

  const mixer = new THREE.AnimationMixer(modelWrapper);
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

  const bonesRecord: Record<string, THREE.Bone> = {};
  for (const [k, b] of Object.entries(mapped)) {
    if (b) bonesRecord[k] = b;
  }

  const rig: HumanCharacterRig = {
    root,
    characterGroup,
    skeleton: skeletons[0] || new THREE.Skeleton(allBones),
    bones: bonesRecord,
    mixer,
    actions,
    shieldAura,
    magnetRing,
    boostAura,
    contactShadow,
    scarfUpper: new THREE.Group(),
    scarfTip: new THREE.Group(),
    modelName,
    isExternalModel: true,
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
    update: (dt: number) => {
      mixer.update(dt);
    },
    dispose: () => {
      mixer.stopAllAction();
      (shieldAura.material as THREE.Material).dispose();
      loadedObject.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const matList = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material];
          for (const m of matList) {
            if (!m) continue;
            const std = m as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.normalMap?.dispose();
            std.roughnessMap?.dispose();
            std.metalnessMap?.dispose();
            std.aoMap?.dispose();
            m.dispose();
          }
        }
      });
      skeletons.forEach((sk) => sk.dispose());
    },
  };

  return {
    rig,
    boneCount: allBones.length,
    mappedBones: Object.keys(mapped).length,
    embeddedClips: embeddedClips.map((c) => c.name),
  };
}

function createGltfLoader(): { loader: GLTFLoader; draco: DRACOLoader } {
  const draco = new DRACOLoader();
  draco.setDecoderPath(
    'https://www.gstatic.com/draco/versioned/decoders/1.5.6/'
  );
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return { loader, draco };
}

export async function loadNathanRigFromBuffer(
  buffer: ArrayBuffer,
  ext: 'glb' | 'gltf' | 'fbx',
  modelName: string,
  mats: MaterialLibrary,
  geos: GeometryPool
): Promise<ExternalLoadResult> {
  if (ext === 'fbx') {
    const fbxLoader = new FBXLoader();
    const fbxGroup = fbxLoader.parse(buffer, '');
    return buildRigFromLoadedScene(
      fbxGroup,
      fbxGroup.animations || [],
      modelName,
      mats,
      geos
    );
  }

  const { loader: gltfLoader, draco } = createGltfLoader();
  try {
    const gltf = await new Promise<{
      scene: THREE.Group;
      animations: THREE.AnimationClip[];
    }>((resolve, reject) => {
      gltfLoader.parse(buffer, '', resolve, reject);
    });

    return buildRigFromLoadedScene(
      gltf.scene,
      gltf.animations || [],
      modelName,
      mats,
      geos
    );
  } finally {
    draco.dispose();
  }
}

export async function loadNathanRigFromUrl(
  url: string,
  ext: 'glb' | 'gltf' | 'fbx',
  modelName: string,
  mats: MaterialLibrary,
  geos: GeometryPool
): Promise<ExternalLoadResult> {
  if (ext === 'fbx') {
    const fbxLoader = new FBXLoader();
    const fbxGroup = await fbxLoader.loadAsync(url);
    return buildRigFromLoadedScene(
      fbxGroup,
      fbxGroup.animations || [],
      modelName,
      mats,
      geos
    );
  }

  const { loader: gltfLoader, draco } = createGltfLoader();
  try {
    const gltf = await gltfLoader.loadAsync(url);
    return buildRigFromLoadedScene(
      gltf.scene,
      gltf.animations || [],
      modelName,
      mats,
      geos
    );
  } finally {
    draco.dispose();
  }
}
