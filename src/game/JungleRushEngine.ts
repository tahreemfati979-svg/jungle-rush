import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import {
  AtmosphericSkyDome,
  createAtmosphericSkyDome,
  createContouredTerrainGeometry,
  createWeatheredCurbGeometry,
  JungleAtmosphereSystem,
  JungleScenerySystem,
} from './environmentScenery';
import {
  createAncientStatue,
  createCoinModel,
  createCornerGateway,
  createGemModel,
  createMonsterRig,
  createObstacleMesh,
  createPowerUpModel,
  createTempleArch,
  createTorchPillar,
  createWaterfallCliff,
  GeometryPool,
  MonsterRig,
  ObstacleInstance,
  ObstacleKind,
} from './models';
import {
  CharacterAnimState,
  createHumanCharacter,
  HumanCharacterRig,
} from './humanCharacter';
import {
  clearStoredModelAsset,
  getWorkspaceModelAsset,
  loadNathanRigFromBuffer,
  loadNathanRigFromUrl,
  loadStoredModelAsset,
  saveStoredModelAsset,
} from './nathanModelLoader';
import { saveRunResult } from './storage';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  ActivePowerUp,
  BIOME_LABELS,
  BiomeType,
  GameStatus,
  HudSnapshot,
  MilestoneBanner,
  POWERUP_INFO,
  PowerUpType,
} from './types';

const LANE_X = [-2.3, 0, 2.3] as const;
const SEGMENT_LENGTH = 24;
const SEGMENT_COUNT = 8;
const TRACK_WIDTH = 7.4;

const BASE_FOV = 62;
const BOOST_FOV = 74;
const JUMP_VELOCITY = 13.6;
const GRAVITY = 35.5;
const SLIDE_DURATION = 0.68;

const BIOME_ORDER: BiomeType[] = [
  'temple_courtyard',
  'canopy_bridge',
  'sunken_sanctuary',
  'torch_catacomb',
];

const BIOME_ATMOSPHERE: Record<
  BiomeType,
  {
    zenith: number;
    horizon: number;
    fog: number;
    fogDensity: number;
    sun: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
    torchIntensity: number;
  }
> = {
  temple_courtyard: {
    zenith: 0x16382b,
    horizon: 0x355c40,
    fog: 0x264832,
    fogDensity: 0.0088,
    sun: 0xffe2a3,
    sunIntensity: 2.55,
    hemiSky: 0x9bd9bc,
    hemiGround: 0x24301a,
    torchIntensity: 0.85,
  },
  canopy_bridge: {
    zenith: 0x133330,
    horizon: 0x2d5a4c,
    fog: 0x20473b,
    fogDensity: 0.0082,
    sun: 0xdff7bd,
    sunIntensity: 2.35,
    hemiSky: 0x95dec8,
    hemiGround: 0x1d2b1c,
    torchIntensity: 0.0,
  },
  sunken_sanctuary: {
    zenith: 0x102c34,
    horizon: 0x224c50,
    fog: 0x183c40,
    fogDensity: 0.0094,
    sun: 0xc5f4eb,
    sunIntensity: 2.15,
    hemiSky: 0x8ad6d4,
    hemiGround: 0x162924,
    torchIntensity: 0.25,
  },
  torch_catacomb: {
    zenith: 0x11151c,
    horizon: 0x26232a,
    fog: 0x1a1920,
    fogDensity: 0.0108,
    sun: 0xffb870,
    sunIntensity: 1.75,
    hemiSky: 0x62738c,
    hemiGround: 0x1a1510,
    torchIntensity: 2.4,
  },
};

interface PitWindow {
  lanes: boolean[];
  zStart: number;
  zEnd: number;
}

interface ObstacleSlot {
  active: boolean;
  lane: number;
  localZ: number;
  kind: ObstacleKind;
  minY: number;
  maxY: number;
  halfZ: number;
  halfX: number;
  smashed: boolean;
  smashVy: number;
  smashVx: number;
  smashRot: number;
  instance: ObstacleInstance;
}

interface CoinSlot {
  active: boolean;
  collected: boolean;
  lane: number;
  localZ: number;
  baseY: number;
  magnetized: boolean;
  mesh: THREE.Group;
}

interface GemSlot {
  active: boolean;
  collected: boolean;
  lane: number;
  localZ: number;
  baseY: number;
  mesh: THREE.Group;
}

interface PowerUpSlot {
  active: boolean;
  collected: boolean;
  lane: number;
  localZ: number;
  baseY: number;
  type: PowerUpType;
  mesh: THREE.Group;
}

interface TrackSegment {
  group: THREE.Group;
  z: number;
  biome: BiomeType;
  solidDeck: THREE.Group;
  splitDeck: THREE.Group;
  laneStrips: THREE.Mesh[];
  bridgeRails: THREE.Group;
  waterPlane: THREE.Mesh;
  sideTerrain: THREE.Group;
  archGroup: THREE.Group;
  waterfallLeft: THREE.Group;
  statueRight: THREE.Group;
  cornerLeft: THREE.Group;
  cornerRight: THREE.Group;
  turnDir: 'left' | 'right' | null;
  turnResolved: boolean;
  torches: { group: THREE.Group; flame: THREE.Mesh }[];
  pitWindow: PitWindow | null;
  obstacles: ObstacleSlot[];
  coins: CoinSlot[];
  gems: GemSlot[];
  powerUps: PowerUpSlot[];
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

const _vecA = new THREE.Vector3();
const _colorTarget = new THREE.Color();
const _sunColorTarget = new THREE.Color();
const _zenithTarget = new THREE.Color();
const _horizonTarget = new THREE.Color();
const _hemiSkyTarget = new THREE.Color();
const _hemiGroundTarget = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (snapshot: HudSnapshot) => void;
  onRecordsChanged: () => void;
  onLoadProgress?: (progress: number) => void;
  onCharacterChanged?: (info: { modelName: string; isExternalModel: boolean }) => void;
}

export class JungleRushEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private textures: ProceduralTextures;
  private mats: MaterialLibrary;
  private geos: GeometryPool;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private torchLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private skyDome: AtmosphericSkyDome;
  private scenery: JungleScenerySystem;
  private atmosphere: JungleAtmosphereSystem;
  private horizonBiome: BiomeType = 'temple_courtyard';

  private player: HumanCharacterRig;
  private menuBench: THREE.Group;
  private menuPhaseTime = 0;
  private menuSpeed = 0;
  private monster: MonsterRig;
  private segments: TrackSegment[] = [];

  private ambientPoints: THREE.Points;
  private ambientGeo: THREE.BufferGeometry;
  private ambientMat: THREE.PointsMaterial;
  private burstPoints: THREE.Points;
  private burstGeo: THREE.BufferGeometry;
  private burstMat: THREE.PointsMaterial;
  private burstPool: BurstParticle[] = [];

  private disposed = false;
  private rafId = 0;
  private timeoutId = 0;
  private pendingSync: WebGLSync | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private hitstopTimer = 0;

  private status: GameStatus = 'menu';
  private lane = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private isGrounded = true;
  private jumpBufferTimer = 0;
  private slideTimer = 0;
  private fastFallQueued = false;
  private fallingInPit = false;
  private fallTimer = 0;
  private invulnTimer = 0;
  private lastStepSide = 0;

  private monsterDanger = 0.22; // 0..1 (higher = closer behind player)
  private monsterCycle = 0;
  private cameraTurnAngle = 0; // smooth 90-degree turn swing decay
  private camBaseX = 0;
  private camBaseY = 4.35;

  private speed = 14.5;
  private distance = 0;
  private score = 0;
  private coins = 0;
  private gems = 0;
  private coinCombo = 0;
  private coinComboTimer = 0;
  private deathReason = '';
  private isNewBest = false;

  private currentBiome: BiomeType = 'temple_courtyard';
  private nextMilestoneDist = 250;
  private milestoneBanner: MilestoneBanner | null = null;
  private milestoneTimer = 0;
  private milestoneSeq = 1;

  private powerUps: Map<PowerUpType, number> = new Map();
  private segmentsSpawned = 0;
  private lastHazardDistance = 24;
  private nextCornerSegment = 6;

  private shakeMagnitude = 0;
  private hudEmitAccum = 0;
  private lastHudDiscreteSig = '';

  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onResizeBound: () => void;
  private onOrientationChangeBound: () => void;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.callbacks.onLoadProgress?.(15);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initialAtmo = BIOME_ATMOSPHERE.temple_courtyard;
    this.scene.background = new THREE.Color(initialAtmo.horizon);
    this.fog = new THREE.FogExp2(initialAtmo.fog, initialAtmo.fogDensity);
    this.scene.fog = this.fog;

    const aspect = width / Math.max(1, height);
    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV + (aspect < 1 ? Math.min(22, (1 - aspect) * 38) : 0),
      aspect,
      0.1,
      260
    );
    this.camera.position.set(0, 4.4, 7.6);
    this.camera.lookAt(0, 1.4, -6);

    this.skyDome = createAtmosphericSkyDome();
    this.skyDome.setColors(
      _zenithTarget.setHex(initialAtmo.zenith),
      _horizonTarget.setHex(initialAtmo.horizon),
      _sunColorTarget.setHex(initialAtmo.sun)
    );
    this.scene.add(this.skyDome.mesh);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();
    this.callbacks.onLoadProgress?.(38);

    this.hemiLight = new THREE.HemisphereLight(
      initialAtmo.hemiSky,
      initialAtmo.hemiGround,
      0.92
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      initialAtmo.sun,
      initialAtmo.sunIntensity
    );
    this.sunLight.position.set(18, 30, 10);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 85;
      const d = 24;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0004;
      this.sunLight.shadow.normalBias = 0.025;
      this.sunLight.shadow.radius = 2.5;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x52c4a8, 0.72);
    this.rimLight.position.set(-14, 10, -24);
    this.scene.add(this.rimLight);

    this.torchLight = new THREE.PointLight(0xff9b42, initialAtmo.torchIntensity, 28, 1.5);
    this.torchLight.position.set(0, 3.2, -5.5);
    this.scene.add(this.torchLight);

    this.geos = new GeometryPool();
    this.textures = createProceduralTextures(this.renderer);
    this.mats = createMaterialLibrary(this.textures, this.isSoftwareGl);
    this.callbacks.onLoadProgress?.(60);

    // Realistic Skeletal Human Explorer + Chasing Temple Guardian Beast
    this.player = createHumanCharacter(this.mats, this.geos);
    this.scene.add(this.player.root);

    // Carved stone temple bench visible in Menu Showcase for sitting/standing
    this.menuBench = new THREE.Group();
    const benchTop = new THREE.Mesh(
      this.geos.track(new THREE.BoxGeometry(1.16, 0.1, 0.54)),
      this.mats.mossStone
    );
    benchTop.position.y = 0.36;
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    const benchLegGeo = this.geos.track(new THREE.BoxGeometry(0.18, 0.31, 0.44));
    const legL = new THREE.Mesh(benchLegGeo, this.mats.ruinStone);
    legL.position.set(-0.4, 0.155, 0);
    legL.castShadow = true;
    legL.receiveShadow = true;
    const legR = new THREE.Mesh(benchLegGeo, this.mats.ruinStone);
    legR.position.set(0.4, 0.155, 0);
    legR.castShadow = true;
    legR.receiveShadow = true;
    this.menuBench.add(benchTop, legL, legR);
    this.menuBench.position.set(0, 0, 0.18);
    this.scene.add(this.menuBench);

    this.monster = createMonsterRig(this.mats, this.geos);
    this.monster.root.position.set(0, 0, 6.2);
    this.scene.add(this.monster.root);

    const ambientCount = 90;
    const ambPos = new Float32Array(ambientCount * 3);
    for (let i = 0; i < ambientCount; i++) {
      ambPos[i * 3] = (Math.random() - 0.5) * 26;
      ambPos[i * 3 + 1] = 0.6 + Math.random() * 7.5;
      ambPos[i * 3 + 2] = 6 - Math.random() * 95;
    }
    this.ambientGeo = new THREE.BufferGeometry();
    this.ambientGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
    this.ambientMat = new THREE.PointsMaterial({
      size: 0.32,
      map: this.textures.particleGlow,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(this.ambientGeo, this.ambientMat);
    this.ambientPoints.frustumCulled = false;
    this.scene.add(this.ambientPoints);

    const burstCount = 120;
    const bPos = new Float32Array(burstCount * 3);
    const bCol = new Float32Array(burstCount * 3);
    for (let i = 0; i < burstCount; i++) {
      bPos[i * 3 + 1] = -999;
      this.burstPool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        r: 1,
        g: 0.85,
        b: 0.3,
      });
    }
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
    this.burstMat = new THREE.PointsMaterial({
      size: 0.44,
      map: this.textures.particleGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);

    this.scenery = new JungleScenerySystem(this.mats);
    this.scene.add(this.scenery.group);

    this.atmosphere = new JungleAtmosphereSystem(this.mats, this.textures);
    this.scene.add(this.atmosphere.group);

    this.initSegments();
    this.callbacks.onLoadProgress?.(85);
    this.resetWorldForMenu();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.callbacks.onLoadProgress?.(100);
    this.callbacks.onCharacterChanged?.(this.getCharacterInfo());
    void this.tryLoadSavedOrWorkspaceNathan();

    this.onResizeBound = () => this.handleResize();
    this.onOrientationChangeBound = () => {
      window.setTimeout(() => this.handleResize(), 60);
    };
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onOrientationChangeBound);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.cancelNextFrame();
    };
    this.onContextRestoredBound = () => {
      this.lastTime = performance.now();
      if (this.status === 'paused') {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.scheduleNextFrame();
      }
    };
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLostBound
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound
    );

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private initSegments(): void {
    const obstacleKinds: ObstacleKind[] = [
      'fallen_log',
      'large_rock',
      'stone_block',
      'fire_trap',
      'low_barrier',
      'hanging_branch',
      'temple_gate',
    ];

    for (let s = 0; s < SEGMENT_COUNT; s++) {
      const group = new THREE.Group();

      const solidDeck = new THREE.Group();
      const deckMesh = new THREE.Mesh(
        this.geos.track(new THREE.BoxGeometry(TRACK_WIDTH, 0.5, SEGMENT_LENGTH)),
        this.mats.stonePath
      );
      deckMesh.position.y = -0.25;
      deckMesh.receiveShadow = true;
      solidDeck.add(deckMesh);

      const curbGeo = this.geos.track(
        createWeatheredCurbGeometry(SEGMENT_LENGTH)
      );
      const curbL = new THREE.Mesh(curbGeo, this.mats.mossStone);
      curbL.position.set(-TRACK_WIDTH / 2 - 0.17, 0.08, 0);
      curbL.receiveShadow = true;
      curbL.castShadow = true;
      const curbR = new THREE.Mesh(curbGeo, this.mats.mossStone);
      curbR.position.set(TRACK_WIDTH / 2 + 0.17, 0.08, 0);
      curbR.receiveShadow = true;
      curbR.castShadow = true;
      solidDeck.add(curbL, curbR);
      group.add(solidDeck);

      const splitDeck = new THREE.Group();
      const slabLen = 9.5;
      const slabGeo = this.geos.track(
        new THREE.BoxGeometry(TRACK_WIDTH, 0.5, slabLen)
      );
      const frontSlab = new THREE.Mesh(slabGeo, this.mats.stonePath);
      frontSlab.position.set(0, -0.25, 7.25);
      frontSlab.receiveShadow = true;
      const backSlab = new THREE.Mesh(slabGeo, this.mats.stonePath);
      backSlab.position.set(0, -0.25, -7.25);
      backSlab.receiveShadow = true;
      splitDeck.add(frontSlab, backSlab);

      const laneStrips: THREE.Mesh[] = [];
      const stripGeo = this.geos.track(new THREE.BoxGeometry(2.35, 0.5, 5.0));
      for (let l = 0; l < 3; l++) {
        const strip = new THREE.Mesh(stripGeo, this.mats.bridgeWood);
        strip.position.set(LANE_X[l], -0.25, 0);
        strip.receiveShadow = true;
        splitDeck.add(strip);
        laneStrips.push(strip);
      }
      const splitCurbL = new THREE.Mesh(curbGeo, this.mats.mossStone);
      splitCurbL.position.set(-TRACK_WIDTH / 2 - 0.17, 0.08, 0);
      const splitCurbR = new THREE.Mesh(curbGeo, this.mats.mossStone);
      splitCurbR.position.set(TRACK_WIDTH / 2 + 0.17, 0.08, 0);
      splitDeck.add(splitCurbL, splitCurbR);
      splitDeck.visible = false;
      group.add(splitDeck);

      const bridgeRails = new THREE.Group();
      const railPostGeo = this.geos.track(
        new THREE.CylinderGeometry(0.11, 0.13, 1.3, 7)
      );
      const ropeGeo = this.geos.track(
        new THREE.CylinderGeometry(0.045, 0.045, SEGMENT_LENGTH, 6)
      );
      ropeGeo.rotateX(Math.PI / 2);
      for (const side of [-1, 1]) {
        const x = side * (TRACK_WIDTH / 2 + 0.18);
        for (let z = -9; z <= 9; z += 6) {
          const post = new THREE.Mesh(railPostGeo, this.mats.bark);
          post.position.set(x, 0.65, z);
          bridgeRails.add(post);
        }
        const rope = new THREE.Mesh(ropeGeo, this.mats.tunic);
        rope.position.set(x, 1.1, 0);
        bridgeRails.add(rope);
      }
      bridgeRails.visible = false;
      group.add(bridgeRails);

      const waterPlane = new THREE.Mesh(
        this.geos.track(new THREE.PlaneGeometry(78, SEGMENT_LENGTH + 0.5)),
        this.mats.water
      );
      waterPlane.rotation.x = -Math.PI / 2;
      waterPlane.position.set(0, -2.6, 0);
      group.add(waterPlane);

      const sideTerrain = new THREE.Group();
      const bankGeoL = this.geos.track(
        createContouredTerrainGeometry(-1, SEGMENT_LENGTH)
      );
      const bankL = new THREE.Mesh(bankGeoL, this.mats.jungleGround);
      bankL.receiveShadow = true;
      const bankGeoR = this.geos.track(
        createContouredTerrainGeometry(1, SEGMENT_LENGTH)
      );
      const bankR = new THREE.Mesh(bankGeoR, this.mats.jungleGround);
      bankR.receiveShadow = true;
      sideTerrain.add(bankL, bankR);
      group.add(sideTerrain);

      const archGroup = createTempleArch(this.mats, this.geos);
      archGroup.visible = false;
      group.add(archGroup);

      const waterfallLeft = createWaterfallCliff(this.mats, this.geos);
      waterfallLeft.position.set(-12.5, 0, 0);
      waterfallLeft.visible = false;
      group.add(waterfallLeft);

      const statueRight = createAncientStatue(this.mats, this.geos);
      statueRight.position.set(5.6, 0, 0);
      statueRight.rotation.y = -Math.PI / 2;
      statueRight.visible = false;
      group.add(statueRight);

      const cornerLeft = createCornerGateway('left', this.mats, this.geos);
      cornerLeft.visible = false;
      group.add(cornerLeft);

      const cornerRight = createCornerGateway('right', this.mats, this.geos);
      cornerRight.visible = false;
      group.add(cornerRight);

      const torches: { group: THREE.Group; flame: THREE.Mesh }[] = [];
      for (const side of [-1, 1]) {
        const t = createTorchPillar(this.mats, this.geos);
        t.group.position.set(side * 4.5, 0, 0);
        t.group.visible = false;
        group.add(t.group);
        torches.push(t);
      }

      const obstacles: ObstacleSlot[] = [];
      for (let o = 0; o < 4; o++) {
        const kind = obstacleKinds[(s + o) % obstacleKinds.length];
        const instance = createObstacleMesh(kind, this.mats, this.geos);
        instance.mesh.visible = false;
        group.add(instance.mesh);
        obstacles.push({
          active: false,
          lane: 1,
          localZ: 0,
          kind,
          minY: 0,
          maxY: 1,
          halfZ: 0.5,
          halfX: 0.75,
          smashed: false,
          smashVy: 0,
          smashVx: 0,
          smashRot: 0,
          instance,
        });
      }

      const coins: CoinSlot[] = [];
      for (let c = 0; c < 12; c++) {
        const mesh = createCoinModel(this.mats, this.geos);
        mesh.visible = false;
        group.add(mesh);
        coins.push({
          active: false,
          collected: false,
          lane: 1,
          localZ: 0,
          baseY: 0.9,
          magnetized: false,
          mesh,
        });
      }

      const gems: GemSlot[] = [];
      for (let g = 0; g < 2; g++) {
        const mesh = createGemModel(g % 2 === 0, this.mats, this.geos);
        mesh.visible = false;
        group.add(mesh);
        gems.push({
          active: false,
          collected: false,
          lane: 1,
          localZ: 0,
          baseY: 1.15,
          mesh,
        });
      }

      const powerUps: PowerUpSlot[] = [];
      const types: PowerUpType[] = [
        'magnet',
        'shield',
        'boost',
        'multiplier',
        'coin_bonus',
      ];
      for (const pt of types) {
        const mesh = createPowerUpModel(pt, this.mats, this.geos);
        mesh.visible = false;
        group.add(mesh);
        powerUps.push({
          active: false,
          collected: false,
          lane: 1,
          localZ: 0,
          baseY: 1.15,
          type: pt,
          mesh,
        });
      }

      this.scene.add(group);
      this.segments.push({
        group,
        z: -s * SEGMENT_LENGTH,
        biome: 'temple_courtyard',
        solidDeck,
        splitDeck,
        laneStrips,
        bridgeRails,
        waterPlane,
        sideTerrain,
        archGroup,
        waterfallLeft,
        statueRight,
        cornerLeft,
        cornerRight,
        turnDir: null,
        turnResolved: false,
        torches,
        pitWindow: null,
        obstacles,
        coins,
        gems,
        powerUps,
      });
    }
  }

  private getAspectFovOffset(): number {
    const aspect = this.camera.aspect || 1;
    return aspect < 1 ? Math.min(22, (1 - aspect) * 38) : 0;
  }

  private applyBiomeAtmosphereImmediate(biome: BiomeType): void {
    const atmo = BIOME_ATMOSPHERE[biome];
    (this.scene.background as THREE.Color).setHex(atmo.horizon);
    this.fog.color.setHex(atmo.fog);
    this.fog.density = atmo.fogDensity;
    this.sunLight.color.setHex(atmo.sun);
    this.sunLight.intensity = atmo.sunIntensity;
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);
    this.torchLight.intensity = atmo.torchIntensity;
    this.torchLight.position.x = 0;
    this.skyDome.setColors(
      _zenithTarget.setHex(atmo.zenith),
      _horizonTarget.setHex(atmo.horizon),
      _sunColorTarget.setHex(atmo.sun)
    );
    this.atmosphere.resetBiome(biome, this.mats);
  }

  private resetWorldForMenu(): void {
    this.status = 'menu';
    this.resetRunState();
    this.menuPhaseTime = 0;
    this.menuSpeed = 0;
    this.menuBench.visible = true;
    this.menuBench.position.set(0, 0, 0.18);
    this.player.transitionTo('sit', 0.05, true);
    this.player.update(0.016, this.elapsed);
    this.lastTime = performance.now();
    this.scheduleNextFrame();
    this.emitHud();
  }

  private resetRunState(): void {
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.jumpBufferTimer = 0;
    this.slideTimer = 0;
    this.fastFallQueued = false;
    this.fallingInPit = false;
    this.fallTimer = 0;
    this.invulnTimer = 0;
    this.lastStepSide = 0;

    this.monsterDanger = 0.25;
    this.monsterCycle = 0;
    this.cameraTurnAngle = 0;
    this.camBaseX = 0;
    this.camBaseY = 4.35;

    this.speed = 14.5;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.gems = 0;
    this.coinCombo = 0;
    this.coinComboTimer = 0;
    this.deathReason = '';
    this.isNewBest = false;
    this.hitstopTimer = 0;
    this.shakeMagnitude = 0;
    this.hudEmitAccum = 0;
    this.lastHudDiscreteSig = '';

    this.currentBiome = 'temple_courtyard';
    this.horizonBiome = 'temple_courtyard';
    this.scenery.populateInitial('temple_courtyard');
    this.applyBiomeAtmosphereImmediate('temple_courtyard');
    this.nextMilestoneDist = 250;
    this.milestoneBanner = null;
    this.milestoneTimer = 0;

    this.powerUps.clear();
    this.segmentsSpawned = 0;
    this.lastHazardDistance = 24;
    this.nextCornerSegment = 7;

    const bPos = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
    const bpArr = bPos.array as Float32Array;
    for (let i = 0; i < this.burstPool.length; i++) {
      this.burstPool[i].active = false;
      bpArr[i * 3 + 1] = -999;
    }
    bPos.needsUpdate = true;

    this.player.root.position.set(0, 0, 0);
    this.player.root.rotation.set(0, 0, 0);
    this.player.characterGroup.visible = true;
    this.player.contactShadow.visible = true;
    this.player.contactShadow.position.y = 0.025;
    this.player.contactShadow.scale.setScalar(1);
    this.player.shieldAura.visible = false;
    this.player.magnetRing.visible = false;
    this.player.boostAura.visible = false;

    this.monster.root.position.set(0, 0, 6.4);
    this.monster.root.visible = true;

    this.camera.fov = BASE_FOV + this.getAspectFovOffset();
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 4.35, 7.4);
    this.camera.lookAt(0, 1.35, -7.5);

    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      seg.z = -i * SEGMENT_LENGTH;
      seg.group.position.z = seg.z;
      this.configureSegment(seg, i < 3);
    }
  }

  public startRun(): void {
    if (this.disposed) return;
    audioEngine.unlock();
    audioEngine.playButton();
    audioEngine.startAmbience();
    audioEngine.startMusic();
    this.menuBench.visible = false;
    this.resetRunState();
    this.status = 'playing';
    this.player.setRunSpeedScale(this.speed);
    this.player.transitionTo('run', 0.16, true);
    this.pushMilestone('Temple Escape!', 'Outrun the Temple Guardian', 'gold');
    this.lastTime = performance.now();
    this.scheduleNextFrame();
    this.emitHud();
  }

  public pause(): void {
    if (this.status !== 'playing' || this.disposed) return;
    this.status = 'paused';
    this.cancelNextFrame();
    this.renderer.render(this.scene, this.camera);
    audioEngine.playButton();
    audioEngine.stopAmbience();
    audioEngine.stopMusic();
    this.emitHud();
  }

  public resume(): void {
    if (this.status !== 'paused' || this.disposed) return;
    audioEngine.unlock();
    audioEngine.playButton();
    audioEngine.startAmbience();
    audioEngine.startMusic();
    this.status = 'playing';
    this.lastTime = performance.now();
    this.scheduleNextFrame();
    this.emitHud();
  }

  public returnToMenu(): void {
    if (this.disposed) return;
    audioEngine.playButton();
    audioEngine.stopAmbience();
    audioEngine.stopMusic();
    this.resetWorldForMenu();
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  private getActiveTurnSegment(): TrackSegment | null {
    for (const seg of this.segments) {
      if (seg.turnDir && !seg.turnResolved && seg.z >= -6 && seg.z <= 5.5) {
        return seg;
      }
    }
    return null;
  }

  private getApproachingTurnDirection(): 'left' | 'right' | null {
    for (const seg of this.segments) {
      if (seg.turnDir && !seg.turnResolved && seg.z >= -22 && seg.z <= 5.5) {
        return seg.turnDir;
      }
    }
    return null;
  }

  private executeCornerTurn(seg: TrackSegment): void {
    seg.turnResolved = true;
    const dir = seg.turnDir!;
    seg.cornerLeft.visible = false;
    seg.cornerRight.visible = false;
    // Clear slide crouch before turning so visual pose and collision height match
    this.slideTimer = 0;
    this.fastFallQueued = false;
    // Smooth camera corner swing & natural corner turn animation
    this.cameraTurnAngle = dir === 'left' ? 0.85 : -0.85;
    this.player.transitionTo(
      dir === 'left' ? 'turnLeft' : 'turnRight',
      0.08,
      true
    );
    this.score += 120 * (this.powerUps.has('multiplier') ? 2 : 1);
    audioEngine.playTurn();
    this.spawnBurst(this.playerX, 0.8, 0, 12, 1.0, 0.85, 0.35);
    this.pushMilestone(
      dir === 'left' ? 'Sharp Left Turn!' : 'Sharp Right Turn!',
      '+120 Corner Bonus',
      'amber'
    );
  }

  public moveLeft(): void {
    if (this.status !== 'playing' || this.fallingInPit) return;
    const turnSeg = this.getActiveTurnSegment();
    if (turnSeg && turnSeg.turnDir === 'left') {
      this.executeCornerTurn(turnSeg);
      return;
    }
    if (this.lane > 0) {
      this.lane -= 1;
      audioEngine.playLaneSwitch();
    }
  }

  public moveRight(): void {
    if (this.status !== 'playing' || this.fallingInPit) return;
    const turnSeg = this.getActiveTurnSegment();
    if (turnSeg && turnSeg.turnDir === 'right') {
      this.executeCornerTurn(turnSeg);
      return;
    }
    if (this.lane < 2) {
      this.lane += 1;
      audioEngine.playLaneSwitch();
    }
  }

  public jump(): void {
    if (this.status !== 'playing' || this.fallingInPit) return;
    if (this.isGrounded) {
      this.executeJump();
    } else {
      this.fastFallQueued = false;
      this.jumpBufferTimer = 0.16;
    }
  }

  private executeJump(): void {
    this.isGrounded = false;
    this.playerVy = JUMP_VELOCITY;
    this.slideTimer = 0;
    this.fastFallQueued = false;
    this.jumpBufferTimer = 0;
    this.player.transitionTo('jump', 0.08, true);
    audioEngine.playJump();
    this.spawnBurst(this.playerX, 0.15, 0, 8, 0.78, 0.74, 0.52);
  }

  public slide(): void {
    if (this.status !== 'playing' || this.fallingInPit) return;
    if (!this.isGrounded) {
      this.playerVy = Math.min(this.playerVy, -18);
      this.fastFallQueued = true;
      this.jumpBufferTimer = 0;
      return;
    }
    this.executeSlide();
  }

  private executeSlide(): void {
    if (this.slideTimer > 0.14) return;
    audioEngine.playSlide();
    this.spawnBurst(this.playerX, 0.2, 0.2, 7, 0.65, 0.6, 0.45);
    this.player.transitionTo('slide', 0.08, true);
    this.slideTimer = SLIDE_DURATION;
    this.fastFallQueued = false;
  }

  private pushMilestone(
    title: string,
    subtitle: string,
    accent: MilestoneBanner['accent']
  ): void {
    this.milestoneBanner = {
      id: this.milestoneSeq++,
      title,
      subtitle,
      accent,
    };
    this.milestoneTimer = 2.6;
  }

  private configureSegment(seg: TrackSegment, safeStart: boolean): void {
    const segIdx = this.segmentsSpawned++;
    const segDist = segIdx * SEGMENT_LENGTH;
    const biomeIdx = Math.floor(segDist / 220) % BIOME_ORDER.length;
    const biome = BIOME_ORDER[biomeIdx];
    seg.biome = biome;
    this.horizonBiome = biome;

    seg.pitWindow = null;
    seg.turnDir = null;
    seg.turnResolved = false;
    seg.cornerLeft.visible = false;
    seg.cornerRight.visible = false;

    seg.obstacles.forEach((o) => {
      o.active = false;
      o.smashed = false;
      o.instance.mesh.visible = false;
      o.instance.mesh.rotation.set(0, 0, 0);
    });
    seg.coins.forEach((c) => {
      c.active = false;
      c.collected = false;
      c.magnetized = false;
      c.mesh.visible = false;
    });
    seg.gems.forEach((g) => {
      g.active = false;
      g.collected = false;
      g.mesh.visible = false;
    });
    seg.powerUps.forEach((p) => {
      p.active = false;
      p.collected = false;
      p.mesh.visible = false;
    });

    const isBridge = biome === 'canopy_bridge';
    const isSanctuary = biome === 'sunken_sanctuary';
    const isCatacomb = biome === 'torch_catacomb';

    const deckMesh = seg.solidDeck.children[0] as THREE.Mesh;
    deckMesh.material = isBridge ? this.mats.bridgeWood : this.mats.stonePath;

    seg.bridgeRails.visible = isBridge;
    seg.sideTerrain.visible = !isBridge;
    seg.waterPlane.visible = isBridge || isSanctuary;
    seg.waterPlane.position.y = isBridge ? -2.6 : -0.46;
    seg.archGroup.visible =
      !isBridge && (segIdx % 3 === 1 || (isCatacomb && segIdx % 2 === 0));
    seg.waterfallLeft.visible =
      !isBridge && (segIdx % 4 === 2 || (isSanctuary && segIdx % 2 === 0));
    seg.statueRight.visible = !isBridge && segIdx % 3 === 0;
    seg.torches.forEach((t) => {
      t.group.visible =
        isCatacomb || (biome === 'temple_courtyard' && segIdx % 2 === 1);
    });

    seg.solidDeck.visible = true;
    seg.splitDeck.visible = false;

    if (safeStart) {
      this.spawnCoinTrail(seg, 1, -6, 6, 4, 0.95);
      return;
    }

    // Sharp Corner Turn Segment every 6-9 segments
    if (
      segIdx >= this.nextCornerSegment &&
      segDist - this.lastHazardDistance >= 12
    ) {
      const dir: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
      seg.turnDir = dir;
      seg.turnResolved = false;
      seg.cornerLeft.visible = dir === 'left';
      seg.cornerRight.visible = dir === 'right';
      seg.archGroup.visible = false;
      this.nextCornerSegment = segIdx + 6 + Math.floor(Math.random() * 4);
      this.lastHazardDistance = segDist + 10;
      this.spawnCoinTrail(seg, 1, 2, 9, 4, 0.95);
      return;
    }

    // Pit / Broken Bridge
    const canPit =
      segDist > 75 &&
      segDist - this.lastHazardDistance >= 14 &&
      Math.random() < 0.22;

    if (canPit) {
      const fullBridgeGap = isBridge && Math.random() < 0.38;
      let lanes: boolean[];
      if (fullBridgeGap) {
        lanes = [true, true, true];
      } else {
        const safeLane = Math.floor(Math.random() * 3);
        lanes = [0, 1, 2].map((l) =>
          l === safeLane ? false : Math.random() < 0.72
        );
        if (!lanes.some(Boolean)) {
          lanes[(safeLane + 1) % 3] = true;
        }
      }

      seg.solidDeck.visible = false;
      seg.splitDeck.visible = true;
      seg.waterPlane.visible = true;
      seg.waterPlane.position.y = -2.6;
      for (let l = 0; l < 3; l++) {
        seg.laneStrips[l].visible = !lanes[l];
        seg.laneStrips[l].material = isBridge
          ? this.mats.bridgeWood
          : this.mats.stonePath;
      }

      seg.pitWindow = {
        lanes,
        zStart: -2.4,
        zEnd: 2.4,
      };
      this.lastHazardDistance = fullBridgeGap
        ? segDist + Math.max(8, this.speed * 0.32)
        : segDist + 5;

      if (fullBridgeGap) {
        const arcLane = Math.floor(Math.random() * 3);
        this.spawnJumpCoinArc(seg, arcLane, 0);
        this.spawnGem(seg, arcLane, 0, 2.35);
      } else {
        const safeLanes = [0, 1, 2].filter((l) => !lanes[l]);
        const chosen = safeLanes[Math.floor(Math.random() * safeLanes.length)];
        this.spawnCoinTrail(seg, chosen, -7, 7, 5, 0.95);
      }
      return;
    }

    const difficulty = Math.min(1, segDist / 1100);
    const twoRows = segDist > 160 && Math.random() < 0.35 + difficulty * 0.25;
    const rowOffsets = twoRows ? [5.5, -8.5] : [-1.5];
    const minRowGap = Math.max(13.5, this.speed * 0.68);

    let coinPlaced = false;
    for (const localZ of rowOffsets) {
      const worldRowDist = segDist - localZ;
      if (worldRowDist - this.lastHazardDistance < minRowGap) continue;

      this.populateObstacleRow(seg, localZ, difficulty, !coinPlaced);
      coinPlaced = true;
      this.lastHazardDistance = worldRowDist;
    }

    // Rare Gem Spawn (~22% chance)
    if (Math.random() < 0.24) {
      const gLane = Math.floor(Math.random() * 3);
      const gZ = twoRows ? -1.5 : 5.5;
      const blocked = seg.obstacles.some(
        (o) => o.active && o.lane === gLane && Math.abs(o.localZ - gZ) < 2.5
      );
      if (!blocked) {
        this.spawnGem(seg, gLane, gZ, 1.25);
      }
    }

    // Power-up Spawn (~20% chance)
    if (Math.random() < 0.2) {
      const pLane = Math.floor(Math.random() * 3);
      const pZ = twoRows ? 9.5 : 6.5;
      const blocked = seg.obstacles.some(
        (o) => o.active && o.lane === pLane && Math.abs(o.localZ - pZ) < 3.2
      );
      if (!blocked) {
        const types: PowerUpType[] = [
          'magnet',
          'shield',
          'boost',
          'multiplier',
          'coin_bonus',
        ];
        const chosenType = types[Math.floor(Math.random() * types.length)];
        const slot = seg.powerUps.find((p) => p.type === chosenType);
        if (slot) {
          slot.active = true;
          slot.collected = false;
          slot.lane = pLane;
          slot.localZ = pZ;
          slot.baseY = 1.2;
          slot.mesh.position.set(LANE_X[pLane], slot.baseY, pZ);
          slot.mesh.visible = true;
        }
      }
    }
  }

  private populateObstacleRow(
    seg: TrackSegment,
    localZ: number,
    difficulty: number,
    allowCoins: boolean
  ): void {
    const jumpKinds: ObstacleKind[] = ['fallen_log', 'fire_trap', 'low_barrier'];
    const slideKinds: ObstacleKind[] = ['hanging_branch', 'temple_gate'];
    const blockKinds: ObstacleKind[] = ['large_rock', 'stone_block'];

    const roll = Math.random();
    const pattern =
      roll < 0.34 - difficulty * 0.16
        ? 0
        : roll < 0.72 - difficulty * 0.1
          ? 1
          : roll < 0.88
            ? 2
            : 3;

    const laneKinds: (ObstacleKind | null)[] = [null, null, null];

    if (pattern === 0) {
      const lane = Math.floor(Math.random() * 3);
      const pool = [...jumpKinds, ...slideKinds, ...blockKinds];
      laneKinds[lane] = pool[Math.floor(Math.random() * pool.length)];
    } else if (pattern === 1) {
      const openLane = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === openLane) continue;
        const pool = [...jumpKinds, ...slideKinds, ...blockKinds];
        laneKinds[l] = pool[Math.floor(Math.random() * pool.length)];
      }
    } else if (pattern === 2) {
      const actionLane = Math.floor(Math.random() * 3);
      const useJump = Math.random() < 0.55;
      for (let l = 0; l < 3; l++) {
        if (l === actionLane) {
          laneKinds[l] = useJump
            ? jumpKinds[Math.floor(Math.random() * jumpKinds.length)]
            : slideKinds[Math.floor(Math.random() * slideKinds.length)];
        } else {
          laneKinds[l] = blockKinds[Math.floor(Math.random() * blockKinds.length)];
        }
      }
    } else {
      const useJump = Math.random() < 0.55;
      const k = useJump
        ? jumpKinds[Math.floor(Math.random() * jumpKinds.length)]
        : slideKinds[Math.floor(Math.random() * slideKinds.length)];
      laneKinds[0] = k;
      laneKinds[1] = k;
      laneKinds[2] = k;
    }

    for (let l = 0; l < 3; l++) {
      const kind = laneKinds[l];
      if (!kind) continue;
      let slot = seg.obstacles.find((o) => !o.active && o.kind === kind);
      if (!slot) {
        const inst = createObstacleMesh(kind, this.mats, this.geos);
        seg.group.add(inst.mesh);
        slot = {
          active: false,
          lane: l,
          localZ,
          kind,
          minY: 0,
          maxY: 1,
          halfZ: 0.5,
          halfX: 0.75,
          smashed: false,
          smashVy: 0,
          smashVx: 0,
          smashRot: 0,
          instance: inst,
        };
        seg.obstacles.push(slot);
      }
      this.activateObstacleSlot(slot, l, localZ);
    }

    if (allowCoins) {
      const openLanes = [0, 1, 2].filter((l) => laneKinds[l] === null);
      if (openLanes.length > 0) {
        const cLane = openLanes[Math.floor(Math.random() * openLanes.length)];
        this.spawnCoinTrail(seg, cLane, localZ - 4.5, localZ + 4.5, 4, 0.95);
      } else {
        const cLane = Math.floor(Math.random() * 3);
        const k = laneKinds[cLane];
        if (k && (k === 'hanging_branch' || k === 'temple_gate')) {
          this.spawnCoinTrail(seg, cLane, localZ - 3.5, localZ + 3.5, 4, 0.58);
        } else {
          this.spawnJumpCoinArc(seg, cLane, localZ);
        }
      }
    }
  }

  private activateObstacleSlot(
    slot: ObstacleSlot,
    lane: number,
    localZ: number
  ): void {
    slot.active = true;
    slot.smashed = false;
    slot.lane = lane;
    slot.localZ = localZ;
    slot.instance.mesh.position.set(LANE_X[lane], 0, localZ);
    slot.instance.mesh.rotation.set(0, 0, 0);
    slot.instance.mesh.visible = true;

    switch (slot.kind) {
      case 'fallen_log':
      case 'fire_trap':
      case 'low_barrier':
        slot.minY = 0;
        slot.maxY = 0.92;
        slot.halfZ = 0.42;
        slot.halfX = 0.74;
        break;
      case 'hanging_branch':
      case 'temple_gate':
        slot.minY = 1.18;
        slot.maxY = 2.85;
        slot.halfZ = 0.36;
        slot.halfX = 0.76;
        break;
      case 'large_rock':
      case 'stone_block':
        slot.minY = 0;
        slot.maxY = 2.4;
        slot.halfZ = 0.56;
        slot.halfX = 0.72;
        break;
    }
  }

  private spawnCoinTrail(
    seg: TrackSegment,
    lane: number,
    zStart: number,
    zEnd: number,
    count: number,
    y: number
  ): void {
    for (let i = 0; i < count; i++) {
      const coin = seg.coins.find((c) => !c.active);
      if (!coin) return;
      const t = count === 1 ? 0.5 : i / (count - 1);
      const localZ = zStart + (zEnd - zStart) * t;
      coin.active = true;
      coin.collected = false;
      coin.magnetized = false;
      coin.lane = lane;
      coin.localZ = localZ;
      coin.baseY = y;
      coin.mesh.position.set(LANE_X[lane], y, localZ);
      coin.mesh.visible = true;
    }
  }

  private spawnJumpCoinArc(
    seg: TrackSegment,
    lane: number,
    centerZ: number
  ): void {
    const offsets = [-2.6, -1.3, 0, 1.3, 2.6];
    const heights = [1.05, 1.85, 2.25, 1.85, 1.05];
    for (let i = 0; i < offsets.length; i++) {
      const coin = seg.coins.find((c) => !c.active);
      if (!coin) return;
      const localZ = centerZ + offsets[i];
      coin.active = true;
      coin.collected = false;
      coin.magnetized = false;
      coin.lane = lane;
      coin.localZ = localZ;
      coin.baseY = heights[i];
      coin.mesh.position.set(LANE_X[lane], heights[i], localZ);
      coin.mesh.visible = true;
    }
  }

  private spawnGem(
    seg: TrackSegment,
    lane: number,
    localZ: number,
    y: number
  ): void {
    const gem = seg.gems.find((g) => !g.active);
    if (!gem) return;
    gem.active = true;
    gem.collected = false;
    gem.lane = lane;
    gem.localZ = localZ;
    gem.baseY = y;
    gem.mesh.position.set(LANE_X[lane], y, localZ);
    gem.mesh.visible = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    r: number,
    g: number,
    b: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.4;
        p.y = y + (Math.random() - 0.5) * 0.3;
        p.z = z + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * 6.5;
        p.vy = 2.0 + Math.random() * 5.2;
        p.vz = (Math.random() - 0.5) * 5.5;
        p.maxLife = 0.32 + Math.random() * 0.25;
        p.life = p.maxLife;
        p.r = r;
        p.g = g;
        p.b = b;
        spawned++;
      }
    }
  }

  private scheduleNextFrame(): void {
    this.cancelNextFrame();
    if (this.disposed || this.status === 'paused') return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.pendingSync = sync;
    gl.flush();
    const poll = () => {
      if (this.disposed || this.status === 'paused' || this.pendingSync !== sync) {
        if (sync && this.pendingSync === sync) {
          gl.deleteSync(sync);
          this.pendingSync = null;
        }
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) {
          gl.deleteSync(sync);
          if (this.pendingSync === sync) this.pendingSync = null;
        }
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private cancelNextFrame(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = 0;
    }
    if (this.pendingSync) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.deleteSync === 'function') {
        gl.deleteSync(this.pendingSync);
      }
      this.pendingSync = null;
    }
  }

  private tick(): void {
    this.rafId = 0;
    this.timeoutId = 0;
    if (this.disposed || this.status === 'paused') return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.textures.waterRipple.offset.y -= dt * 0.52;
    this.textures.waterNormal.offset.y -= dt * 0.65;
    this.textures.waterNormal.offset.x += dt * 0.08;
    this.mats.updateEnvironmentTime(this.elapsed);

    const ambAttr = this.ambientGeo.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const ambArr = ambAttr.array as Float32Array;
    const worldScroll =
      this.status === 'playing'
        ? this.speed * dt
        : this.status === 'menu'
          ? this.menuSpeed * dt
          : 0;
    this.scenery.update(worldScroll, this.horizonBiome, this.elapsed);
    this.atmosphere.update(
      dt,
      this.elapsed,
      worldScroll,
      this.currentBiome,
      this.mats
    );
    this.skyDome.mesh.position.copy(this.camera.position);

    for (let i = 0; i < ambArr.length; i += 3) {
      ambArr[i] += Math.sin(this.elapsed * 1.4 + i) * 0.35 * dt;
      ambArr[i + 1] += Math.cos(this.elapsed * 1.8 + i) * 0.25 * dt;
      ambArr[i + 2] += worldScroll;
      if (ambArr[i + 2] > 9) {
        ambArr[i + 2] = -86;
        ambArr[i] = (Math.random() - 0.5) * 26;
      }
    }
    ambAttr.needsUpdate = true;

    const bPos = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
    const bCol = this.burstGeo.getAttribute('color') as THREE.BufferAttribute;
    const bpArr = bPos.array as Float32Array;
    const bcArr = bCol.array as Float32Array;
    let burstDirty = false;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      burstDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        bpArr[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = p.life / p.maxLife;
      bpArr[i * 3] = p.x;
      bpArr[i * 3 + 1] = p.y;
      bpArr[i * 3 + 2] = p.z;
      bcArr[i * 3] = p.r * fade;
      bcArr[i * 3 + 1] = p.g * fade;
      bcArr[i * 3 + 2] = p.b * fade;
    }
    if (burstDirty) {
      bPos.needsUpdate = true;
      bCol.needsUpdate = true;
    }

    if (this.status === 'menu') {
      this.updateMenuShowcase(dt);
      return;
    }

    if (this.status === 'paused') {
      return;
    }

    if (this.status === 'gameover') {
      this.player.characterGroup.visible = true;
      this.player.update(dt, this.elapsed);
      if (this.fallingInPit) {
        this.playerVy -= GRAVITY * dt;
        this.playerY += this.playerVy * dt;
        this.player.root.position.y = this.playerY;
        this.player.contactShadow.visible = false;
      }
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 1.8);
      this.updateCamera(dt, false);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 1.4);
      this.updateCamera(dt);
      return;
    }

    if (this.milestoneTimer > 0) {
      this.milestoneTimer -= dt;
      if (this.milestoneTimer <= 0) {
        this.milestoneBanner = null;
      }
    }

    if (this.coinComboTimer > 0) {
      this.coinComboTimer -= dt;
      if (this.coinComboTimer <= 0) this.coinCombo = 0;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer -= dt;
      this.player.characterGroup.visible = Math.floor(this.elapsed * 22) % 2 === 0;
      if (this.invulnTimer <= 0) {
        this.player.characterGroup.visible = true;
      }
    }

    this.powerUps.forEach((rem, key) => {
      const next = rem - dt;
      if (next <= 0) {
        this.powerUps.delete(key);
      } else {
        this.powerUps.set(key, next);
      }
    });

    const hasBoost = this.powerUps.has('boost');
    const hasMagnet = this.powerUps.has('magnet');
    const hasShield = this.powerUps.has('shield');
    const multiplier = this.powerUps.has('multiplier') ? 2 : 1;
    const coinMultiplier = this.powerUps.has('coin_bonus') ? 2 : 1;

    this.player.shieldAura.visible = hasShield;
    if (hasShield) {
      this.player.shieldAura.rotation.y += dt * 1.6;
      this.player.shieldAura.rotation.x = Math.sin(this.elapsed * 2.4) * 0.15;
    }
    this.player.magnetRing.visible = hasMagnet;
    if (hasMagnet) {
      this.player.magnetRing.rotation.z += dt * 4.2;
    }
    this.player.boostAura.visible = hasBoost;
    if (hasBoost) {
      this.player.boostAura.position.z = Math.sin(this.elapsed * 28) * 0.08;
    }

    // Monster gradually drops back during clean running
    this.monsterDanger = Math.max(
      0.16,
      this.monsterDanger - dt * (hasBoost ? 0.18 : 0.045)
    );
    this.animateMonster(dt);

    const targetBaseSpeed = 14.5 + Math.min(18.5, this.distance * 0.0115);
    const desiredSpeed = hasBoost
      ? Math.max(targetBaseSpeed * 1.48, 28)
      : targetBaseSpeed;
    this.speed = THREE.MathUtils.damp(this.speed, desiredSpeed, 4.5, dt);

    if (!this.fallingInPit) {
      const dz = this.speed * dt;
      this.distance += dz;
      this.score += dz * 1.5 * multiplier;
    }

    const biomeIdx = Math.floor(this.distance / 220) % BIOME_ORDER.length;
    const nextBiome = BIOME_ORDER[biomeIdx];
    if (nextBiome !== this.currentBiome) {
      this.currentBiome = nextBiome;
      this.pushMilestone(
        BIOME_LABELS[nextBiome],
        `${Math.floor(this.distance)}m Reached`,
        'emerald'
      );
      audioEngine.playMilestone();
    } else if (this.distance >= this.nextMilestoneDist) {
      this.pushMilestone(
        `${this.nextMilestoneDist}m Milestone!`,
        'Pace & Score Bonus Increasing',
        'amber'
      );
      this.score += 100 * multiplier;
      this.nextMilestoneDist += 250;
      audioEngine.playMilestone();
    }

    const atmo = BIOME_ATMOSPHERE[this.currentBiome];
    _colorTarget.setHex(atmo.fog);
    (this.scene.background as THREE.Color).lerp(_colorTarget, dt * 1.6);
    this.fog.color.lerp(_colorTarget, dt * 1.6);
    this.fog.density = THREE.MathUtils.damp(
      this.fog.density,
      atmo.fogDensity,
      1.8,
      dt
    );
    _sunColorTarget.setHex(atmo.sun);
    this.sunLight.color.lerp(_sunColorTarget, dt * 1.6);
    this.sunLight.intensity = THREE.MathUtils.damp(
      this.sunLight.intensity,
      atmo.sunIntensity,
      2.0,
      dt
    );
    _hemiSkyTarget.setHex(atmo.hemiSky);
    _hemiGroundTarget.setHex(atmo.hemiGround);
    this.hemiLight.color.lerp(_hemiSkyTarget, dt * 1.6);
    this.hemiLight.groundColor.lerp(_hemiGroundTarget, dt * 1.6);

    _zenithTarget.setHex(atmo.zenith);
    _horizonTarget.setHex(atmo.horizon);
    this.skyDome.setColors(
      _zenithTarget,
      _horizonTarget,
      this.sunLight.color
    );

    const torchFlicker = 1 + Math.sin(this.elapsed * 11.5) * 0.14;
    this.torchLight.intensity = THREE.MathUtils.damp(
      this.torchLight.intensity,
      atmo.torchIntensity * torchFlicker,
      4.5,
      dt
    );
    this.torchLight.position.x = this.playerX * 0.5;

    const targetX = LANE_X[this.lane];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 15, dt);
    const lateralVel = (this.playerX - prevX) / dt;

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;

    if (this.fallingInPit) {
      this.fallTimer += dt;
      this.playerVy -= GRAVITY * dt;
      this.playerY += this.playerVy * dt;
      if (this.fallTimer > 0.48) {
        this.triggerGameOver('Fell into the temple chasm');
        return;
      }
    } else {
      if (!this.isGrounded) {
        this.playerVy -= GRAVITY * dt;
        this.playerY += this.playerVy * dt;
        if (this.playerY <= 0) {
          this.playerY = 0;
          this.playerVy = 0;
          this.isGrounded = true;
          this.spawnBurst(this.playerX, 0.1, 0, 6, 0.7, 0.65, 0.5);
          if (this.fastFallQueued) {
            this.executeSlide();
          } else if (this.jumpBufferTimer > 0) {
            this.executeJump();
          } else {
            this.player.transitionTo('land', 0.06, true);
          }
        }
      }

      if (this.slideTimer > 0) {
        this.slideTimer = Math.max(0, this.slideTimer - dt);
      }
    }

    this.animateAdventurer(dt, lateralVel);

    this.updateTrackAndCollisions(
      dt,
      hasMagnet,
      hasBoost,
      hasShield,
      multiplier,
      coinMultiplier
    );

    this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 1.8);
    this.cameraTurnAngle = THREE.MathUtils.damp(this.cameraTurnAngle, 0, 10, dt);
    this.updateCamera(dt, hasBoost);

    this.hudEmitAccum += dt;
    const discreteSig = [
      this.coins,
      this.gems,
      this.currentBiome,
      this.getApproachingTurnDirection() || '',
      this.milestoneBanner?.id || 0,
      this.powerUps.size,
      this.monsterDanger > 0.55 ? 1 : 0,
      hasShield ? 1 : 0,
      hasBoost ? 1 : 0,
    ].join('|');

    if (discreteSig !== this.lastHudDiscreteSig || this.hudEmitAccum >= 0.08) {
      this.lastHudDiscreteSig = discreteSig;
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private animateMonster(dt: number): void {
    // Monster lurks 3.0m (danger=1) to 8.2m (danger=0) behind player
    const targetZ = 8.4 - this.monsterDanger * 5.4;
    this.monster.root.position.z = THREE.MathUtils.damp(
      this.monster.root.position.z,
      targetZ,
      6,
      dt
    );
    this.monster.root.position.x = THREE.MathUtils.damp(
      this.monster.root.position.x,
      this.playerX * 0.72,
      5.5,
      dt
    );

    this.monsterCycle += dt * (this.speed * 0.62);
    const g = Math.sin(this.monsterCycle);
    const bounce = Math.abs(Math.cos(this.monsterCycle));
    this.monster.body.position.y = 1.18 + bounce * 0.24;
    this.monster.body.rotation.x = -0.22 + g * 0.12;
    this.monster.head.rotation.y = Math.sin(this.elapsed * 3.1) * 0.16;
    this.monster.leftArm.rotation.x = g * 0.95;
    this.monster.rightArm.rotation.x = -g * 0.95;
    this.monster.leftLeg.rotation.x = -g * 0.85;
    this.monster.rightLeg.rotation.x = g * 0.85;
  }

  private updateMenuShowcase(dt: number): void {
    // Showcase human states smoothly on the title screen: Sit -> Stand -> Walk -> Idle -> Run
    this.menuPhaseTime += dt;
    if (this.menuPhaseTime >= 15.2) {
      this.menuPhaseTime = 0;
      this.menuBench.visible = true;
      this.menuBench.position.set(0, 0, 0.18);
      this.player.transitionTo('sit', 0.28, true);
    }

    let targetSpeed = 0;
    if (this.menuPhaseTime < 3.4) {
      // Resting seated naturally on the carved stone temple bench
      this.menuBench.visible = true;
      this.menuBench.position.set(0, 0, 0.18);
      this.player.transitionTo('sit', 0.22);
      targetSpeed = 0;
    } else if (this.menuPhaseTime < 4.0) {
      // Smoothly rising up from the bench
      this.menuBench.visible = true;
      if (
        this.player.currentState !== 'stand' &&
        this.player.currentState !== 'walk'
      ) {
        this.player.transitionTo('stand', 0.16, true);
      }
      targetSpeed = 0;
    } else if (this.menuPhaseTime < 8.4) {
      // Relaxed human walk down the temple corridor (speed matched to walk stride = 1.56 m/s)
      if (
        this.player.currentState !== 'walk' &&
        this.player.currentState !== 'stand'
      ) {
        this.player.transitionTo('walk', 0.2);
      }
      targetSpeed = 1.65;
      if (this.menuBench.visible) {
        this.menuBench.position.z += this.menuSpeed * dt;
        if (this.menuBench.position.z > 10) {
          this.menuBench.visible = false;
        }
      }
    } else if (this.menuPhaseTime < 11.4) {
      // Natural standing idle (breathing, weight shift, scanning ruins)
      this.menuBench.visible = false;
      this.player.transitionTo('idle', 0.28);
      targetSpeed = 0;
    } else {
      // Athletic sprint warm-up
      this.menuBench.visible = false;
      this.player.setRunSpeedScale(11.5);
      this.player.transitionTo('run', 0.24);
      targetSpeed = 8.8;
    }

    this.menuSpeed = THREE.MathUtils.damp(this.menuSpeed, targetSpeed, 6, dt);
    if (this.player.currentState === 'walk') {
      this.player.setWalkSpeedScale(Math.max(0.35, this.menuSpeed));
    }

    if (this.menuSpeed > 0.01) {
      for (const seg of this.segments) {
        seg.z += this.menuSpeed * dt;
        if (seg.z > SEGMENT_LENGTH + 4) {
          let minZ = Infinity;
          for (const other of this.segments) {
            if (other.z < minZ) minZ = other.z;
          }
          seg.z = minZ - SEGMENT_LENGTH;
          this.configureSegment(seg, true);
        }
        seg.group.position.z = seg.z;
      }
    }

    for (const seg of this.segments) {
      for (const c of seg.coins) {
        if (c.active) c.mesh.rotation.y += dt * 3.0;
      }
      for (const t of seg.torches) {
        if (t.group.visible) {
          t.flame.scale.y = 0.85 + Math.sin(this.elapsed * 14 + seg.z) * 0.2;
        }
      }
    }

    this.player.root.position.set(0, 0, 0);
    this.player.root.rotation.set(0, 0, 0);
    this.player.contactShadow.position.y = 0.025;
    this.player.contactShadow.scale.setScalar(1);
    this.player.contactShadow.visible = true;
    this.player.update(dt, this.elapsed);

    this.monster.root.position.set(0.9, 0, 5.2);
    this.animateMonster(dt);

    const menuFov = BASE_FOV + this.getAspectFovOffset();
    if (Math.abs(this.camera.fov - menuFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, menuFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    const sway = Math.sin(this.elapsed * 0.45) * 1.45;
    this.camera.position.set(
      sway,
      3.05 + Math.cos(this.elapsed * 0.35) * 0.25,
      5.8
    );
    this.camera.lookAt(0, 1.18, -2.5);
  }

  private animateAdventurer(dt: number, lateralVel: number): void {
    if (
      this.status === 'playing' &&
      !this.fallingInPit &&
      !this.isGrounded &&
      this.player.currentState === 'run'
    ) {
      this.player.transitionTo('jump', 0.06, false);
    }

    this.player.root.position.set(this.playerX, this.playerY, 0);

    this.player.contactShadow.position.y = -this.playerY + 0.025;
    const shadowScale = Math.max(0.35, 1 - this.playerY * 0.24);
    this.player.contactShadow.scale.setScalar(shadowScale);
    this.player.contactShadow.visible = !this.fallingInPit && this.playerY >= -0.2;

    const targetBank = THREE.MathUtils.clamp(-lateralVel * 0.028, -0.32, 0.32);
    this.player.root.rotation.z = THREE.MathUtils.damp(
      this.player.root.rotation.z,
      targetBank,
      14,
      dt
    );

    if (this.fallingInPit) {
      this.player.root.rotation.x += dt * 2.2;
    }

    this.player.setRunSpeedScale(this.speed);
    this.player.update(dt, this.elapsed);

    if (
      this.status === 'playing' &&
      this.isGrounded &&
      this.player.currentState === 'run'
    ) {
      const side = (this.player.actions.run.time % 0.64) < 0.32 ? 1 : -1;
      if (side !== this.lastStepSide) {
        this.lastStepSide = side;
        audioEngine.playFootstep(this.currentBiome === 'canopy_bridge');
      }
    }
  }

  private updateTrackAndCollisions(
    dt: number,
    hasMagnet: boolean,
    hasBoost: boolean,
    hasShield: boolean,
    multiplier: number,
    coinMultiplier: number
  ): void {
    const isSliding = this.slideTimer > 0 && this.isGrounded;
    const playerMinY = this.playerY;
    const playerMaxY = this.playerY + (isSliding ? 0.72 : 1.72);
    const playerHalfX = 0.34;
    const playerHalfZ = 0.32;
    const stepDz = this.speed * dt;

    for (const seg of this.segments) {
      seg.z += stepDz;
      if (seg.z > SEGMENT_LENGTH + 4) {
        let minZ = Infinity;
        for (const other of this.segments) {
          if (other.z < minZ) minZ = other.z;
        }
        seg.z = minZ - SEGMENT_LENGTH;
        this.configureSegment(seg, false);
      }
      seg.group.position.z = seg.z;

      for (const t of seg.torches) {
        if (t.group.visible) {
          t.flame.scale.set(
            0.9 + Math.sin(this.elapsed * 17 + seg.z) * 0.15,
            0.85 + Math.cos(this.elapsed * 21 + seg.z) * 0.22,
            0.9 + Math.sin(this.elapsed * 15) * 0.15
          );
        }
      }

      // Check unresolved Corner Turn wall collision at local Z = -3.8
      if (seg.turnDir && !seg.turnResolved && seg.z >= 3.6) {
        if (hasBoost) {
          this.executeCornerTurn(seg);
        } else if (hasShield) {
          this.powerUps.delete('shield');
          this.invulnTimer = 1.2;
          this.monsterDanger = Math.min(0.95, this.monsterDanger + 0.4);
          audioEngine.playShieldBreak();
          audioEngine.playMonsterRoar();
          this.executeCornerTurn(seg);
        } else {
          this.hitstopTimer = 0.055;
          this.shakeMagnitude = 0.65;
          audioEngine.playCrash();
          this.triggerGameOver('Missed the temple corner turn');
          return;
        }
      }

      // Swept Pit Fall at z = 0 (do not skip during invulnTimer)
      if (!this.fallingInPit && seg.pitWindow && !hasBoost) {
        const relZNow = -seg.z;
        const relZPrev = -(seg.z - stepDz);
        const pitMin = Math.min(relZNow, relZPrev);
        const pitMax = Math.max(relZNow, relZPrev);
        if (pitMax >= seg.pitWindow.zStart && pitMin <= seg.pitWindow.zEnd) {
          const laneIdx =
            this.playerX < -1.15 ? 0 : this.playerX > 1.15 ? 2 : 1;
          if (seg.pitWindow.lanes[laneIdx] && this.playerY <= 0.08) {
            if (hasShield) {
              this.powerUps.delete('shield');
              this.invulnTimer = 1.25;
              this.playerVy = 13.8;
              this.isGrounded = false;
              this.hitstopTimer = 0.045;
              this.shakeMagnitude = 0.45;
              audioEngine.playShieldBreak();
              this.spawnBurst(this.playerX, 0.6, 0, 18, 0.2, 0.85, 1.0);
              this.pushMilestone('Shield Rescue!', 'Saved from chasm fall', 'cyan');
            } else {
              this.fallingInPit = true;
              this.isGrounded = false;
              this.playerVy = -2.5;
              this.shakeMagnitude = 0.55;
              this.player.transitionTo('fall', 0.08, true);
              audioEngine.playCrash();
            }
          }
        }
      }

      // Obstacles (swept Z overlap prevents high-speed tunneling)
      for (const obs of seg.obstacles) {
        if (!obs.active) continue;

        if (obs.instance.flameParts) {
          for (let f = 0; f < obs.instance.flameParts.length; f++) {
            const fp = obs.instance.flameParts[f];
            fp.scale.y = 0.8 + Math.sin(this.elapsed * 20 + f * 1.7) * 0.28;
          }
        }

        if (obs.smashed) {
          obs.instance.mesh.position.x += obs.smashVx * dt;
          obs.instance.mesh.position.y += obs.smashVy * dt;
          obs.smashVy -= 26 * dt;
          obs.instance.mesh.rotation.z += obs.smashRot * dt;
          obs.instance.mesh.rotation.x += obs.smashRot * 0.6 * dt;
          continue;
        }

        const worldZ = seg.z + obs.localZ;
        const prevWorldZ = worldZ - stepDz;
        const minWorldZ = Math.min(worldZ, prevWorldZ);
        const maxWorldZ = Math.max(worldZ, prevWorldZ);
        const obsSpanZ = obs.halfZ + playerHalfZ;
        const obsX = LANE_X[obs.lane];

        if (
          !this.fallingInPit &&
          this.invulnTimer <= 0 &&
          maxWorldZ > -obsSpanZ &&
          minWorldZ < obsSpanZ &&
          Math.abs(this.playerX - obsX) < obs.halfX + playerHalfX &&
          playerMaxY > obs.minY &&
          playerMinY < obs.maxY
        ) {
          if (hasBoost) {
            obs.smashed = true;
            obs.smashVx = (this.playerX >= obsX ? -1 : 1) * (5 + Math.random() * 4);
            obs.smashVy = 11;
            obs.smashRot = 8;
            this.score += 50 * multiplier;
            this.shakeMagnitude = 0.25;
            audioEngine.playShieldBreak();
            this.spawnBurst(obsX, 1.0, 0, 16, 1.0, 0.72, 0.2);
          } else if (hasShield) {
            this.powerUps.delete('shield');
            this.invulnTimer = 1.25;
            this.monsterDanger = Math.min(0.92, this.monsterDanger + 0.32);
            obs.smashed = true;
            obs.smashVx = (this.playerX >= obsX ? -1 : 1) * 4;
            obs.smashVy = 9;
            obs.smashRot = 6;
            this.hitstopTimer = 0.045;
            this.shakeMagnitude = 0.5;
            this.player.transitionTo('stumble', 0.06, true);
            audioEngine.playShieldBreak();
            audioEngine.playMonsterRoar();
            this.spawnBurst(obsX, 1.0, 0, 20, 0.2, 0.85, 1.0);
            this.pushMilestone('Shield Absorbed Hit!', 'Guardian lunged closer!', 'cyan');
          } else if (obs.kind === 'fallen_log' && this.monsterDanger < 0.55) {
            // Minor trip hazard: stumbles player and brings Monster right behind them!
            this.monsterDanger = 0.86;
            this.invulnTimer = 1.1;
            obs.smashed = true;
            obs.smashVx = (this.playerX >= obsX ? -1 : 1) * 3;
            obs.smashVy = 7;
            obs.smashRot = 5;
            this.hitstopTimer = 0.045;
            this.shakeMagnitude = 0.55;
            this.player.transitionTo('stumble', 0.06, true);
            audioEngine.playCrash();
            audioEngine.playMonsterRoar();
            this.spawnBurst(obsX, 0.6, 0, 14, 0.75, 0.55, 0.35);
            this.pushMilestone(
              'Stumbled!',
              'The Temple Guardian is right behind you!',
              'amber'
            );
          } else if (obs.kind === 'fallen_log' && this.monsterDanger >= 0.55) {
            this.hitstopTimer = 0.055;
            this.shakeMagnitude = 0.68;
            audioEngine.playCrash();
            audioEngine.playMonsterRoar();
            this.triggerGameOver('Caught by the Temple Guardian');
            return;
          } else {
            this.hitstopTimer = 0.055;
            this.shakeMagnitude = 0.65;
            audioEngine.playCrash();
            this.spawnBurst(this.playerX, 1.1, 0, 24, 1.0, 0.45, 0.2);
            this.triggerGameOver(this.formatDeathReason(obs.kind));
            return;
          }
        }
      }

      // Coins
      for (const c of seg.coins) {
        if (!c.active || c.collected) continue;

        c.mesh.rotation.y += dt * 3.4;
        const bob = Math.sin(this.elapsed * 4.5 + c.localZ) * 0.09;

        if (!c.magnetized) {
          c.mesh.position.y = c.baseY + bob;
        } else if (!hasMagnet) {
          _vecA.set(LANE_X[c.lane], c.baseY + bob, c.localZ);
          c.mesh.position.lerp(_vecA, Math.min(1, dt * 8));
          if (c.mesh.position.distanceToSquared(_vecA) < 0.01) {
            c.mesh.position.copy(_vecA);
            c.magnetized = false;
          }
        }

        const coinWorldX = seg.group.position.x + c.mesh.position.x;
        const coinWorldY = c.mesh.position.y;
        const coinWorldZ = seg.z + c.mesh.position.z;

        const dx = this.playerX - coinWorldX;
        const dy = this.playerY + 0.95 - coinWorldY;
        const dz = -coinWorldZ;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (hasMagnet && distSq < 64) {
          c.magnetized = true;
          const pull = Math.min(1, dt * 13);
          _vecA.set(
            this.playerX - seg.group.position.x,
            this.playerY + 0.95,
            -seg.z
          );
          c.mesh.position.lerp(_vecA, pull);
        }

        const prevCoinZ = coinWorldZ - (c.magnetized ? 0 : stepDz);
        const clampedDz =
          !c.magnetized && prevCoinZ <= 0 && coinWorldZ >= 0
            ? 0
            : Math.abs(coinWorldZ) < Math.abs(prevCoinZ)
              ? coinWorldZ
              : prevCoinZ;

        if (dx * dx + dy * dy + clampedDz * clampedDz < 1.35 * 1.35) {
          c.collected = true;
          c.mesh.visible = false;
          this.coins += 1 * coinMultiplier;
          this.coinCombo += 1;
          this.coinComboTimer = 1.2;
          this.score += 15 * multiplier * coinMultiplier;
          audioEngine.playCoin(this.coinCombo);
          this.spawnBurst(coinWorldX, coinWorldY, coinWorldZ, 7, 1.0, 0.84, 0.22);
        }
      }

      // Rare Gems
      for (const g of seg.gems) {
        if (!g.active || g.collected) continue;
        g.mesh.rotation.y += dt * 2.8;
        g.mesh.position.y =
          g.baseY + Math.sin(this.elapsed * 4.2 + g.localZ) * 0.14;

        const gx = g.mesh.position.x;
        const gy = g.mesh.position.y;
        const gz = seg.z + g.mesh.position.z;
        const prevGz = gz - stepDz;
        const clampedGz =
          prevGz <= 0 && gz >= 0
            ? 0
            : Math.abs(gz) < Math.abs(prevGz)
              ? gz
              : prevGz;
        const dx = this.playerX - gx;
        const dy = this.playerY + 0.95 - gy;

        if (dx * dx + dy * dy + clampedGz * clampedGz < 1.45 * 1.45) {
          g.collected = true;
          g.mesh.visible = false;
          this.gems += 1;
          this.coins += 5 * coinMultiplier;
          this.score += 100 * multiplier;
          audioEngine.playGem();
          this.spawnBurst(gx, gy, gz, 16, 0.2, 0.95, 0.65);
          this.pushMilestone('Rare Temple Gem!', '+100 Score & +5 Coins', 'emerald');
        }
      }

      // Power-ups
      for (const p of seg.powerUps) {
        if (!p.active || p.collected) continue;
        p.mesh.rotation.y += dt * 2.4;
        p.mesh.position.y =
          p.baseY + Math.sin(this.elapsed * 3.8 + p.localZ) * 0.14;

        const pwX = p.mesh.position.x;
        const pwY = p.mesh.position.y;
        const pwZ = seg.z + p.mesh.position.z;
        const prevPwZ = pwZ - stepDz;
        const clampedPwZ =
          prevPwZ <= 0 && pwZ >= 0
            ? 0
            : Math.abs(pwZ) < Math.abs(prevPwZ)
              ? pwZ
              : prevPwZ;

        const dx = this.playerX - pwX;
        const dy = this.playerY + 0.95 - pwY;
        if (dx * dx + dy * dy + clampedPwZ * clampedPwZ < 1.55 * 1.55) {
          p.collected = true;
          p.mesh.visible = false;
          const info = POWERUP_INFO[p.type];
          this.powerUps.set(p.type, info.duration);
          audioEngine.playPowerUp(p.type);
          this.score += 75 * multiplier;
          const accent: MilestoneBanner['accent'] =
            p.type === 'shield'
              ? 'cyan'
              : p.type === 'boost' || p.type === 'coin_bonus'
                ? 'amber'
                : p.type === 'magnet'
                  ? 'gold'
                  : 'emerald';
          this.pushMilestone(info.label, 'Power-up Activated!', accent);
          this.spawnBurst(pwX, pwY, pwZ, 18, 0.95, 0.85, 0.4);
          this.emitHud();
        }
      }
    }
  }

  private formatDeathReason(kind: ObstacleKind): string {
    switch (kind) {
      case 'fallen_log':
        return 'Tripped over a fallen jungle log';
      case 'large_rock':
        return 'Crashed into an ancient boulder';
      case 'stone_block':
        return 'Struck a carved temple monolith';
      case 'fire_trap':
        return 'Scorched by a temple fire trap';
      case 'low_barrier':
        return 'Clipped a stone temple barrier';
      case 'hanging_branch':
        return 'Caught by a low hanging branch';
      case 'temple_gate':
        return 'Hit a low temple gate lintel';
    }
  }

  private updateCamera(dt: number, hasBoost = false): void {
    const targetFov =
      (hasBoost
        ? BOOST_FOV
        : BASE_FOV + Math.min(7, (this.speed - 14.5) * 0.35)) +
      this.getAspectFovOffset();
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    const shakeX =
      this.shakeMagnitude > 0
        ? (Math.random() - 0.5) * this.shakeMagnitude
        : 0;
    const shakeY =
      this.shakeMagnitude > 0
        ? (Math.random() - 0.5) * this.shakeMagnitude
        : 0;

    const targetCamX =
      this.playerX * 0.55 + Math.sin(this.cameraTurnAngle) * 5.2;
    const targetCamY = 4.35 + Math.max(0, this.playerY * 0.42);
    this.camBaseX = THREE.MathUtils.damp(this.camBaseX, targetCamX, 8, dt);
    this.camBaseY = THREE.MathUtils.damp(this.camBaseY, targetCamY, 8, dt);
    this.camera.position.x = this.camBaseX + shakeX;
    this.camera.position.y = this.camBaseY + shakeY;
    this.camera.position.z = 7.4 * Math.cos(this.cameraTurnAngle * 0.4);

    this.camera.lookAt(
      this.playerX * 0.35,
      1.35 + Math.max(-0.5, this.playerY * 0.35),
      -7.5
    );
  }

  private triggerGameOver(reason: string): void {
    if (this.status === 'gameover' || this.disposed) return;
    this.status = 'gameover';
    this.deathReason = reason;
    if (!this.fallingInPit) {
      this.player.transitionTo('fall', 0.08, true);
    }
    audioEngine.stopAmbience();
    audioEngine.stopMusic();
    const { isNewBest } = saveRunResult(
      this.score,
      this.distance,
      this.coins,
      this.gems
    );
    this.isNewBest = isNewBest;
    this.callbacks.onRecordsChanged();
    const snap = this.buildHudSnapshot();
    this.callbacks.onHudUpdate(snap);
    this.callbacks.onGameOver(snap);
  }

  private buildHudSnapshot(): HudSnapshot {
    const activePowerUps: ActivePowerUp[] = [];
    this.powerUps.forEach((remaining, type) => {
      activePowerUps.push({
        type,
        remaining,
        duration: POWERUP_INFO[type].duration,
      });
    });

    return {
      status: this.status,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coins: this.coins,
      gems: this.gems,
      speed: Number(this.speed.toFixed(1)),
      biome: this.currentBiome,
      biomeLabel: BIOME_LABELS[this.currentBiome],
      activePowerUps,
      multiplier: this.powerUps.has('multiplier') ? 2 : 1,
      coinMultiplier: this.powerUps.has('coin_bonus') ? 2 : 1,
      hasShield: this.powerUps.has('shield'),
      monsterDanger: this.monsterDanger,
      pendingTurn: this.getApproachingTurnDirection(),
      isNewBest: this.isNewBest,
      deathReason: this.deathReason,
      milestone: this.milestoneBanner,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildHudSnapshot());
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.camera.aspect = width / Math.max(1, height);
    if (this.status !== 'playing') {
      this.camera.fov = BASE_FOV + this.getAspectFovOffset();
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.status === 'paused') {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getCharacterInfo(): { modelName: string; isExternalModel: boolean } {
    return {
      modelName: this.player.modelName,
      isExternalModel: this.player.isExternalModel,
    };
  }

  private swapPlayerRig(nextRig: HumanCharacterRig): void {
    const prev = this.player;
    const prevState: CharacterAnimState = prev.currentState;
    const prevVis = prev.characterGroup.visible;

    nextRig.root.position.copy(prev.root.position);
    nextRig.root.rotation.copy(prev.root.rotation);
    nextRig.characterGroup.visible = prevVis;
    nextRig.contactShadow.position.copy(prev.contactShadow.position);
    nextRig.contactShadow.scale.copy(prev.contactShadow.scale);
    nextRig.contactShadow.visible = prev.contactShadow.visible;
    nextRig.shieldAura.visible = prev.shieldAura.visible;
    nextRig.magnetRing.visible = prev.magnetRing.visible;
    nextRig.boostAura.visible = prev.boostAura.visible;

    if (prev.root.parent === this.scene) {
      this.scene.remove(prev.root);
    }
    this.scene.add(nextRig.root);
    this.player = nextRig;

    this.player.setRunSpeedScale(this.speed);
    this.player.setWalkSpeedScale(Math.max(0.35, this.menuSpeed || 1.65));
    this.player.transitionTo(prevState, 0.05, true);
    this.player.update(0.016, this.elapsed);

    prev.dispose();
    this.callbacks.onCharacterChanged?.(this.getCharacterInfo());
  }

  private async tryLoadSavedOrWorkspaceNathan(): Promise<void> {
    try {
      const workspaceAsset = getWorkspaceModelAsset();
      if (workspaceAsset) {
        const res = await loadNathanRigFromUrl(
          workspaceAsset.url,
          workspaceAsset.ext,
          workspaceAsset.name,
          this.mats,
          this.geos
        );
        if (this.disposed) {
          res.rig.dispose();
          return;
        }
        this.swapPlayerRig(res.rig);
        return;
      }

      const stored = await loadStoredModelAsset();
      if (stored) {
        const res = await loadNathanRigFromBuffer(
          stored.buffer,
          stored.ext,
          stored.name,
          this.mats,
          this.geos
        );
        if (this.disposed) {
          res.rig.dispose();
          return;
        }
        this.swapPlayerRig(res.rig);
      }
    } catch (err) {
      console.warn('Could not auto-load external Nathan 3D model:', err);
    }
  }

  public async loadCustomNathanFile(file: File): Promise<{
    modelName: string;
    boneCount: number;
    mappedBones: number;
  }> {
    const lower = file.name.toLowerCase();
    const ext: 'glb' | 'gltf' | 'fbx' | null = lower.endsWith('.glb')
      ? 'glb'
      : lower.endsWith('.gltf')
        ? 'gltf'
        : lower.endsWith('.fbx')
          ? 'fbx'
          : null;

    if (!ext) {
      throw new Error('Please choose a .glb, .gltf, or .fbx 3D character file.');
    }

    const buffer = await file.arrayBuffer();
    const res = await loadNathanRigFromBuffer(
      buffer,
      ext,
      file.name,
      this.mats,
      this.geos
    );

    if (this.disposed) {
      res.rig.dispose();
      return {
        modelName: file.name,
        boneCount: res.boneCount,
        mappedBones: res.mappedBones,
      };
    }

    this.swapPlayerRig(res.rig);
    await saveStoredModelAsset({
      name: file.name,
      ext,
      buffer,
    });

    return {
      modelName: file.name,
      boneCount: res.boneCount,
      mappedBones: res.mappedBones,
    };
  }

  public async resetToBuiltInNathan(): Promise<void> {
    await clearStoredModelAsset();
    if (this.disposed) return;
    const builtIn = createHumanCharacter(this.mats, this.geos);
    this.swapPlayerRig(builtIn);
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelNextFrame();
    audioEngine.stopAmbience();
    audioEngine.stopMusic();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onOrientationChangeBound);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLostBound
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound
    );

    this.player.dispose();
    this.scenery.dispose();
    this.atmosphere.dispose();
    this.skyDome.dispose();
    this.ambientGeo.dispose();
    this.ambientMat.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
    this.geos.dispose();
    this.mats.dispose();
    this.textures.dispose();
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
