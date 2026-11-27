import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface MaterialLibrary {
  stonePath: THREE.MeshStandardMaterial;
  bridgeWood: THREE.MeshStandardMaterial;
  ruinStone: THREE.MeshStandardMaterial;
  mossStone: THREE.MeshStandardMaterial;
  cliffRock: THREE.MeshStandardMaterial;
  fallenRubble: THREE.MeshStandardMaterial;
  jungleGround: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  waterfallFoam: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageBright: THREE.MeshStandardMaterial;
  leafCanopy: THREE.MeshStandardMaterial;
  palmLeaf: THREE.MeshStandardMaterial;
  fernLeaf: THREE.MeshStandardMaterial;
  forestFloorGrass: THREE.MeshStandardMaterial;
  vine: THREE.MeshStandardMaterial;
  distantMountain: THREE.MeshStandardMaterial;
  sunShaft: THREE.MeshBasicMaterial;
  mistSheet: THREE.MeshBasicMaterial;
  birdSilhouette: THREE.MeshBasicMaterial;
  goldCoin: THREE.MeshPhysicalMaterial;
  goldRim: THREE.MeshStandardMaterial;
  gemEmerald: THREE.MeshPhysicalMaterial;
  gemRuby: THREE.MeshPhysicalMaterial;
  flameCore: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  charcoal: THREE.MeshStandardMaterial;
  // Realistic Nathan Human Character materials
  skin: THREE.MeshStandardMaterial;
  skinShade: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  beard: THREE.MeshStandardMaterial;
  eyeWhite: THREE.MeshStandardMaterial;
  eyeIris: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  tunic: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  silverWatch: THREE.MeshStandardMaterial;
  sneakerUpper: THREE.MeshStandardMaterial;
  sneakerSole: THREE.MeshStandardMaterial;
  bootRubber: THREE.MeshStandardMaterial;
  scarf: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  hat: THREE.MeshStandardMaterial;
  // Monster materials
  monsterBody: THREE.MeshStandardMaterial;
  monsterArmor: THREE.MeshStandardMaterial;
  monsterEye: THREE.MeshStandardMaterial;
  // Power-up materials
  magnetRed: THREE.MeshStandardMaterial;
  magnetSteel: THREE.MeshPhysicalMaterial;
  shieldCrystal: THREE.MeshPhysicalMaterial;
  boostAmber: THREE.MeshStandardMaterial;
  multiplierViolet: THREE.MeshPhysicalMaterial;
  coinBonusGold: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  updateEnvironmentTime: (elapsed: number) => void;
  dispose: () => void;
}

function attachWindSway(
  material: THREE.MeshStandardMaterial,
  sharedTimeUniform: { value: number },
  amplitude: number,
  speed: number,
  baseYOffset: number
): void {
  material.customProgramCacheKey = () =>
    `wind_sway_${amplitude.toFixed(3)}_${speed.toFixed(2)}_${baseYOffset.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEnvTime = sharedTimeUniform;
    shader.vertexShader =
      `uniform float uEnvTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 swaySeed = position;
        #ifdef USE_INSTANCING
          swaySeed += instanceMatrix[3].xyz;
        #endif
        float swayW = clamp(position.y + ${baseYOffset.toFixed(3)}, 0.0, 1.8);
        float gust = sin(uEnvTime * ${speed.toFixed(2)} + swaySeed.x * 0.55 + swaySeed.z * 0.45) * ${amplitude.toFixed(4)}
                   + cos(uEnvTime * ${(speed * 1.65).toFixed(2)} + swaySeed.z * 1.1 + swaySeed.y * 0.7) * ${(amplitude * 0.42).toFixed(4)};
        transformed.x += gust * swayW;
        transformed.z += gust * 0.65 * swayW;
        transformed.y += abs(gust) * 0.16 * swayW;
        `
      );
  };
}

export function createMaterialLibrary(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): MaterialLibrary {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const envTimeUniform = { value: 0 };

  const stonePath = reg(
    new THREE.MeshStandardMaterial({
      map: textures.stonePath,
      normalMap: textures.stonePathNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: textures.stonePathRoughness,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  const bridgeWood = reg(
    new THREE.MeshStandardMaterial({
      map: textures.bridgeWood,
      normalMap: textures.bridgeWoodNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.8,
      metalness: 0.05,
    })
  );

  const ruinStone = reg(
    new THREE.MeshStandardMaterial({
      map: textures.ruinStone,
      normalMap: textures.ruinStoneNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: textures.ruinStoneRoughness,
      roughness: 0.92,
      metalness: 0.05,
    })
  );

  const mossStone = reg(
    new THREE.MeshStandardMaterial({
      color: 0x627858,
      map: textures.ruinStone,
      normalMap: textures.ruinStoneNormal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: textures.ruinStoneRoughness,
      roughness: 0.96,
      metalness: 0.02,
    })
  );

  const cliffRock = reg(
    new THREE.MeshStandardMaterial({
      color: 0x5c6454,
      map: textures.ruinStone,
      normalMap: textures.ruinStoneNormal,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: textures.ruinStoneRoughness,
      roughness: 0.95,
      metalness: 0.03,
      flatShading: false,
    })
  );

  const fallenRubble = reg(
    new THREE.MeshStandardMaterial({
      color: 0x7a7e6e,
      map: textures.ruinStone,
      normalMap: textures.ruinStoneNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const jungleGround = reg(
    new THREE.MeshStandardMaterial({
      map: textures.jungleGround,
      normalMap: textures.jungleGroundNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: textures.jungleGroundRoughness,
      roughness: 0.98,
      metalness: 0.0,
      vertexColors: true,
    })
  );

  const water = reg(
    new THREE.MeshPhysicalMaterial({
      map: textures.waterRipple,
      normalMap: textures.waterNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0x1a7f8a,
      roughness: 0.12,
      metalness: 0.14,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: isSoftwareGl ? 0.86 : 0.92,
    })
  );

  const waterfallFoam = reg(
    new THREE.MeshStandardMaterial({
      color: 0xdff9ff,
      emissive: 0x266570,
      emissiveIntensity: 0.3,
      roughness: 0.32,
      metalness: 0.0,
      transparent: true,
      opacity: 0.84,
    })
  );

  const bark = reg(
    new THREE.MeshStandardMaterial({
      map: textures.bark,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const foliageDark = reg(
    new THREE.MeshStandardMaterial({
      color: 0x245628,
      roughness: 0.78,
      metalness: 0.0,
    })
  );

  const foliageBright = reg(
    new THREE.MeshStandardMaterial({
      color: 0x458b35,
      roughness: 0.72,
      metalness: 0.0,
    })
  );

  const leafCanopy = reg(
    new THREE.MeshStandardMaterial({
      color: 0x9fc282,
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.02,
    })
  );
  attachWindSway(leafCanopy, envTimeUniform, 0.065, 1.85, 0.65);

  const palmLeaf = reg(
    new THREE.MeshStandardMaterial({
      color: 0xa4c97e,
      map: textures.palmFrond,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  attachWindSway(palmLeaf, envTimeUniform, 0.085, 2.1, 0.25);

  const fernLeaf = reg(
    new THREE.MeshStandardMaterial({
      color: 0x9ac472,
      map: textures.palmFrond,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.66,
      metalness: 0.0,
    })
  );
  attachWindSway(fernLeaf, envTimeUniform, 0.065, 2.35, 0.0);

  const forestFloorGrass = reg(
    new THREE.MeshStandardMaterial({
      color: 0x8db564,
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.74,
      metalness: 0.0,
    })
  );
  attachWindSway(forestFloorGrass, envTimeUniform, 0.048, 2.6, 0.0);

  const vine = reg(
    new THREE.MeshStandardMaterial({
      color: 0x2c6629,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.82,
      metalness: 0.0,
    })
  );

  const distantMountain = reg(
    new THREE.MeshStandardMaterial({
      color: 0x223b2c,
      roughness: 0.96,
      metalness: 0.0,
      vertexColors: true,
    })
  );

  const sunShaft = reg(
    new THREE.MeshBasicMaterial({
      color: 0xffe8a6,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  const mistSheet = reg(
    new THREE.MeshBasicMaterial({
      map: textures.mistSprite,
      color: 0xcbe8dc,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const birdSilhouette = reg(
    new THREE.MeshBasicMaterial({
      color: 0x16241d,
      side: THREE.DoubleSide,
    })
  );

  const goldCoin = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xffc83d,
      emissive: 0x4a2c00,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.5,
    })
  );

  const goldRim = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x3b1e00,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.85,
    })
  );

  const gemEmerald = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.65,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    })
  );

  const gemRuby = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0x9f1239,
      emissiveIntensity: 0.6,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    })
  );

  const flameCore = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfff0a0,
      emissive: 0xff9a1f,
      emissiveIntensity: 2.2,
      roughness: 0.3,
      metalness: 0.0,
    })
  );

  const flameOuter = reg(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff3d00,
      emissiveIntensity: 1.5,
      roughness: 0.4,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85,
    })
  );

  const charcoal = reg(
    new THREE.MeshStandardMaterial({
      color: 0x2a2422,
      roughness: 0.92,
      metalness: 0.08,
    })
  );

  // Realistic Nathan Human Character materials matching reference screenshot
  const skin = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe2b393,
      roughness: 0.56,
      metalness: 0.0,
    })
  );

  const skinShade = reg(
    new THREE.MeshStandardMaterial({
      color: 0xc99272,
      roughness: 0.62,
      metalness: 0.0,
    })
  );

  const hair = reg(
    new THREE.MeshStandardMaterial({
      color: 0x4b3425,
      roughness: 0.82,
      metalness: 0.04,
    })
  );

  const beard = reg(
    new THREE.MeshStandardMaterial({
      color: 0x563e2d,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const eyeWhite = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.0,
    })
  );

  const eyeIris = reg(
    new THREE.MeshStandardMaterial({
      color: 0x453528,
      roughness: 0.14,
      metalness: 0.08,
    })
  );

  const shirt = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fa,
      map: textures.heatherShirt,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const tunic = reg(
    new THREE.MeshStandardMaterial({
      color: 0xb0bac5,
      map: textures.heatherShirt,
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  const leather = reg(
    new THREE.MeshStandardMaterial({
      color: 0x241a15,
      roughness: 0.44,
      metalness: 0.14,
    })
  );

  const silverWatch = reg(
    new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const sneakerUpper = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.sneaker,
      roughness: 0.58,
      metalness: 0.04,
    })
  );

  const sneakerSole = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe6eaef,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  const bootRubber = reg(
    new THREE.MeshStandardMaterial({
      color: 0x181a1e,
      roughness: 0.9,
      metalness: 0.02,
    })
  );

  const scarf = reg(
    new THREE.MeshStandardMaterial({
      color: 0xb8c2cd,
      roughness: 0.85,
      metalness: 0.0,
    })
  );

  const pants = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.denimJeans,
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const hat = reg(
    new THREE.MeshStandardMaterial({
      color: 0x4b3425,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  // Chasing Monster Materials
  const monsterBody = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1f1924,
      roughness: 0.88,
      metalness: 0.08,
    })
  );

  const monsterArmor = reg(
    new THREE.MeshStandardMaterial({
      color: 0x4a5248,
      map: textures.ruinStone,
      normalMap: textures.ruinStoneNormal,
      roughness: 0.92,
      metalness: 0.05,
    })
  );

  const monsterEye = reg(
    new THREE.MeshStandardMaterial({
      color: 0xff3b1f,
      emissive: 0xff2200,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    })
  );

  const magnetRed = reg(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.65,
    })
  );

  const magnetSteel = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.92,
      clearcoat: 0.6,
    })
  );

  const shieldCrystal = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.6,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    })
  );

  const boostAmber = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    })
  );

  const multiplierViolet = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xc084fc,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.55,
      clearcoat: 1.0,
    })
  );

  const coinBonusGold = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      emissive: 0xca8a04,
      emissiveIntensity: 0.75,
      roughness: 0.16,
      metalness: 0.9,
      clearcoat: 0.8,
    })
  );

  const contactShadow = reg(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );

  return {
    stonePath,
    bridgeWood,
    ruinStone,
    mossStone,
    cliffRock,
    fallenRubble,
    jungleGround,
    water,
    waterfallFoam,
    bark,
    foliageDark,
    foliageBright,
    leafCanopy,
    palmLeaf,
    fernLeaf,
    forestFloorGrass,
    vine,
    distantMountain,
    sunShaft,
    mistSheet,
    birdSilhouette,
    goldCoin,
    goldRim,
    gemEmerald,
    gemRuby,
    flameCore,
    flameOuter,
    charcoal,
    skin,
    skinShade,
    hair,
    beard,
    eyeWhite,
    eyeIris,
    shirt,
    tunic,
    leather,
    silverWatch,
    sneakerUpper,
    sneakerSole,
    bootRubber,
    scarf,
    pants,
    hat,
    monsterBody,
    monsterArmor,
    monsterEye,
    magnetRed,
    magnetSteel,
    shieldCrystal,
    boostAmber,
    multiplierViolet,
    coinBonusGold,
    contactShadow,
    updateEnvironmentTime: (elapsed: number) => {
      envTimeUniform.value = elapsed;
    },
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
