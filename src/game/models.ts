import * as THREE from 'three';
import {
  createDisplacedRockGeometry,
  createExposedRootGeometry,
} from './environmentScenery';
import { MaterialLibrary } from './materials';
import { PowerUpType } from './types';

export type ObstacleKind =
  | 'fallen_log'
  | 'large_rock'
  | 'stone_block'
  | 'fire_trap'
  | 'low_barrier'
  | 'hanging_branch'
  | 'temple_gate';

export interface AdventurerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  leftFoot: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  rightFoot: THREE.Group;
  scarfUpper: THREE.Group;
  scarfTip: THREE.Group;
  shieldAura: THREE.Mesh;
  magnetRing: THREE.Mesh;
  boostAura: THREE.Group;
  contactShadow: THREE.Mesh;
}

export interface MonsterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  contactShadow: THREE.Mesh;
}

export class GeometryPool {
  private list: THREE.BufferGeometry[] = [];
  public track<T extends THREE.BufferGeometry>(g: T): T {
    this.list.push(g);
    return g;
  }
  public dispose(): void {
    this.list.forEach((g) => g.dispose());
    this.list = [];
  }
}

export function createAdventurerRig(
  mats: MaterialLibrary,
  geos: GeometryPool
): AdventurerRig {
  const root = new THREE.Group();

  // Grounded contact shadow
  const shadowGeo = geos.track(new THREE.PlaneGeometry(1.32, 1.32));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Pelvis / Hips (center of gravity at y = 0.96)
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  bodyGroup.add(hips);

  const pelvisMesh = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.175, 0.165, 0.22, 12)),
    mats.pants
  );
  pelvisMesh.scale.set(1.12, 1, 0.78);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Utility leather belt + brass buckle + hip pouch + canteen
  const beltMesh = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.184, 0.184, 0.065, 14)),
    mats.leather
  );
  beltMesh.scale.set(1.12, 1, 0.8);
  beltMesh.position.y = 0.07;
  hips.add(beltMesh);

  const buckleMesh = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.08, 0.06, 0.04)),
    mats.goldRim
  );
  buckleMesh.position.set(0, 0.07, -0.15);
  hips.add(buckleMesh);

  const pouchMesh = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.08, 0.11, 0.12)),
    mats.leather
  );
  pouchMesh.position.set(0.21, 0.02, 0.02);
  hips.add(pouchMesh);

  const canteenMesh = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10)),
    mats.goldRim
  );
  canteenMesh.rotation.z = Math.PI / 2;
  canteenMesh.position.set(-0.21, 0.01, 0.03);
  hips.add(canteenMesh);

  // Torso (waist pivot slightly above pelvis so upper body counter-twists naturally)
  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  hips.add(torso);

  // Sculpted athletic ribcage via LatheGeometry (tapered waist -> broad chest -> shoulders)
  const chestProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.155, 0.02),
    new THREE.Vector2(0.165, 0.16),
    new THREE.Vector2(0.21, 0.34),
    new THREE.Vector2(0.22, 0.45),
    new THREE.Vector2(0.11, 0.51),
    new THREE.Vector2(0.0, 0.52),
  ];
  const chestGeo = geos.track(new THREE.LatheGeometry(chestProfile, 14));
  chestGeo.scale(1.06, 1.0, 0.68);
  const chestShirt = new THREE.Mesh(chestGeo, mats.shirt);
  chestShirt.castShadow = true;
  torso.add(chestShirt);

  // Safari Explorer Vest panels (left, right, and back vest overlay for depth)
  const vestPanelGeo = geos.track(new THREE.BoxGeometry(0.14, 0.44, 0.27));
  const vestL = new THREE.Mesh(vestPanelGeo, mats.tunic);
  vestL.position.set(-0.115, 0.25, 0.015);
  vestL.rotation.z = 0.05;
  vestL.castShadow = true;
  const vestR = new THREE.Mesh(vestPanelGeo, mats.tunic);
  vestR.position.set(0.115, 0.25, 0.015);
  vestR.rotation.z = -0.05;
  vestR.castShadow = true;
  const vestBack = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.32, 0.43, 0.12)),
    mats.tunic
  );
  vestBack.position.set(0, 0.25, 0.095);
  vestBack.castShadow = true;
  torso.add(vestL, vestR, vestBack);

  // Cross-body leather satchel strap
  const strap = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.055, 0.52, 0.29)),
    mats.leather
  );
  strap.position.set(0, 0.25, 0);
  strap.rotation.z = 0.58;
  torso.add(strap);

  // Contoured Explorer Backpack + Leather Flap + Bedroll
  const packBody = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.3, 0.36, 0.16)),
    mats.leather
  );
  packBody.position.set(0, 0.27, 0.21);
  packBody.castShadow = true;
  torso.add(packBody);

  const packFlap = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.31, 0.12, 0.175)),
    mats.tunic
  );
  packFlap.position.set(0, 0.39, 0.215);
  torso.add(packFlap);

  const bedroll = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.068, 0.068, 0.36, 12)),
    mats.shirt
  );
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.49, 0.21);
  bedroll.castShadow = true;
  torso.add(bedroll);

  // 2-Segment Articulated Flowing Scarf
  const scarfCollar = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.125, 0.04, 8, 16)),
    mats.scarf
  );
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.set(0, 0.51, -0.01);
  torso.add(scarfCollar);

  const scarfUpper = new THREE.Group();
  scarfUpper.position.set(0.04, 0.5, 0.1);
  torso.add(scarfUpper);

  const sGeo1 = geos.track(new THREE.BoxGeometry(0.11, 0.03, 0.3));
  sGeo1.translate(0, 0, 0.15);
  const sMesh1 = new THREE.Mesh(sGeo1, mats.scarf);
  scarfUpper.add(sMesh1);

  const scarfTip = new THREE.Group();
  scarfTip.position.set(0, 0, 0.29);
  scarfUpper.add(scarfTip);

  const sGeo2 = geos.track(new THREE.BoxGeometry(0.095, 0.025, 0.28));
  sGeo2.translate(0, 0, 0.14);
  const sMesh2 = new THREE.Mesh(sGeo2, mats.scarf);
  scarfTip.add(sMesh2);

  // Anatomical Neck + Sculpted Head + Face + Lathe Explorer Hat
  const neck = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.062, 0.075, 0.14, 10)),
    mats.skinShade
  );
  neck.position.set(0, 0.55, -0.01);
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.62, -0.01);
  torso.add(head);

  // Cranium
  const cranium = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.145, 16, 14)),
    mats.skin
  );
  cranium.scale.set(0.92, 1.06, 1.0);
  cranium.position.y = 0.12;
  cranium.castShadow = true;
  head.add(cranium);

  // Jawline & Chin
  const jaw = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.115, 12, 10)),
    mats.skin
  );
  jaw.scale.set(0.84, 0.85, 0.92);
  jaw.position.set(0, 0.045, -0.025);
  head.add(jaw);

  // Nose bridge
  const nose = new THREE.Mesh(
    geos.track(new THREE.ConeGeometry(0.024, 0.065, 6)),
    mats.skinShade
  );
  nose.rotation.x = -Math.PI / 2.4;
  nose.position.set(0, 0.1, -0.148);
  head.add(nose);

  // Ears
  const earGeo = geos.track(new THREE.SphereGeometry(0.032, 8, 8));
  earGeo.scale(0.45, 1.0, 0.75);
  const earL = new THREE.Mesh(earGeo, mats.skinShade);
  earL.position.set(-0.135, 0.11, 0.01);
  const earR = new THREE.Mesh(earGeo, mats.skinShade);
  earR.position.set(0.135, 0.11, 0.01);
  head.add(earL, earR);

  // Eyes (facing -Z forward)
  const scleraGeo = geos.track(new THREE.SphereGeometry(0.022, 8, 8));
  const irisGeo = geos.track(new THREE.SphereGeometry(0.013, 8, 8));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(scleraGeo, mats.eyeWhite);
    eye.position.set(side * 0.05, 0.13, -0.125);
    const iris = new THREE.Mesh(irisGeo, mats.eyeIris);
    iris.position.set(side * 0.05, 0.13, -0.14);
    const brow = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.044, 0.014, 0.018)),
      mats.hair
    );
    brow.position.set(side * 0.05, 0.16, -0.132);
    brow.rotation.z = side * 0.08;
    head.add(eye, iris, brow);
  }

  // Hair cap & back nape curls peeking under hat
  const hairBack = new THREE.Mesh(
    geos.track(new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)),
    mats.hair
  );
  hairBack.position.set(0, 0.125, 0.02);
  hairBack.rotation.x = 0.35;
  head.add(hairBack);

  // Contoured Lathe Explorer Hat (brim + pinched crown + leather band + brass pin)
  const hatProfile = [
    new THREE.Vector2(0.0, 0.14),
    new THREE.Vector2(0.11, 0.145),
    new THREE.Vector2(0.14, 0.11),
    new THREE.Vector2(0.165, 0.02),
    new THREE.Vector2(0.31, 0.0),
    new THREE.Vector2(0.32, 0.018),
    new THREE.Vector2(0.16, 0.03),
  ];
  const hatGeo = geos.track(new THREE.LatheGeometry(hatProfile, 18));
  const hatMesh = new THREE.Mesh(hatGeo, mats.hat);
  hatMesh.position.set(0, 0.21, 0.01);
  hatMesh.rotation.x = 0.06;
  hatMesh.castShadow = true;
  head.add(hatMesh);

  const hatBand = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.163, 0.168, 0.035, 16)),
    mats.leather
  );
  hatBand.position.set(0, 0.242, 0.01);
  hatBand.rotation.x = 0.06;
  head.add(hatBand);

  const hatPin = new THREE.Mesh(
    geos.track(new THREE.OctahedronGeometry(0.022, 0)),
    mats.goldCoin
  );
  hatPin.position.set(-0.14, 0.25, -0.07);
  head.add(hatPin);

  // Articulated 2-Segment Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Wrist -> Hand)
  const makeArm = (
    side: -1 | 1
  ): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.43, 0);

    // Rolled sleeve deltoid cuff
    const sleeve = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.068, 0.076, 0.14, 10)),
      mats.shirt
    );
    sleeve.position.y = -0.05;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Upper arm (bicep/tricep)
    const upperArm = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.056, 0.048, 0.22, 10)),
      mats.skin
    );
    upperArm.position.y = -0.17;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Elbow joint
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(
      geos.track(new THREE.SphereGeometry(0.048, 8, 8)),
      mats.skinShade
    );
    elbow.add(elbowCap);

    // Forearm tapered to wrist
    const forearm = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.047, 0.036, 0.24, 10)),
      mats.skin
    );
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    // Leather wrist bracer
    const bracer = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.041, 0.039, 0.065, 10)),
      mats.leather
    );
    bracer.position.y = -0.21;
    elbow.add(bracer);

    // Sculpted Hand (palm + fingers block + thumb)
    const palm = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.065, 0.095, 0.04)),
      mats.skin
    );
    palm.position.y = -0.28;
    elbow.add(palm);

    const thumb = new THREE.Mesh(
      geos.track(new THREE.CapsuleGeometry(0.014, 0.03, 4, 6)),
      mats.skinShade
    );
    thumb.position.set(-side * 0.036, -0.265, -0.018);
    thumb.rotation.z = side * 0.45;
    elbow.add(thumb);

    return { shoulder, elbow };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL.shoulder);
  torso.add(armR.shoulder);

  // Articulated 2-Segment Legs (Hip -> Thigh -> Knee -> Shin/Calf -> Ankle -> Multi-part Hiking Boot)
  const makeLeg = (
    side: -1 | 1
  ): { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.92, 0);

    // Sculpted Thigh
    const thigh = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.095, 0.072, 0.42, 12)),
      mats.pants
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    // Cargo pocket on outer thigh
    const pocket = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.03, 0.13, 0.11)),
      mats.tunic
    );
    pocket.position.set(side * 0.085, -0.22, 0.01);
    hip.add(pocket);

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      geos.track(new THREE.SphereGeometry(0.068, 10, 8)),
      mats.pants
    );
    knee.add(kneeCap);

    // Sculpted Calf / Shin
    const shin = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.072, 0.052, 0.41, 12)),
      mats.pants
    );
    shin.position.y = -0.2;
    shin.castShadow = true;
    knee.add(shin);

    // Ankle & Multi-Part Hiking Boot
    const foot = new THREE.Group();
    foot.position.set(0, -0.41, 0);
    knee.add(foot);

    const bootAnkle = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.062, 0.065, 0.11, 10)),
      mats.leather
    );
    bootAnkle.position.y = 0.01;
    bootAnkle.castShadow = true;
    foot.add(bootAnkle);

    const bootUpper = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.115, 0.08, 0.22)),
      mats.leather
    );
    bootUpper.position.set(0, -0.04, -0.04);
    bootUpper.castShadow = true;
    foot.add(bootUpper);

    const toeCap = new THREE.Mesh(
      geos.track(new THREE.SphereGeometry(0.058, 10, 8)),
      mats.leather
    );
    toeCap.scale.set(1.0, 0.72, 1.15);
    toeCap.position.set(0, -0.045, -0.14);
    foot.add(toeCap);

    const sole = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.125, 0.032, 0.26)),
      mats.bootRubber
    );
    sole.position.set(0, -0.085, -0.055);
    foot.add(sole);

    return { hip, knee, foot };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyGroup.add(legL.hip);
  bodyGroup.add(legR.hip);

  // Power-up Auras attached to player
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

  return {
    root,
    bodyGroup,
    hips,
    torso,
    head,
    leftArm: armL.shoulder,
    leftElbow: armL.elbow,
    rightArm: armR.shoulder,
    rightElbow: armR.elbow,
    leftLeg: legL.hip,
    leftKnee: legL.knee,
    leftFoot: legL.foot,
    rightLeg: legR.hip,
    rightKnee: legR.knee,
    rightFoot: legR.foot,
    scarfUpper,
    scarfTip,
    shieldAura,
    magnetRing,
    boostAura,
    contactShadow,
  };
}

export function createMonsterRig(
  mats: MaterialLibrary,
  geos: GeometryPool
): MonsterRig {
  const root = new THREE.Group();

  const shadowGeo = geos.track(new THREE.PlaneGeometry(2.3, 2.3));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const body = new THREE.Group();
  body.position.y = 1.2;
  root.add(body);

  // Hulking hunched beast torso
  const torso = new THREE.Mesh(
    geos.track(new THREE.DodecahedronGeometry(0.72, 1)),
    mats.monsterBody
  );
  torso.scale.set(1.25, 1.05, 1.15);
  torso.castShadow = true;
  body.add(torso);

  // Stone-moss shoulder armor plates
  const shoulderArmorGeo = geos.track(new THREE.DodecahedronGeometry(0.46, 0));
  const armorL = new THREE.Mesh(shoulderArmorGeo, mats.monsterArmor);
  armorL.position.set(-0.68, 0.36, -0.15);
  const armorR = new THREE.Mesh(shoulderArmorGeo, mats.monsterArmor);
  armorR.position.set(0.68, 0.36, -0.15);
  body.add(armorL, armorR);

  // Glowing cursed core on chest
  const chestCore = new THREE.Mesh(
    geos.track(new THREE.OctahedronGeometry(0.24, 0)),
    mats.monsterEye
  );
  chestCore.position.set(0, 0.1, -0.68);
  body.add(chestCore);

  // Horned Stone-Mask Head
  const head = new THREE.Group();
  head.position.set(0, 0.55, -0.65);
  body.add(head);

  const skull = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.68, 0.58, 0.62)),
    mats.monsterArmor
  );
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.54, 0.24, 0.48)),
    mats.monsterBody
  );
  jaw.position.set(0, -0.28, -0.06);
  head.add(jaw);

  // Glowing Eyes & Horns
  const eyeGeo = geos.track(new THREE.SphereGeometry(0.08, 8, 8));
  const hornGeo = geos.track(new THREE.ConeGeometry(0.11, 0.52, 6));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, mats.monsterEye);
    eye.position.set(side * 0.18, 0.08, -0.32);
    const horn = new THREE.Mesh(hornGeo, mats.ruinStone);
    horn.position.set(side * 0.34, 0.36, 0.05);
    horn.rotation.z = -side * 0.45;
    horn.rotation.x = -0.3;
    head.add(eye, horn);
  }

  // Heavy Gorilla-like Forelimbs & Legs
  const makeLimb = (x: number, y: number, w: number, h: number): THREE.Group => {
    const piv = new THREE.Group();
    piv.position.set(x, y, 0);
    const seg = new THREE.Mesh(
      geos.track(new THREE.CapsuleGeometry(w, h, 4, 8)),
      mats.monsterBody
    );
    seg.position.y = -h * 0.55;
    seg.castShadow = true;
    piv.add(seg);

    const claw = new THREE.Mesh(
      geos.track(new THREE.DodecahedronGeometry(w * 1.25, 0)),
      mats.monsterArmor
    );
    claw.position.y = -h * 1.1;
    piv.add(claw);
    return piv;
  };

  const leftArm = makeLimb(-0.82, 0.25, 0.19, 0.72);
  const rightArm = makeLimb(0.82, 0.25, 0.19, 0.72);
  const leftLeg = makeLimb(-0.38, 0.75, 0.2, 0.55);
  const rightLeg = makeLimb(0.38, 0.75, 0.2, 0.55);

  body.add(leftArm, rightArm);
  root.add(leftLeg, rightLeg);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    contactShadow,
  };
}

export function createCoinModel(
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const group = new THREE.Group();

  const rim = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.32, 0.065, 8, 20)),
    mats.goldRim
  );
  group.add(rim);

  const disc = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 18)),
    mats.goldCoin
  );
  disc.rotation.x = Math.PI / 2;
  group.add(disc);

  const emblem = new THREE.Mesh(
    geos.track(new THREE.OctahedronGeometry(0.14, 0)),
    mats.goldRim
  );
  emblem.scale.set(1, 1, 0.45);
  group.add(emblem);

  return group;
}

export function createGemModel(
  isRuby: boolean,
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const group = new THREE.Group();
  const gemMat = isRuby ? mats.gemRuby : mats.gemEmerald;

  const core = new THREE.Mesh(
    geos.track(new THREE.OctahedronGeometry(0.36, 0)),
    gemMat
  );
  core.scale.set(0.95, 1.35, 0.95);
  group.add(core);

  const ring = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.46, 0.035, 6, 18)),
    mats.goldCoin
  );
  ring.rotation.x = Math.PI / 3;
  group.add(ring);

  return group;
}

export function createPowerUpModel(
  type: PowerUpType,
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const group = new THREE.Group();

  const haloMat =
    type === 'magnet'
      ? mats.magnetRed
      : type === 'shield'
        ? mats.shieldCrystal
        : type === 'boost'
          ? mats.boostAmber
          : type === 'coin_bonus'
            ? mats.coinBonusGold
            : mats.multiplierViolet;

  const halo = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.55, 0.045, 8, 24)),
    haloMat
  );
  group.add(halo);

  if (type === 'magnet') {
    const arc = new THREE.Mesh(
      geos.track(new THREE.TorusGeometry(0.28, 0.09, 10, 18, Math.PI)),
      mats.magnetRed
    );
    arc.rotation.z = Math.PI;
    arc.position.y = 0.08;
    group.add(arc);

    const tipGeo = geos.track(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10));
    const tipL = new THREE.Mesh(tipGeo, mats.magnetSteel);
    tipL.position.set(-0.28, 0.16, 0);
    const tipR = new THREE.Mesh(tipGeo, mats.magnetSteel);
    tipR.position.set(0.28, 0.16, 0);
    group.add(tipL, tipR);
  } else if (type === 'shield') {
    const gem = new THREE.Mesh(
      geos.track(new THREE.OctahedronGeometry(0.35, 0)),
      mats.shieldCrystal
    );
    gem.scale.set(1, 1.2, 0.55);
    group.add(gem);

    const inner = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(0.22, 0.22, 0.22)),
      mats.goldCoin
    );
    inner.rotation.z = Math.PI / 4;
    group.add(inner);
  } else if (type === 'boost') {
    const core = new THREE.Mesh(
      geos.track(new THREE.ConeGeometry(0.28, 0.65, 6)),
      mats.boostAmber
    );
    core.position.y = 0.05;
    group.add(core);

    const wingGeo = geos.track(new THREE.BoxGeometry(0.45, 0.12, 0.08));
    const wingL = new THREE.Mesh(wingGeo, mats.flameCore);
    wingL.position.set(-0.24, 0.05, 0);
    wingL.rotation.z = 0.45;
    const wingR = new THREE.Mesh(wingGeo, mats.flameCore);
    wingR.position.set(0.24, 0.05, 0);
    wingR.rotation.z = -0.45;
    group.add(wingL, wingR);
  } else if (type === 'coin_bonus') {
    const coinA = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 16)),
      mats.coinBonusGold
    );
    coinA.rotation.x = Math.PI / 2;
    coinA.position.set(-0.14, 0.05, 0);
    const coinB = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 16)),
      mats.goldCoin
    );
    coinB.rotation.x = Math.PI / 2;
    coinB.position.set(0.14, -0.05, 0.06);
    group.add(coinA, coinB);
  } else {
    const starA = new THREE.Mesh(
      geos.track(new THREE.OctahedronGeometry(0.32, 0)),
      mats.multiplierViolet
    );
    const starB = new THREE.Mesh(
      geos.track(new THREE.OctahedronGeometry(0.32, 0)),
      mats.goldCoin
    );
    starB.rotation.y = Math.PI / 4;
    starB.scale.setScalar(0.72);
    group.add(starA, starB);
  }

  return group;
}

export interface ObstacleInstance {
  mesh: THREE.Group;
  kind: ObstacleKind;
  flameParts?: THREE.Mesh[];
}

export function createObstacleMesh(
  kind: ObstacleKind,
  mats: MaterialLibrary,
  geos: GeometryPool
): ObstacleInstance {
  const g = new THREE.Group();
  const flameParts: THREE.Mesh[] = [];

  if (kind === 'fallen_log') {
    const trunk = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.42, 0.48, 2.1, 12)),
      mats.bark
    );
    trunk.rotation.z = Math.PI / 2;
    trunk.position.y = 0.44;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const cutGeo = geos.track(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 12));
    cutGeo.rotateZ(Math.PI / 2);
    const cutL = new THREE.Mesh(cutGeo, mats.tunic);
    cutL.position.set(-1.05, 0.44, 0);
    const cutR = new THREE.Mesh(cutGeo, mats.tunic);
    cutR.position.set(1.05, 0.44, 0);
    g.add(cutL, cutR);

    const stub = new THREE.Mesh(
      geos.track(new THREE.CylinderGeometry(0.1, 0.16, 0.55, 8)),
      mats.bark
    );
    stub.position.set(0.45, 0.85, 0.12);
    stub.rotation.z = -0.55;
    g.add(stub);

    const moss = new THREE.Mesh(
      geos.track(new THREE.SphereGeometry(0.28, 8, 6)),
      mats.foliageBright
    );
    moss.scale.set(1.8, 0.45, 0.9);
    moss.position.set(-0.32, 0.8, 0.08);
    g.add(moss);
  } else if (kind === 'large_rock') {
    const main = new THREE.Mesh(
      geos.track(createDisplacedRockGeometry(0.95, 4.2, 2, 1.05, 1.15, 0.95)),
      mats.cliffRock
    );
    main.position.set(0, 0, 0);
    main.rotation.y = 0.4;
    main.castShadow = true;
    main.receiveShadow = true;
    g.add(main);

    const sub = new THREE.Mesh(
      geos.track(createDisplacedRockGeometry(0.55, 9.1, 1, 1.1, 0.88, 1.0)),
      mats.mossStone
    );
    sub.position.set(-0.48, 0, 0.32);
    sub.castShadow = true;
    g.add(sub);

    const sub2 = new THREE.Mesh(
      geos.track(createDisplacedRockGeometry(0.46, 14.3, 1, 1.0, 0.85, 1.1)),
      mats.mossStone
    );
    sub2.position.set(0.52, 0, -0.24);
    sub2.castShadow = true;
    g.add(sub2);
  } else if (kind === 'stone_block') {
    const base = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.75, 0.35, 1.4)),
      mats.mossStone
    );
    base.position.y = 0.175;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const monolith = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.42, 1.95, 1.1)),
      mats.ruinStone
    );
    monolith.position.y = 1.3;
    monolith.castShadow = true;
    monolith.receiveShadow = true;
    g.add(monolith);

    const goldBand = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.48, 0.18, 1.16)),
      mats.goldRim
    );
    goldBand.position.y = 1.65;
    g.add(goldBand);

    const cap = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.62, 0.25, 1.28)),
      mats.mossStone
    );
    cap.position.y = 2.38;
    cap.castShadow = true;
    g.add(cap);
  } else if (kind === 'fire_trap') {
    const trough = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.85, 0.36, 0.72)),
      mats.charcoal
    );
    trough.position.y = 0.18;
    trough.castShadow = true;
    g.add(trough);

    const rim = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.94, 0.1, 0.8)),
      mats.ruinStone
    );
    rim.position.y = 0.36;
    g.add(rim);

    const coneGeo = geos.track(new THREE.ConeGeometry(0.22, 0.85, 7));
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(
        coneGeo,
        i % 2 === 0 ? mats.flameCore : mats.flameOuter
      );
      f.position.set(-0.6 + i * 0.4, 0.75, 0);
      g.add(f);
      flameParts.push(f);
    }
  } else if (kind === 'low_barrier') {
    const body = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.85, 0.75, 0.46)),
      mats.ruinStone
    );
    body.position.y = 0.375;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const crest = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(1.92, 0.16, 0.54)),
      mats.goldRim
    );
    crest.position.y = 0.78;
    g.add(crest);

    const mossL = new THREE.Mesh(
      geos.track(createDisplacedRockGeometry(0.32, 3.3, 1, 1.4, 0.65, 1.0)),
      mats.mossStone
    );
    mossL.position.set(-0.55, 0, 0.15);
    g.add(mossL);
  } else if (kind === 'hanging_branch') {
    const postGeo = geos.track(new THREE.CylinderGeometry(0.14, 0.19, 2.55, 9));
    const postL = new THREE.Mesh(postGeo, mats.bark);
    postL.position.set(-0.98, 1.275, 0);
    postL.castShadow = true;
    const postR = new THREE.Mesh(postGeo, mats.bark);
    postR.position.set(0.98, 1.275, 0);
    postR.castShadow = true;
    g.add(postL, postR);

    const branchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.18, 1.66, 0.03),
      new THREE.Vector3(-0.35, 1.74, -0.04),
      new THREE.Vector3(0.45, 1.68, 0.04),
      new THREE.Vector3(1.18, 1.65, -0.02),
    ]);
    const branch = new THREE.Mesh(
      geos.track(new THREE.TubeGeometry(branchCurve, 12, 0.24, 8, false)),
      mats.bark
    );
    branch.castShadow = true;
    g.add(branch);

    const leafCardGeo = geos.track(new THREE.PlaneGeometry(0.85, 0.85));
    for (let i = -2; i <= 2; i++) {
      const leaf = new THREE.Mesh(leafCardGeo, mats.leafCanopy);
      leaf.position.set(i * 0.42, 1.98 + (Math.abs(i) % 2) * 0.12, 0.05);
      leaf.rotation.set(-0.45, i * 0.7, i * 0.2);
      g.add(leaf);

      const vine = new THREE.Mesh(
        geos.track(new THREE.CylinderGeometry(0.026, 0.014, 0.44, 5)),
        mats.vine
      );
      vine.position.set(i * 0.36, 1.36, 0.12);
      g.add(vine);
    }
  } else if (kind === 'temple_gate') {
    const pillarGeo = geos.track(new THREE.BoxGeometry(0.32, 2.75, 0.45));
    const pL = new THREE.Mesh(pillarGeo, mats.ruinStone);
    pL.position.set(-0.98, 1.375, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(pillarGeo, mats.ruinStone);
    pR.position.set(0.98, 1.375, 0);
    pR.castShadow = true;
    g.add(pL, pR);

    const lintel = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(2.35, 1.15, 0.56)),
      mats.mossStone
    );
    lintel.position.y = 1.85;
    lintel.castShadow = true;
    g.add(lintel);

    const trim = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(2.22, 0.14, 0.62)),
      mats.goldRim
    );
    trim.position.y = 1.32;
    g.add(trim);

    const crown = new THREE.Mesh(
      geos.track(new THREE.BoxGeometry(2.55, 0.28, 0.68)),
      mats.ruinStone
    );
    crown.position.y = 2.55;
    g.add(crown);
  }

  return { mesh: g, kind, flameParts: flameParts.length ? flameParts : undefined };
}

export function createJungleTree(
  mats: MaterialLibrary,
  geos: GeometryPool,
  scale = 1
): THREE.Group {
  const tree = new THREE.Group();

  const lower = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.34, 0.62, 4.2, 9)),
    mats.bark
  );
  lower.position.y = 2.1;
  lower.castShadow = true;
  tree.add(lower);

  const upper = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.2, 0.34, 3.6, 8)),
    mats.bark
  );
  upper.position.set(0.18, 5.4, 0.08);
  upper.rotation.z = -0.09;
  tree.add(upper);

  const cardGeo = geos.track(new THREE.PlaneGeometry(2.8, 2.8));
  for (let i = 0; i < 6; i++) {
    const card = new THREE.Mesh(cardGeo, mats.leafCanopy);
    const ang = (i / 6) * Math.PI * 2;
    card.position.set(Math.cos(ang) * 0.9, 6.6 + (i % 2) * 0.6, Math.sin(ang) * 0.9);
    card.rotation.set(-0.5, ang, 0.2);
    tree.add(card);
  }

  tree.scale.setScalar(scale);
  return tree;
}

export function createFernCluster(
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const cluster = new THREE.Group();
  const frondGeo = geos.track(new THREE.PlaneGeometry(0.65, 1.35));
  frondGeo.translate(0, 0.65, 0);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, mats.fernLeaf);
    frond.rotation.y = angle;
    frond.rotation.x = 0.85;
    cluster.add(frond);
  }
  return cluster;
}

export function createTorchPillar(
  mats: MaterialLibrary,
  geos: GeometryPool
): { group: THREE.Group; flame: THREE.Mesh } {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.84, 0.34, 0.84)),
    mats.mossStone
  );
  plinth.position.y = 0.17;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const subPlinth = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.66, 0.22, 0.66)),
    mats.ruinStone
  );
  subPlinth.position.y = 0.45;
  group.add(subPlinth);

  const shaft = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.21, 0.29, 2.05, 8)),
    mats.ruinStone
  );
  shaft.position.y = 1.56;
  shaft.castShadow = true;
  group.add(shaft);

  const capital = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.58, 0.18, 0.58)),
    mats.mossStone
  );
  capital.position.y = 2.64;
  group.add(capital);

  const bowl = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.38, 0.2, 0.28, 10)),
    mats.charcoal
  );
  bowl.position.y = 2.86;
  group.add(bowl);

  const flame = new THREE.Mesh(
    geos.track(new THREE.ConeGeometry(0.22, 0.68, 7)),
    mats.flameCore
  );
  flame.position.y = 3.24;
  group.add(flame);

  return { group, flame };
}

export function createTempleArch(
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const arch = new THREE.Group();

  const plinthGeo = geos.track(new THREE.BoxGeometry(1.75, 0.65, 1.75));
  const subPlinthGeo = geos.track(new THREE.BoxGeometry(1.42, 0.45, 1.42));
  const colGeo = geos.track(new THREE.CylinderGeometry(0.56, 0.68, 5.2, 10));
  const capGeo = geos.track(new THREE.BoxGeometry(1.68, 0.48, 1.68));
  const rootGeo = geos.track(createExposedRootGeometry(4));

  for (const side of [-1, 1]) {
    const x = side * 4.45;
    const plinth = new THREE.Mesh(plinthGeo, mats.mossStone);
    plinth.position.set(x, 0.325, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const sub = new THREE.Mesh(subPlinthGeo, mats.ruinStone);
    sub.position.set(x, 0.85, 0);

    const col = new THREE.Mesh(colGeo, mats.ruinStone);
    col.position.set(x, 3.65, 0);
    col.castShadow = true;
    col.receiveShadow = true;

    const cap = new THREE.Mesh(capGeo, mats.mossStone);
    cap.position.set(x, 6.32, 0);
    cap.castShadow = true;

    const root = new THREE.Mesh(rootGeo, mats.bark);
    root.position.set(x + side * 0.3, 0.02, 0.2);
    root.rotation.y = side * 0.8;

    const boulder = new THREE.Mesh(
      geos.track(createDisplacedRockGeometry(0.52, 6 + side, 1, 1.2, 0.75, 1.1)),
      mats.cliffRock
    );
    boulder.position.set(x + side * 0.75, -0.05, 0.65);

    arch.add(plinth, sub, col, cap, root, boulder);
  }

  // Stepped weathered sandstone architrave & broken upper cornice blocks
  const beam = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(10.8, 1.15, 1.5)),
    mats.mossStone
  );
  beam.position.set(0, 7.05, 0);
  beam.castShadow = true;
  beam.receiveShadow = true;
  arch.add(beam);

  const upperCornice = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(11.4, 0.55, 1.72)),
    mats.ruinStone
  );
  upperCornice.position.set(0, 7.86, 0);
  upperCornice.castShadow = true;
  arch.add(upperCornice);

  // Carved pediment stone teeth & weathered gold frieze strip
  const crest = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(8.6, 0.34, 1.62)),
    mats.goldRim
  );
  crest.position.set(0, 6.42, 0);
  arch.add(crest);

  const blockGeo = geos.track(new THREE.BoxGeometry(1.15, 0.52, 1.25));
  for (let i = -3; i <= 3; i += 2) {
    const tooth = new THREE.Mesh(blockGeo, mats.mossStone);
    tooth.position.set(i * 1.18, 8.32, 0);
    tooth.rotation.z = (i % 3) * 0.04;
    arch.add(tooth);
  }

  // Hanging leafy jungle vines & canopy overgrowth on the ruined arch
  const leafCardGeo = geos.track(new THREE.PlaneGeometry(1.8, 1.8));
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const vineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(i * 1.15, 6.45, 0.55),
      new THREE.Vector3(i * 1.15 + 0.12, 5.6, 0.6),
      new THREE.Vector3(i * 1.15 - 0.06, 4.85, 0.52),
    ]);
    const v = new THREE.Mesh(
      geos.track(new THREE.TubeGeometry(vineCurve, 6, 0.032, 5, false)),
      mats.vine
    );
    arch.add(v);

    if (Math.abs(i) >= 2) {
      const foliage = new THREE.Mesh(leafCardGeo, mats.leafCanopy);
      foliage.position.set(i * 1.25, 8.15, 0.45);
      foliage.rotation.set(-0.4, i * 0.7, 0.15);
      arch.add(foliage);
    }
  }

  return arch;
}

export function createWaterfallCliff(
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const g = new THREE.Group();

  // Multi-tiered craggy fractured rock cliff face (no single polyhedron blob)
  const mainCliff = new THREE.Mesh(
    geos.track(createDisplacedRockGeometry(4.4, 2.7, 2, 1.15, 2.25, 1.35)),
    mats.cliffRock
  );
  mainCliff.position.set(-1.1, -0.5, 0);
  mainCliff.receiveShadow = true;
  g.add(mainCliff);

  const upperLedge = new THREE.Mesh(
    geos.track(createDisplacedRockGeometry(3.1, 8.4, 2, 1.2, 1.25, 1.25)),
    mats.mossStone
  );
  upperLedge.position.set(-1.9, 6.2, -1.6);
  g.add(upperLedge);

  const sideCragA = new THREE.Mesh(
    geos.track(createDisplacedRockGeometry(2.6, 12.1, 2, 1.0, 1.75, 1.1)),
    mats.cliffRock
  );
  sideCragA.position.set(0.4, -0.8, -3.5);
  g.add(sideCragA);

  const sideCragB = new THREE.Mesh(
    geos.track(createDisplacedRockGeometry(2.4, 15.6, 2, 1.0, 1.65, 1.15)),
    mats.cliffRock
  );
  sideCragB.position.set(0.3, -0.8, 3.6);
  g.add(sideCragB);

  // Lush cliff-top overhanging foliage cards
  const shrubGeo = geos.track(new THREE.PlaneGeometry(3.2, 3.2));
  for (let i = 0; i < 4; i++) {
    const shrub = new THREE.Mesh(shrubGeo, mats.leafCanopy);
    shrub.position.set(-0.4 + i * 0.3, 8.8 + (i % 2) * 0.6, -2.2 + i * 1.4);
    shrub.rotation.set(-0.45, i * 1.1, 0.2);
    g.add(shrub);
  }

  // Primary rushing waterfall curtain + secondary spray veil
  const stream = new THREE.Mesh(
    geos.track(new THREE.PlaneGeometry(2.8, 12.2, 2, 8)),
    mats.water
  );
  stream.position.set(1.95, 3.2, 0);
  stream.rotation.y = Math.PI / 2;
  stream.rotation.z = 0.08;
  g.add(stream);

  const foamVeil = new THREE.Mesh(
    geos.track(new THREE.PlaneGeometry(2.2, 11.4)),
    mats.waterfallFoam
  );
  foamVeil.position.set(2.08, 3.0, 0);
  foamVeil.rotation.y = Math.PI / 2;
  foamVeil.rotation.z = 0.08;
  g.add(foamVeil);

  // Churning plunge-pool foam ring & mist bank at water surface (y = -2.45)
  const foamPool = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(1.9, 2.5, 0.45, 14)),
    mats.waterfallFoam
  );
  foamPool.position.set(2.4, -2.35, 0);
  g.add(foamPool);

  const mistPlume = new THREE.Mesh(
    geos.track(new THREE.PlaneGeometry(5.6, 3.4)),
    mats.mistSheet
  );
  mistPlume.position.set(2.7, -1.2, 0.2);
  mistPlume.rotation.y = Math.PI / 3;
  g.add(mistPlume);

  return g;
}

export function createAncientStatue(
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const g = new THREE.Group();

  // Tiered weathered temple dais
  const daisBase = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(2.35, 0.55, 2.35)),
    mats.mossStone
  );
  daisBase.position.y = 0.275;
  daisBase.castShadow = true;
  daisBase.receiveShadow = true;
  g.add(daisBase);

  const plinth = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(1.75, 0.72, 1.75)),
    mats.ruinStone
  );
  plinth.position.y = 0.91;
  plinth.castShadow = true;
  g.add(plinth);

  // Sculpted stone guardian torso & broad shoulders
  const lowerRobe = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.62, 0.74, 1.1, 8)),
    mats.mossStone
  );
  lowerRobe.position.y = 1.82;
  lowerRobe.castShadow = true;
  g.add(lowerRobe);

  const chest = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.74, 0.58, 1.05, 8)),
    mats.ruinStone
  );
  chest.scale.set(1.18, 1.0, 0.78);
  chest.position.y = 2.82;
  chest.castShadow = true;
  g.add(chest);

  const collar = new THREE.Mesh(
    geos.track(new THREE.TorusGeometry(0.56, 0.11, 6, 12)),
    mats.goldRim
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 3.34;
  g.add(collar);

  // Carved guardian stone head with brow, nose bridge & headdress
  const headBase = new THREE.Mesh(
    geos.track(new THREE.CylinderGeometry(0.44, 0.42, 0.92, 8)),
    mats.ruinStone
  );
  headBase.position.y = 3.85;
  headBase.castShadow = true;
  g.add(headBase);

  const brow = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.74, 0.16, 0.34)),
    mats.mossStone
  );
  brow.position.set(0, 4.02, 0.3);
  g.add(brow);

  const nose = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(0.16, 0.34, 0.22)),
    mats.ruinStone
  );
  nose.position.set(0, 3.82, 0.42);
  g.add(nose);

  const crown = new THREE.Mesh(
    geos.track(new THREE.ConeGeometry(0.62, 1.05, 6)),
    mats.goldRim
  );
  crown.position.y = 4.78;
  g.add(crown);

  // Creeping gnarled roots & fallen rubble gripping the statue base
  const roots = new THREE.Mesh(
    geos.track(createExposedRootGeometry(7)),
    mats.bark
  );
  roots.position.set(-0.45, 0.05, 0.5);
  g.add(roots);

  const rubble = new THREE.Mesh(
    geos.track(createDisplacedRockGeometry(0.44, 19.2, 1, 1.3, 0.65, 1.1)),
    mats.fallenRubble
  );
  rubble.position.set(0.85, 0, 0.85);
  g.add(rubble);

  return g;
}

export function createCornerGateway(
  dir: 'left' | 'right',
  mats: MaterialLibrary,
  geos: GeometryPool
): THREE.Group {
  const g = new THREE.Group();

  // Weathered multi-block temple bastion wall blocking straight ahead
  const backWall = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(8.6, 4.5, 1.45)),
    mats.mossStone
  );
  backWall.position.set(0, 2.25, -4.6);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const topLedge = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(9.1, 0.55, 1.7)),
    mats.ruinStone
  );
  topLedge.position.set(0, 4.65, -4.6);
  topLedge.castShadow = true;
  g.add(topLedge);

  const pilasterGeo = geos.track(new THREE.BoxGeometry(0.95, 4.9, 1.75));
  for (const sx of [-3.9, 3.9]) {
    const pil = new THREE.Mesh(pilasterGeo, mats.ruinStone);
    pil.position.set(sx, 2.45, -4.55);
    pil.castShadow = true;
    g.add(pil);
  }

  // Overgrown hanging canopy leaves along bastion crown
  const leafGeo = geos.track(new THREE.PlaneGeometry(2.1, 2.1));
  for (let i = -2; i <= 2; i++) {
    const lf = new THREE.Mesh(leafGeo, mats.leafCanopy);
    lf.position.set(i * 1.65, 4.9, -3.85);
    lf.rotation.set(-0.55, i * 0.6, 0.1);
    g.add(lf);
  }

  // Glowing golden turn arrow chevron mounted cleanly on the bastion face
  const arrowSign = dir === 'left' ? -1 : 1;
  const shaft = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(2.6, 0.42, 0.2)),
    mats.boostAmber
  );
  shaft.position.set(0, 2.5, -3.76);
  g.add(shaft);

  const tip = new THREE.Mesh(
    geos.track(new THREE.ConeGeometry(0.55, 1.0, 4)),
    mats.boostAmber
  );
  tip.rotation.z = arrowSign * (-Math.PI / 2);
  tip.position.set(arrowSign * 1.45, 2.5, -3.76);
  g.add(tip);

  // Side branch weathered stone deck extending 90 degrees left or right
  const branchDeck = new THREE.Mesh(
    geos.track(new THREE.BoxGeometry(18, 0.5, TRACK_WIDTH_VAL)),
    mats.stonePath
  );
  branchDeck.position.set(arrowSign * 12.2, -0.25, 0);
  branchDeck.receiveShadow = true;
  g.add(branchDeck);

  return g;
}

const TRACK_WIDTH_VAL = 7.4;
