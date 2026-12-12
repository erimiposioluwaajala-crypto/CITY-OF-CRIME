import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BEACH_Z_START,
  CHARACTER_PRESETS,
  CITY_BUILDINGS,
  OCEAN_LIMIT,
  PLAYER_SPAWN,
  PROPERTY_LISTINGS,
  ROAD_COORDS,
  ROAD_WIDTH,
  STORY_MISSIONS,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
  WORLD_HALF_EXTENT,
  getDistrictName,
} from './worldData';
import {
  CameraMode,
  CharacterCustomization,
  GameMode,
  GamePhase,
  HudSnapshot,
  MissionSpec,
  NpcRole,
  NpcSocialState,
  SaveData,
  SocialReaction,
  VehicleCategory,
  VehicleSpec,
  WeaponId,
  WeatherState,
  WeatherType,
} from './types';
import {
  computeCityRank,
  computeNetWorth,
  computePassiveIncomePerSecond,
  buyProperty,
  buyVehicle,
  buyWeapon,
  createDefaultSaveData,
  loadGameFromStorage,
  saveGameToStorage,
} from './economy';
import {
  computeVehicleGrip,
  computeVisibilityMultiplier,
  computeWantedStarsFromHeat,
  createInitialWeather,
  evaluateNpcSocialReaction,
  getNpcRoutineTarget,
  getPoliceResponseForStars,
  isOnLand,
  pickNpcPairChatter,
  resolveBuildingCollision,
  setWeatherTarget,
  stepVehicleKinematics,
  stepWantedHeat,
  stepWeather,
} from './simulation';
import {
  ArticulatedHumanRig,
  ProceduralTextureSet,
  VehicleMeshRig,
  createBuildingGroup,
  createHumanModel,
  createPalmTreeGroup,
  createProceduralTextures,
  createVehicleModel,
} from './proceduralModels';
import { soundEngine } from './audio';

// Scratch objects outside render loop for zero GC
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3(1, 1, 1);
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

interface WorldVehicle {
  id: string;
  spec: VehicleSpec;
  rig: VehicleMeshRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vy: number;
  speed: number;
  hp: number;
  color: string;
  isTraffic: boolean;
  isPolice: boolean;
  trafficDir: number; // 0..3 cardinal direction
  trafficAxis: 'x' | 'z';
  occupiedByPlayer: boolean;
}

interface WorldNpc {
  id: number;
  role: NpcRole;
  rig: ArticulatedHumanRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  state: NpcSocialState;
  targetX: number;
  targetZ: number;
  walkPhase: number;
  seed: number;
  partnerId: number | null;
  chatTimer: number;
  bubbleText: string;
  bubbleTone: 'friendly' | 'admire' | 'fear' | 'hostile' | 'chat';
  bubbleTimer: number;
  koTimer: number;
  isPolice: boolean;
  shootCooldown: number;
  hitFlash: number;
}

interface BulletTracer {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
  damage: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

export interface TouchControlState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jump: boolean;
  fire: boolean;
  handbrake: boolean;
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onToast: (msg: string) => void;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private textures!: ProceduralTextureSet;

  // Lighting & Atmosphere
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private roadMat!: THREE.MeshStandardMaterial;
  private waterMesh!: THREE.Mesh;
  private emissiveBuildingMats: THREE.MeshStandardMaterial[] = [];
  private streetLampBulbs: THREE.MeshStandardMaterial[] = [];
  private buildingColliders: THREE.Object3D[] = [];

  // Pooled Rain & Particles
  private rainMesh!: THREE.InstancedMesh;
  private rainPositions!: Float32Array;
  private readonly RAIN_COUNT = 520;
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private readonly PARTICLE_COUNT = 140;
  private tracerMesh!: THREE.InstancedMesh;
  private tracers: BulletTracer[] = [];
  private readonly TRACER_COUNT = 32;

  // Mission Beacon
  private beaconGroup!: THREE.Group;
  private beaconRing!: THREE.Mesh;

  // Game Loop
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private titleOrbitAngle = 0.4;

  // State & Save
  private phase: GamePhase = 'title';
  private mode: GameMode = 'story';
  private save: SaveData;
  private cameraMode: CameraMode = 'third_person';
  private gameOverReason: 'wasted' | 'busted' | 'victory' | null = null;

  // Weather & Time
  private weather: WeatherState;
  private timeOfDay = 16.5;
  private passiveIncomeAccum = 0;

  // Player
  private playerRig!: ArticulatedHumanRig;
  private playerX = PLAYER_SPAWN.x;
  private playerY = 0;
  private playerZ = PLAYER_SPAWN.z;
  private playerVy = 0;
  private playerYaw = PLAYER_SPAWN.yaw;
  private camYaw = PLAYER_SPAWN.yaw;
  private camPitch = 0.24;
  private walkPhase = 0;
  private health = 100;
  private maxHealth = 100;
  private armor = 50;
  private maxArmor = 100;
  private stamina = 100;
  private weaponId: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = {
    fists: 999,
    pistol: 84,
    smg: 150,
    rifle: 120,
  };
  private fireCooldown = 0;
  private recentlyFiredTimer = 0;
  private activeVehicle: WorldVehicle | null = null;
  private squashY = 1;

  // Wanted & Police
  private wantedHeat = 0;
  private wantedStars = 0;
  private policeSpawnTimer = 0;
  private policeHeliGroup: THREE.Group | null = null;

  // Entities
  private vehicles: WorldVehicle[] = [];
  private npcs: WorldNpc[] = [];
  private robbedCooldowns = new Map<string, number>();

  // Missions
  private activeMission: MissionSpec | null = null;
  private missionStepIdx = 0;
  private missionKills = 0;
  private dialogueTimer = 0;
  private activeDialogue: { speaker: string; line: string } | null = null;

  // Inputs
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDown = false;
  private pointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touch: TouchControlState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    fire: false,
    handbrake: false,
  };

  // Camera smooth state
  private camPos = new THREE.Vector3(PLAYER_SPAWN.x, 8, PLAYER_SPAWN.z + 14);
  private camLook = new THREE.Vector3(PLAYER_SPAWN.x, 2, PLAYER_SPAWN.z);

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onToast: (msg: string) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onToast = onToast;

    this.save = loadGameFromStorage() ?? createDefaultSaveData();
    this.timeOfDay = this.save.timeOfDay;
    this.weather = createInitialWeather(this.save.weather);

    this.initRendererAndScene();
    this.buildCityWorld();
    this.spawnWorldVehicles();
    this.spawnPlayerAndNpcs();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene() {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2563eb');
    this.fog = new THREE.FogExp2('#60a5fa', 0.0045);
    this.scene.fog = this.fog;

    // Mandatory studio environment map for metallic & clearcoat car paint
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      (this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 480);

    // Warm/cool contrast lighting rig
    this.hemiLight = new THREE.HemisphereLight('#93c5fd', '#1e293b', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff1d6', 2.0);
    this.sunLight.position.set(60, 110, 45);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 110;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
  }

  private buildCityWorld() {
    // 1. Ocean floor & shimmering coastal water surrounding the Miami-Lagos peninsula
    const waterGeo = new THREE.PlaneGeometry(780, 780, 24, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#0369a1',
      roughness: 0.14,
      metalness: 0.65,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = -0.55;
    this.scene.add(this.waterMesh);

    // 2. Sandy Vice Beach strip (south edge)
    const beachGeo = new THREE.BoxGeometry(WORLD_HALF_EXTENT * 2 + 10, 0.7, 36);
    const beachMat = new THREE.MeshStandardMaterial({
      color: '#e5c07b',
      roughness: 0.92,
      metalness: 0.02,
    });
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.position.set(0, -0.35, BEACH_Z_START + 10);
    beach.receiveShadow = true;
    this.scene.add(beach);

    // Marina wooden pier extending into ocean
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.5, 28),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 }),
    );
    pier.position.set(24, 0.1, BEACH_Z_START + 22);
    this.scene.add(pier);

    // 3. Urban Land Deck (sidewalk concrete base)
    const landW = WORLD_HALF_EXTENT * 2;
    const landD = WORLD_HALF_EXTENT + BEACH_Z_START;
    const land = new THREE.Mesh(
      new THREE.BoxGeometry(landW, 0.8, landD),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: this.textures.sidewalkMap,
        roughness: 0.85,
        metalness: 0.05,
      }),
    );
    land.position.set(0, -0.4, (-WORLD_HALF_EXTENT + BEACH_Z_START) * 0.5);
    land.receiveShadow = true;
    this.scene.add(land);

    // 4. Asphalt Road Grid (offset +0.03 above land so zero Z-fighting)
    this.roadMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.textures.asphaltMap,
      roughness: 0.8,
      metalness: 0.08,
    });

    for (const rc of ROAD_COORDS) {
      // North-South Avenues
      const nsRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_WIDTH, landD - 8),
        this.roadMat,
      );
      nsRoad.rotation.x = -Math.PI / 2;
      nsRoad.position.set(rc, 0.03, (-WORLD_HALF_EXTENT + BEACH_Z_START) * 0.5);
      nsRoad.receiveShadow = true;
      this.scene.add(nsRoad);

      // East-West Cross Streets
      const ewRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(landW - 12, ROAD_WIDTH),
        this.roadMat,
      );
      ewRoad.rotation.x = -Math.PI / 2;
      ewRoad.rotation.z = Math.PI / 2;
      ewRoad.position.set(0, 0.035, rc);
      ewRoad.receiveShadow = true;
      this.scene.add(ewRoad);
    }

    // Airport Runway Strip on the west side (x = -108)
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 175),
      this.roadMat,
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(-108, 0.04, -5);
    runway.receiveShadow = true;
    this.scene.add(runway);

    // Elevated Lekki-Miami Coastal Overpass Bridge arch (east side z=-24)
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.8, 10),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 }),
    );
    bridgeDeck.position.set(72, 4.5, -24);
    const pylon1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 12, 1.2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
    );
    pylon1.position.set(58, 6, -24);
    const pylon2 = pylon1.clone();
    pylon2.position.x = 86;
    this.scene.add(bridgeDeck, pylon1, pylon2);

    // 5. All City Buildings
    for (const b of CITY_BUILDINGS) {
      const grp = createBuildingGroup(
        b,
        this.textures,
        this.emissiveBuildingMats,
      );
      this.scene.add(grp);
      this.buildingColliders.push(grp);
    }

    // 6. Tropical Palm Trees & Streetlamps along Ocean Drive & Avenues
    const palmCoords: Array<[number, number]> = [
      [-16, 36], [-16, 62], [16, 36], [16, 62],
      [-60, 84], [-32, 84], [0, 84], [32, 84], [60, 84],
      [-64, -36], [34, -36], [62, -12], [-34, -64],
      [-12, 102], [44, 102], [-56, 102],
    ];
    for (const [px, pz] of palmCoords) {
      const palm = createPalmTreeGroup();
      palm.position.set(px, 0, pz);
      palm.scale.setScalar(0.85 + Math.abs(Math.sin(px + pz)) * 0.35);
      this.scene.add(palm);
    }

    // Streetlamps with glowing bulbs at night
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.8,
      roughness: 0.3,
    });
    for (const rx of ROAD_COORDS) {
      for (const rz of ROAD_COORDS) {
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#fbbf24',
          emissiveIntensity: 0.4,
        });
        this.streetLampBulbs.push(bulbMat);
        const lamp = new THREE.Group();
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.14, 6, 6),
          poleMat,
        );
        pole.position.y = 3;
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.2, 0.4),
          bulbMat,
        );
        head.position.set(0.35, 6, 0);
        lamp.add(pole, head);
        lamp.position.set(rx + 7.2, 0, rz + 7.2);
        this.scene.add(lamp);
      }
    }

    // 7. Pooled Rain Streaks (InstancedMesh)
    const rainGeo = new THREE.BoxGeometry(0.055, 1.65, 0.055);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.72,
    });
    this.rainMesh = new THREE.InstancedMesh(
      rainGeo,
      rainMat,
      this.RAIN_COUNT,
    );
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainPositions = new Float32Array(this.RAIN_COUNT * 3);
    for (let i = 0; i < this.RAIN_COUNT; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 80;
      this.rainPositions[i * 3 + 1] = Math.random() * 34;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    this.scene.add(this.rainMesh);

    // 8. Pooled Impact/Explosion/Spark Particles
    const pGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const pMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _colorA.setRGB(1, 1, 1));
    }
    this.scene.add(this.particleMesh);

    // 9. Pooled Bullet Tracers
    const tGeo = new THREE.BoxGeometry(0.1, 0.1, 0.9);
    const tMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    this.tracerMesh = new THREE.InstancedMesh(tGeo, tMat, this.TRACER_COUNT);
    this.tracerMesh.frustumCulled = false;
    for (let i = 0; i < this.TRACER_COUNT; i++) {
      this.tracers.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        fromPlayer: true,
        damage: 25,
      });
      _mat4.makeScale(0, 0, 0);
      this.tracerMesh.setMatrixAt(i, _mat4);
    }
    this.scene.add(this.tracerMesh);

    // 10. Mission Objective Beacon
    this.beaconGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 32, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 16;
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.9, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        side: THREE.DoubleSide,
      }),
    );
    this.beaconRing.position.y = 0.08;
    this.beaconGroup.add(beam, this.beaconRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  private spawnVehicleInstance(
    specId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isTraffic = false,
    colorOverride?: string,
  ): WorldVehicle {
    const spec =
      VEHICLE_CATALOG.find((v) => v.id === specId) ?? VEHICLE_CATALOG[0];
    const rig = createVehicleModel(
      spec,
      colorOverride ?? this.save.vehicleColors[spec.id],
      this.textures.contactShadowTex,
    );
    rig.group.position.set(x, y, z);
    rig.group.rotation.y = yaw;
    this.scene.add(rig.group);

    const veh: WorldVehicle = {
      id: `${spec.id}_${Math.random().toString(36).slice(2, 7)}`,
      spec,
      rig,
      x,
      y,
      z,
      yaw,
      vx: 0,
      vz: 0,
      vy: 0,
      speed: 0,
      hp: spec.maxHp,
      color: colorOverride ?? this.save.vehicleColors[spec.id] ?? spec.defaultColor,
      isTraffic,
      isPolice: spec.category === 'police',
      trafficDir: Math.floor(Math.random() * 4),
      trafficAxis: Math.random() > 0.5 ? 'x' : 'z',
      occupiedByPlayer: false,
    };
    this.vehicles.push(veh);
    return veh;
  }

  private spawnWorldVehicles() {
    // Player's starter / iconic parked vehicles right near intersection (-24, 24)
    this.spawnVehicleInstance('diablo', -20.2, 0, 22.5, 0, false);
    this.spawnVehicleInstance('voltmoto', -29, 0, 29, -Math.PI / 2, false);
    this.spawnVehicleInstance('corsa', -16, 0, 62, 0, false);
    this.spawnVehicleInstance('stern', 20, 0, -28, Math.PI / 2, false);
    this.spawnVehicleInstance('goliath', 42, 0, -72, Math.PI, false);
    this.spawnVehicleInstance('ranger', 70, 0, 32, 0, false);

    // Airport vehicles
    this.spawnVehicleInstance('viperjet', -108, 0, -25, 0, false);
    this.spawnVehicleInstance('skyhawk', -86, 0, -68, Math.PI * 0.25, false);

    // Harbor Yacht
    this.spawnVehicleInstance('waverunner', 30, -0.35, BEACH_Z_START + 25, 0, false);

    // Ambient city traffic cars along avenues
    const trafficTypes = ['stern', 'ranger', 'goliath', 'corsa'];
    for (let i = 0; i < 9; i++) {
      const rc = ROAD_COORDS[i % ROAD_COORDS.length];
      const along = -80 + ((i * 37) % 150);
      const axisX = i % 2 === 0;
      this.spawnVehicleInstance(
        trafficTypes[i % trafficTypes.length],
        axisX ? along : rc + 2.6,
        0,
        axisX ? rc + 2.6 : along,
        axisX ? Math.PI / 2 : 0,
        true,
      );
    }
  }

  private spawnPlayerAndNpcs() {
    const cust = this.getActiveCustomization();
    this.playerRig = createHumanModel(cust, this.textures.contactShadowTex, false);
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.group);
    this.updatePlayerWeaponVisual();

    // 24 lively NPCs with distinct roles across Miami-Lagos districts
    const roles: NpcRole[] = [
      'commuter',
      'vendor',
      'clubber',
      'beachgoer',
      'vip',
      'rival',
    ];
    const skinTones = ['#5c3824', '#8d5524', '#c68642', '#e0ac69', '#f1c27d'];
    const jacketColors = [
      '#0ea5e9',
      '#ec4899',
      '#f59e0b',
      '#10b981',
      '#a855f7',
      '#ef4444',
    ];
    const hairStyles: Array<CharacterCustomization['hairStyle']> = [
      'fade',
      'locs',
      'bob',
      'slick',
      'afro',
    ];

    for (let i = 0; i < 24; i++) {
      const role = roles[i % roles.length];
      const seed = (i + 1) * 0.137;
      const zone = getNpcRoutineTarget(role, this.timeOfDay, seed);
      const npcCust: CharacterCustomization = {
        presetId: `npc_${i}`,
        skinTone: skinTones[i % skinTones.length],
        hairStyle: hairStyles[i % hairStyles.length],
        hairColor: '#18181b',
        jacketColor:
          role === 'rival'
            ? '#b91c1c'
            : jacketColors[(i * 3) % jacketColors.length],
        pantsColor: '#1e293b',
      };
      const rig = createHumanModel(
        npcCust,
        this.textures.contactShadowTex,
        false,
      );
      const startX = zone.x + Math.sin(i * 2.1) * 10;
      const startZ = zone.z + Math.cos(i * 1.7) * 10;
      rig.group.position.set(startX, 0, startZ);
      this.scene.add(rig.group);

      this.npcs.push({
        id: i + 1,
        role,
        rig,
        x: startX,
        z: startZ,
        yaw: Math.random() * Math.PI * 2,
        hp: role === 'rival' ? 85 : 55,
        state: 'strolling',
        targetX: zone.x + (Math.random() - 0.5) * 20,
        targetZ: zone.z + (Math.random() - 0.5) * 20,
        walkPhase: Math.random() * 6,
        seed,
        partnerId: null,
        chatTimer: 0,
        bubbleText: '',
        bubbleTone: 'chat',
        bubbleTimer: 0,
        koTimer: 0,
        isPolice: false,
        shootCooldown: 0,
        hitFlash: 0,
      });
    }
  }

  private getActiveCustomization(): CharacterCustomization {
    const id = this.save.activeCharacterId;
    return (
      this.save.customizations[id] ??
      CHARACTER_PRESETS[0].defaultCustomization
    );
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleWindowBlur);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.pointerDragging = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    const code = e.code;
    if (!this.keys.has(code)) {
      this.justPressed.add(code);
    }
    this.keys.add(code);

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (this.phase === 'playing') e.preventDefault();
    }

    if (this.phase === 'playing') {
      if (code === 'KeyF') this.toggleVehicleEntry();
      if (code === 'KeyE') this.triggerWorldInteract();
      if (code === 'KeyV') this.cycleCameraMode();
      if (code === 'Digit1') this.selectWeapon('fists');
      if (code === 'Digit2') this.selectWeapon('pistol');
      if (code === 'Digit3') this.selectWeapon('smg');
      if (code === 'Digit4') this.selectWeapon('rifle');
      if (code === 'KeyM') this.setMuted(!soundEngine.isMuted());
      if (code === 'Escape' || code === 'KeyP') this.pauseGame();
    } else if (this.phase === 'paused') {
      if (code === 'Escape' || code === 'KeyP') this.resumeGame();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    soundEngine.unlock();
    if (this.phase !== 'playing') return;
    this.pointerDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (e.button === 0 && !this.activeVehicle) {
      this.mouseDown = true;
      this.tryPlayerAttack();
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.pointerDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.2, 0.85);
  };

  private handlePointerUp = () => {
    this.pointerDragging = false;
    this.mouseDown = false;
  };

  // --- Public UI Controls ---

  public startGame(mode?: GameMode, useSaved = true) {
    soundEngine.unlock();
    if (mode) this.mode = mode;
    if (!useSaved) {
      this.save = createDefaultSaveData();
      saveGameToStorage(this.save);
    }
    this.phase = 'playing';
    this.gameOverReason = null;
    this.health = this.maxHealth;
    this.armor = 50;
    this.wantedHeat = 0;
    this.wantedStars = 0;
    document.body.dataset.state = 'playing';

    if (this.mode === 'story' && !this.activeMission && this.save.completedMissions.length === 0) {
      this.startMission(STORY_MISSIONS[0].id);
    }
    this.emitHud();
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.keys.clear();
    this.mouseDown = false;
    soundEngine.silenceLoops();
    this.emitHud();
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public returnToTitle() {
    this.phase = 'title';
    this.gameOverReason = null;
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.mouseDown = false;
    soundEngine.silenceLoops();
    this.emitHud();
  }

  public respawnAfterDefeat() {
    if (this.activeVehicle) {
      this.activeVehicle.occupiedByPlayer = false;
      this.activeVehicle = null;
    }
    this.playerRig.group.visible = true;
    // Respawn outside St. Jude Hospital
    this.playerX = 0;
    this.playerY = 0;
    this.playerZ = 14;
    this.health = this.maxHealth;
    this.armor = 50;
    this.wantedHeat = 0;
    this.wantedStars = 0;
    this.save.cash = Math.max(0, this.save.cash - 500);
    this.phase = 'playing';
    this.gameOverReason = null;
    document.body.dataset.state = 'playing';
    this.onToast('Discharged from St. Jude Memorial Hospital (-$500)');
    this.emitHud();
  }

  public setMode(mode: GameMode) {
    this.mode = mode;
    this.emitHud();
  }

  public setMuted(muted: boolean) {
    soundEngine.setMuted(muted);
    this.emitHud();
  }

  public cycleCameraMode() {
    const order: CameraMode[] = ['third_person', 'first_person', 'cinematic'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    this.onToast(
      next === 'first_person'
        ? 'Camera: First-Person View'
        : next === 'cinematic'
          ? 'Camera: Cinematic Action'
          : 'Camera: Third-Person Chase',
    );
    this.emitHud();
  }

  public setWeather(w: WeatherType, autoCycle = false) {
    this.weather = setWeatherTarget(this.weather, w, autoCycle);
    this.save.weather = w;
    this.onToast(`Weather: ${w.toUpperCase()}`);
    this.emitHud();
  }

  public setTimeOfDay(hour: number) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.save.timeOfDay = this.timeOfDay;
    this.emitHud();
  }

  public selectWeapon(id: WeaponId) {
    if (!this.save.unlockedWeapons.includes(id)) {
      this.onToast(`${WEAPON_CATALOG[id].name} not unlocked yet!`);
      return;
    }
    this.weaponId = id;
    this.updatePlayerWeaponVisual();
    this.emitHud();
  }

  private updatePlayerWeaponVisual() {
    if (!this.playerRig) return;
    this.playerRig.weaponMesh.visible = this.weaponId !== 'fists';
  }

  public switchCharacter(presetId: string) {
    const preset = CHARACTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.save.activeCharacterId = preset.id;
    this.applyPlayerCustomization(this.getActiveCustomization());
    this.onToast(`Switched protagonist: ${preset.name}`);
    this.emitHud();
  }

  public updateCustomization(patch: Partial<CharacterCustomization>) {
    const id = this.save.activeCharacterId;
    const current = this.getActiveCustomization();
    const updated = { ...current, ...patch };
    this.save.customizations[id] = updated;
    this.applyPlayerCustomization(updated);
    this.emitHud();
  }

  private applyPlayerCustomization(cust: CharacterCustomization) {
    if (!this.playerRig) return;
    this.playerRig.skinMat.color.set(cust.skinTone);
    this.playerRig.jacketMat.color.set(cust.jacketColor);
    this.playerRig.pantsMat.color.set(cust.pantsColor);
    this.playerRig.hairMat.color.set(cust.hairColor);
  }

  public buyPropertyAction(propertyId: string) {
    const res = buyProperty(this.save, propertyId);
    this.save = res.save;
    if (res.ok) {
      soundEngine.playCashChime();
      saveGameToStorage(this.save);
    }
    this.onToast(res.message);
    this.emitHud();
  }

  public buyVehicleAction(vehicleId: string) {
    const res = buyVehicle(this.save, vehicleId);
    this.save = res.save;
    if (res.ok) {
      soundEngine.playCashChime();
      saveGameToStorage(this.save);
    }
    this.onToast(res.message);
    this.emitHud();
  }

  public spawnOwnedVehicle(vehicleId: string) {
    if (!this.save.ownedVehicles.includes(vehicleId)) {
      this.onToast('Purchase this vehicle first!');
      return;
    }
    const spec = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
    if (!spec) return;
    const fx = this.playerX - Math.sin(this.playerYaw) * 6;
    const fz = this.playerZ - Math.cos(this.playerYaw) * 6;
    const spawnZ = spec.category === 'boat' ? BEACH_Z_START + 22 : fz;
    const spawnX = spec.category === 'boat' ? 24 : fx;
    const spawnY = spec.category === 'boat' ? -0.35 : 0;
    this.spawnVehicleInstance(spec.id, spawnX, spawnY, spawnZ, this.playerYaw, false);
    soundEngine.playDoorOrBlip();
    this.onToast(`Delivered ${spec.name} nearby!`);
    this.emitHud();
  }

  public paintCurrentVehicle(color: string) {
    if (!this.activeVehicle) {
      this.onToast('Get inside a vehicle to customize its paint!');
      return;
    }
    this.activeVehicle.color = color;
    this.activeVehicle.rig.bodyMat.color.set(color);
    this.save.vehicleColors[this.activeVehicle.spec.id] = color;
    saveGameToStorage(this.save);
    soundEngine.playDoorOrBlip();
    this.onToast(`Resprayed ${this.activeVehicle.spec.name}!`);
    this.emitHud();
  }

  public buyWeaponAction(weaponId: WeaponId) {
    const res = buyWeapon(this.save, weaponId);
    this.save = res.save;
    if (res.ok) {
      this.weaponId = weaponId;
      this.ammo[weaponId] = WEAPON_CATALOG[weaponId].ammoMax;
      this.updatePlayerWeaponVisual();
      soundEngine.playCashChime();
      saveGameToStorage(this.save);
    }
    this.onToast(res.message);
    this.emitHud();
  }

  public startMission(missionId: string) {
    const m = STORY_MISSIONS.find((ms) => ms.id === missionId);
    if (!m) return;
    this.activeMission = m;
    this.missionStepIdx = 0;
    this.missionKills = 0;
    this.showStepDialogue(m.steps[0]);
    this.onToast(`Mission Started: ${m.title}`);
    this.emitHud();
  }

  public abandonMission() {
    this.activeMission = null;
    this.activeDialogue = null;
    this.beaconGroup.visible = false;
    this.emitHud();
  }

  private showStepDialogue(step: MissionSpec['steps'][number]) {
    if (step.dialogueSpeaker && step.dialogueLine) {
      this.activeDialogue = {
        speaker: step.dialogueSpeaker,
        line: step.dialogueLine,
      };
      this.dialogueTimer = 7.5;
    }
  }

  public saveNow() {
    this.save.timeOfDay = this.timeOfDay;
    this.save.weather = this.weather.current;
    saveGameToStorage(this.save);
    soundEngine.playDoorOrBlip();
    this.onToast('Game progress saved!');
  }

  public resetSave() {
    this.save = createDefaultSaveData();
    saveGameToStorage(this.save);
    this.applyPlayerCustomization(this.getActiveCustomization());
    this.onToast('Save data reset.');
    this.emitHud();
  }

  public setTouchInput(patch: Partial<TouchControlState>) {
    Object.assign(this.touch, patch);
  }

  public triggerAction(action: 'vehicle' | 'interact' | 'fire' | 'camera') {
    if (action === 'vehicle') this.toggleVehicleEntry();
    if (action === 'interact') this.triggerWorldInteract();
    if (action === 'fire') this.tryPlayerAttack();
    if (action === 'camera') this.cycleCameraMode();
  }

  // --- Gameplay Actions ---

  private toggleVehicleEntry() {
    if (this.activeVehicle) {
      // Exit vehicle to left side
      const v = this.activeVehicle;
      v.occupiedByPlayer = false;
      this.activeVehicle = null;
      this.playerX = v.x - Math.cos(v.yaw) * 2.4;
      this.playerZ = v.z + Math.sin(v.yaw) * 2.4;
      this.playerY = v.y;
      this.playerRig.group.visible = true;
      soundEngine.playDoorOrBlip();
      this.emitHud();
      return;
    }

    // Find nearest vehicle within 5.5m
    let best: WorldVehicle | null = null;
    let bestDist = 5.5;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }

    if (best) {
      best.occupiedByPlayer = true;
      best.isTraffic = false;
      this.activeVehicle = best;
      this.playerRig.group.visible = false;
      soundEngine.playDoorOrBlip();

      if (best.isPolice || best.spec.luxuryScore >= 8) {
        // Hijacking a police car or high-end car adds heat if cops/peds see
        this.addCrimeHeat(best.isPolice ? 32 : 12);
      }
      this.onToast(`Driving ${best.spec.name}`);
      this.emitHud();
    }
  }

  private triggerWorldInteract() {
    // 1. Check active mission interact step
    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIdx];
      if (step && step.type === 'interact') {
        const d = Math.hypot(this.playerX - step.targetX, this.playerZ - step.targetZ);
        if (d <= step.radius + 3) {
          this.advanceMissionStep();
          return;
        }
      }
    }

    // 2. Check rob-able buildings (Bank / Jewelry)
    for (const b of CITY_BUILDINGS) {
      if (b.robberyReward) {
        const d = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
        if (d < Math.max(b.width, b.depth) * 0.65 + 6) {
          const cd = this.robbedCooldowns.get(b.id) ?? 0;
          if (cd > 0) {
            this.onToast(`${b.name} vault locked for ${Math.ceil(cd)}s`);
            return;
          }
          this.robbedCooldowns.set(b.id, 60);
          this.save.cash += b.robberyReward;
          this.save.respect += 120;
          this.addCrimeHeat(75); // Triggers 3-star response!
          soundEngine.playCashChime();
          this.spawnParticleBurst(this.playerX, 1.5, this.playerZ, 18, '#facc15');
          this.onToast(
            `Robbed ${b.name}! +$${b.robberyReward.toLocaleString()} (Wanted!)`,
          );
          this.emitHud();
          return;
        }
      }

      // Property buy shortcut right at the building door
      if (b.propertyId && !this.save.ownedProperties.includes(b.propertyId)) {
        const d = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
        if (d < Math.max(b.width, b.depth) * 0.6 + 6) {
          this.buyPropertyAction(b.propertyId);
          return;
        }
      }
    }

    // 3. Socialize with nearest NPC (Greet / Befriend or Taunt Rival)
    let nearNpc: WorldNpc | null = null;
    let minD = 5.5;
    for (const n of this.npcs) {
      if (n.state === 'knocked_out') continue;
      const d = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      if (d < minD) {
        minD = d;
        nearNpc = n;
      }
    }
    if (nearNpc) {
      if (nearNpc.role === 'rival') {
        this.save.rivalries += 1;
        nearNpc.state = 'confronting';
        nearNpc.bubbleText = 'Watch yourself—this block is ours!';
        nearNpc.bubbleTone = 'hostile';
        nearNpc.bubbleTimer = 4.0;
        this.onToast('Rivalry intensified! Watch your back.');
      } else {
        this.save.friendships += 1;
        this.save.respect += 15;
        nearNpc.state = 'reacting_player';
        nearNpc.bubbleText = 'Bless up! Great seeing you around town.';
        nearNpc.bubbleTone = 'friendly';
        nearNpc.bubbleTimer = 4.0;
        soundEngine.playDoorOrBlip();
        this.onToast('Friendship +1 · Respect +15');
      }
      this.emitHud();
    }
  }

  private tryPlayerAttack() {
    if (this.fireCooldown > 0 || this.activeVehicle) return;
    const spec = WEAPON_CATALOG[this.weaponId];
    this.fireCooldown = 1 / spec.fireRate;
    this.recentlyFiredTimer = 4.0;

    if (this.weaponId === 'fists') {
      soundEngine.playImpact(0.7);
      // Check melee hit against nearby NPCs
      const fx = -Math.sin(this.playerYaw);
      const fz = -Math.cos(this.playerYaw);
      for (const npc of this.npcs) {
        if (npc.state === 'knocked_out') continue;
        const dx = npc.x - this.playerX;
        const dz = npc.z - this.playerZ;
        const d = Math.hypot(dx, dz);
        if (d < spec.range && (dx * fx + dz * fz) / Math.max(d, 0.01) > 0.2) {
          this.damageNpc(npc, spec.damage);
          break;
        }
      }
      return;
    }

    if (this.ammo[this.weaponId] <= 0) {
      this.onToast('Out of ammo! Switched to Street Combat.');
      this.selectWeapon('fists');
      return;
    }

    this.ammo[this.weaponId] -= 1;
    soundEngine.playGunshot(this.weaponId === 'rifle');
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
    this.addCrimeHeat(14);

    // Spawn bullet tracer in aim direction
    const yaw = this.camYaw;
    const spread = (Math.random() - 0.5) * spec.spread;
    const dirX = -Math.sin(yaw + spread);
    const dirZ = -Math.cos(yaw + spread);
    this.spawnTracer(
      this.playerX + dirX * 0.7,
      this.playerY + 1.35,
      this.playerZ + dirZ * 0.7,
      dirX * 82,
      0,
      dirZ * 82,
      true,
      spec.damage,
    );
    this.spawnParticleBurst(
      this.playerX + dirX * 0.9,
      this.playerY + 1.35,
      this.playerZ + dirZ * 0.9,
      4,
      '#fde047',
    );
  }

  private damageNpc(npc: WorldNpc, dmg: number) {
    npc.hp -= dmg;
    npc.hitFlash = 0.08;
    this.hitstopTimer = 0.035;
    this.spawnParticleBurst(npc.x, 1.2, npc.z, 8, '#ef4444');
    soundEngine.playImpact(1.0);

    if (npc.hp <= 0) {
      npc.state = 'knocked_out';
      npc.koTimer = 18;
      this.save.cash += npc.role === 'rival' ? 450 : 120;
      this.addCrimeHeat(npc.isPolice ? 55 : 24);
      if (
        this.activeMission &&
        this.activeMission.steps[this.missionStepIdx]?.type === 'eliminate'
      ) {
        this.missionKills += 1;
        if (this.missionKills >= 3) {
          this.advanceMissionStep();
        }
      }
    } else if (npc.role === 'rival' || npc.isPolice) {
      npc.state = 'confronting';
    } else {
      npc.state = 'fleeing';
    }
  }

  private addCrimeHeat(amount: number) {
    const prevStars = this.wantedStars;
    this.wantedHeat = Math.min(440, this.wantedHeat + amount);
    this.wantedStars = computeWantedStarsFromHeat(this.wantedHeat);
    if (this.wantedStars > prevStars) {
      const resp = getPoliceResponseForStars(this.wantedStars);
      this.onToast(`WANTED ${this.wantedStars}★ — ${resp.label}`);
    }
  }

  private spawnTracer(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    fromPlayer: boolean,
    damage: number,
  ) {
    for (const t of this.tracers) {
      if (!t.active) {
        t.active = true;
        t.x = x;
        t.y = y;
        t.z = z;
        t.vx = vx;
        t.vy = vy;
        t.vz = vz;
        t.life = 0.9;
        t.fromPlayer = fromPlayer;
        t.damage = damage;
        return;
      }
    }
  }

  private spawnParticleBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: string,
  ) {
    _colorA.set(hex);
    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = (Math.random() - 0.5) * 8;
        p.vy = 2 + Math.random() * 5;
        p.vz = (Math.random() - 0.5) * 8;
        p.life = 0.45 + Math.random() * 0.35;
        p.maxLife = p.life;
        p.size = 0.65 + Math.random() * 0.7;
        p.r = _colorA.r;
        p.g = _colorA.g;
        p.b = _colorA.b;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private advanceMissionStep() {
    if (!this.activeMission) return;
    if (this.activeMission.id === 'm_bank_heist' && this.missionStepIdx === 1) {
      this.addCrimeHeat(110); // 3-star bank alarm!
    }
    if (this.activeMission.id === 'm_police_escape' && this.missionStepIdx === 0) {
      this.addCrimeHeat(380); // 6-star breakout!
    }
    this.missionStepIdx += 1;
    if (this.missionStepIdx >= this.activeMission.steps.length) {
      const done = this.activeMission;
      this.save.cash += done.rewardCash;
      this.save.respect += done.rewardRespect;
      if (!this.save.completedMissions.includes(done.id)) {
        this.save.completedMissions.push(done.id);
      }
      soundEngine.playCashChime();
      saveGameToStorage(this.save);
      this.onToast(
        `MISSION COMPLETE: ${done.title}! +$${done.rewardCash.toLocaleString()}`,
      );
      this.activeMission = null;
      this.beaconGroup.visible = false;
      this.emitHud();
      return;
    }
    this.missionKills = 0;
    this.showStepDialogue(this.activeMission.steps[this.missionStepIdx]);
    soundEngine.playDoorOrBlip();
    this.emitHud();
  }

  // --- Main Loop & Pacing ---

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase === 'title') {
      this.updateTitleFlyover(dt);
      this.updateEnvironmentVisuals(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.justPressed.clear();
    this.scheduleNextTick();
  }

  private updateTitleFlyover(dt: number) {
    this.titleOrbitAngle += dt * 0.14;
    const r = 92;
    this.camera.position.set(
      Math.cos(this.titleOrbitAngle) * r,
      36 + Math.sin(this.titleOrbitAngle * 1.6) * 8,
      Math.sin(this.titleOrbitAngle) * r + 15,
    );
    this.camera.lookAt(0, 12, -10);
    this.updateTrafficAndNpcsAmbient(dt);
  }

  private updateEnvironmentVisuals(dt: number) {
    // Advance weather smoothly
    const weatherRes = stepWeather(this.weather, dt);
    this.weather = weatherRes.state;
    if (weatherRes.thunderTriggered && this.phase === 'playing') {
      soundEngine.playThunder();
    }

    // Gentle day/night cycle (1 game hour = ~25 real seconds)
    this.timeOfDay = (this.timeOfDay + dt * 0.04) % 24;

    // Sky & Sun lighting from timeOfDay + weather
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.clamp(sunHeight * 1.4 + 0.35, 0, 1);

    this.sunLight.position.set(
      Math.cos(sunAngle) * 110,
      Math.max(18, sunHeight * 120),
      45,
    );
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);

    const isGolden = this.timeOfDay > 16.5 && this.timeOfDay < 19.5;
    _colorA.set(isGolden ? '#ff9e64' : '#fff5dc'); // warm sun
    _colorB.set('#475569'); // cool storm/night fill
    const stormDarken = 1 - this.weather.rainIntensity * 0.45;
    this.sunLight.color.copy(_colorA).lerp(_colorB, 1 - dayFactor);
    this.sunLight.intensity =
      (0.35 + dayFactor * 1.9) * stormDarken +
      this.weather.lightningFlash * 3.5;

    this.hemiLight.intensity = 0.4 + dayFactor * 0.55;

    // Sky background & fog color continuity
    _colorA.set('#0b1120'); // Midnight Miami neon sky
    _colorB.set(
      this.weather.fogFactor > 0.65
        ? '#94a3b8'
        : isGolden
          ? '#fb923c'
          : '#38bdf8',
    );
    _colorA.lerp(_colorB, dayFactor * (1 - this.weather.rainIntensity * 0.35));
    if (this.weather.lightningFlash > 0.2) {
      _colorA.lerp(new THREE.Color('#e0f2fe'), this.weather.lightningFlash * 0.6);
    }
    this.scene.background = _colorA;
    this.fog.color.copy(_colorA);
    this.fog.density =
      0.0022 +
      this.weather.fogFactor * 0.016 +
      this.weather.rainIntensity * 0.004;

    // Wet road sheen during rain & thunderstorms!
    if (this.roadMat) {
      this.roadMat.roughness = 0.82 - this.weather.wetness * 0.66;
      this.roadMat.metalness = 0.08 + this.weather.wetness * 0.38;
    }

    // Night emissives on skyscraper windows & streetlamps
    const nightGlow = 1 - dayFactor;
    for (const mat of this.emissiveBuildingMats) {
      mat.emissiveIntensity = 0.2 + nightGlow * 0.9;
    }
    for (const b of this.streetLampBulbs) {
      b.emissiveIntensity = 0.25 + nightGlow * 1.4;
    }

    // Water shimmer
    this.waterMesh.position.y = -0.55 + Math.sin(performance.now() * 0.0018) * 0.08;

    // Rain instanced streaks
    if (this.weather.rainIntensity > 0.08) {
      this.rainMesh.visible = true;
      const activeCount = Math.floor(this.RAIN_COUNT * this.weather.rainIntensity);
      this.rainMesh.count = activeCount;
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (let i = 0; i < activeCount; i++) {
        let rx = this.rainPositions[i * 3];
        let ry = this.rainPositions[i * 3 + 1];
        let rz = this.rainPositions[i * 3 + 2];
        ry -= dt * (34 + this.weather.rainIntensity * 14);
        if (ry < 0) {
          ry = 32 + Math.random() * 8;
          rx = (Math.random() - 0.5) * 75;
          rz = (Math.random() - 0.5) * 75;
        }
        this.rainPositions[i * 3] = rx;
        this.rainPositions[i * 3 + 1] = ry;
        this.rainPositions[i * 3 + 2] = rz;
        _mat4.makeTranslation(cx + rx, ry, cz + rz);
        this.rainMesh.setMatrixAt(i, _mat4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.visible = false;
    }
  }

  private updateGameplay(dt: number) {
    // Hitstop freeze for heavy hits
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticlesAndTracers(dt);
      return;
    }

    this.updateEnvironmentVisuals(dt);

    // Passive business income tick
    const incPerSec = computePassiveIncomePerSecond(this.save.ownedProperties);
    if (incPerSec > 0) {
      this.passiveIncomeAccum += incPerSec * dt;
      if (this.passiveIncomeAccum >= 50) {
        const payout = Math.floor(this.passiveIncomeAccum);
        this.save.cash += payout;
        this.passiveIncomeAccum -= payout;
      }
    }

    // Cooldowns
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.recentlyFiredTimer = Math.max(0, this.recentlyFiredTimer - dt);
    for (const [k, v] of this.robbedCooldowns.entries()) {
      if (v <= dt) this.robbedCooldowns.delete(k);
      else this.robbedCooldowns.set(k, v - dt);
    }
    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) this.activeDialogue = null;
    }

    // Continuous fire if holding mouse or touch fire
    if ((this.mouseDown || this.touch.fire) && !this.activeVehicle) {
      this.tryPlayerAttack();
    }

    // Player on-foot or in-vehicle simulation
    if (this.activeVehicle) {
      this.updatePlayerDriving(dt);
    } else {
      this.updatePlayerOnFoot(dt);
    }

    this.updateTrafficAndNpcsAmbient(dt);
    this.updatePoliceAI(dt);
    this.updateParticlesAndTracers(dt);
    this.updateMissionProgress(dt);
    this.updateCamera(dt);

    soundEngine.updateLoops(
      dt,
      Boolean(this.activeVehicle),
      this.activeVehicle?.speed ?? 0,
      this.weather.rainIntensity,
      this.wantedStars,
      true,
    );

    // Emit HUD snapshot at <= 10Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayerOnFoot(dt: number) {
    let moveForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      this.touch.moveY;
    let moveRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touch.moveX;

    const len = Math.hypot(moveForward, moveRight);
    if (len > 1) {
      moveForward /= len;
      moveRight /= len;
    }

    // Q/E also rotate camera horizontally on keyboard-only play
    if (this.keys.has('KeyQ')) this.camYaw += dt * 2.2;

    const isSprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint) &&
      this.stamina > 5;
    if (isSprinting && len > 0.1) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }

    const inWater = !isOnLand(this.playerX, this.playerZ) || this.playerZ > BEACH_Z_START + 16;
    const baseSpeed = inWater ? 4.8 : isSprinting ? 11.2 : 6.4;

    if (len > 0.05) {
      const fX = -Math.sin(this.camYaw);
      const fZ = -Math.cos(this.camYaw);
      const rX = Math.cos(this.camYaw);
      const rZ = -Math.sin(this.camYaw);

      const wx = fX * moveForward + rX * moveRight;
      const wz = fZ * moveForward + rZ * moveRight;
      const targetYaw = Math.atan2(-wx, -wz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);

      this.playerX += wx * baseSpeed * dt;
      this.playerZ += wz * baseSpeed * dt;
      this.walkPhase += baseSpeed * dt * 1.45;
    }

    // Jump & Gravity / Swim buoyancy
    if (inWater) {
      this.playerY = THREE.MathUtils.lerp(this.playerY, -0.55, dt * 6);
      this.playerVy = 0;
    } else {
      if ((this.justPressed.has('Space') || this.touch.jump) && this.playerY <= 0.05) {
        this.playerVy = 7.4;
        this.squashY = 1.18;
      }
      this.playerVy -= 20 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY < 0) {
        if (this.playerVy < -5) this.squashY = 0.82;
        this.playerY = 0;
        this.playerVy = 0;
      }
    }

    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 10, dt);

    // Clamp to outer ocean boundary & resolve building collisions
    this.playerX = THREE.MathUtils.clamp(this.playerX, -OCEAN_LIMIT, OCEAN_LIMIT);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ, -OCEAN_LIMIT, OCEAN_LIMIT);
    const col = resolveBuildingCollision(this.playerX, this.playerZ, 0.55);
    this.playerX = col.x;
    this.playerZ = col.z;

    // Articulated limbs synced to travel phase
    const swing = len > 0.05 ? Math.sin(this.walkPhase) * (isSprinting ? 0.78 : 0.5) : 0;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.8;
    this.playerRig.rightArm.rotation.x =
      this.weaponId === 'fists' ? swing * 0.8 : -1.25;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.group.scale.set(
      1 + (1 - this.squashY) * 0.5,
      this.squashY,
      1 + (1 - this.squashY) * 0.5,
    );
  }

  private updatePlayerDriving(dt: number) {
    const v = this.activeVehicle!;
    const throttle =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      this.touch.moveY;
    const steer =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touch.moveX;
    const handbrake = this.keys.has('Space') || this.touch.handbrake;
    const ascend =
      (this.keys.has('Space') || this.keys.has('KeyE') ? 1 : 0) -
      (this.keys.has('ShiftLeft') ? 1 : 0);

    const grip = computeVehicleGrip(this.weather);
    const out = stepVehicleKinematics({
      x: v.x,
      y: v.y,
      z: v.z,
      yaw: v.yaw,
      vx: v.vx,
      vz: v.vz,
      vy: v.vy,
      throttle,
      steer,
      handbrake,
      ascend,
      category: v.spec.category,
      topSpeed: v.spec.topSpeed,
      accel: v.spec.accel,
      handling: v.spec.handling,
      grip,
      dt,
    });

    v.x = out.x;
    v.y = out.y;
    v.z = out.z;
    v.yaw = out.yaw;
    v.vx = out.vx;
    v.vz = out.vz;
    v.vy = out.vy;
    v.speed = out.speed;

    // Skid smoke particles in drift or wet roads
    if (out.skidding && Math.random() < 0.45) {
      this.spawnParticleBurst(v.x, v.y + 0.25, v.z, 2, '#cbd5e1');
    }

    // Wheel spin & rotor spin
    for (const w of v.rig.wheels) {
      w.rotation.x -= v.speed * dt * 1.4;
    }
    if (v.rig.rotor) {
      v.rig.rotor.rotation.y += dt * 18;
    }

    // Sync player position with vehicle
    this.playerX = v.x;
    this.playerY = v.y;
    this.playerZ = v.z;
    this.playerYaw = v.yaw;
    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.y = v.yaw;

    // Gentle camera align behind moving vehicle when not dragging
    if (!this.pointerDragging && v.speed > 4) {
      let diff = v.yaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * 2.4);
    }
  }

  private updateTrafficAndNpcsAmbient(dt: number) {
    // 1. Ambient traffic cars cruise along city avenues
    for (const v of this.vehicles) {
      if (!v.isTraffic || v.occupiedByPlayer) continue;
      const moveSpeed = v.isPolice && this.wantedStars > 0 ? 22 + this.wantedStars * 2 : 11;
      if (v.isPolice && this.wantedStars > 0 && this.phase === 'playing') {
        // Police pursuit steering toward player
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        const dist = Math.hypot(dx, dz);
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += diff * Math.min(1, dt * 3.5);
        if (dist > 6.5) {
          v.x += -Math.sin(v.yaw) * moveSpeed * dt;
          v.z += -Math.cos(v.yaw) * moveSpeed * dt;
        }
        const col = resolveBuildingCollision(v.x, v.z, 1.8);
        v.x = col.x;
        v.z = col.z;
        if (v.rig.sirenBar) {
          const flash = Math.floor(performance.now() / 160) % 2 === 0;
          (v.rig.sirenBar.red.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 3 : 0.2;
          (v.rig.sirenBar.blue.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 0.2 : 3;
        }
      } else {
        v.x += -Math.sin(v.yaw) * moveSpeed * dt;
        v.z += -Math.cos(v.yaw) * moveSpeed * dt;
        if (Math.abs(v.x) > WORLD_HALF_EXTENT - 10 || Math.abs(v.z) > BEACH_Z_START - 6) {
          v.yaw += Math.PI;
          v.x = THREE.MathUtils.clamp(v.x, -WORLD_HALF_EXTENT + 12, WORLD_HALF_EXTENT - 12);
          v.z = THREE.MathUtils.clamp(v.z, -WORLD_HALF_EXTENT + 12, BEACH_Z_START - 8);
        }
      }
      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.y = v.yaw;
      for (const w of v.rig.wheels) w.rotation.x -= moveSpeed * dt * 1.3;
    }

    // 2. NPC Routines, Social Interactions, and Player Reactions
    const playerCtx = {
      x: this.playerX,
      z: this.playerZ,
      inVehicle: Boolean(this.activeVehicle),
      vehicleLuxury: this.activeVehicle?.spec.luxuryScore ?? 0,
      weaponDrawn: !this.activeVehicle && this.weaponId !== 'fists',
      recentlyFired: this.recentlyFiredTimer > 0,
      wantedStars: this.wantedStars,
      friendships: this.save.friendships,
      rivalries: this.save.rivalries,
    };

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (npc.hitFlash > 0) {
        npc.hitFlash -= dt;
        npc.rig.jacketMat.emissive.set(npc.hitFlash > 0 ? '#ffffff' : '#000000');
      }
      if (npc.bubbleTimer > 0) npc.bubbleTimer -= dt;

      if (npc.state === 'knocked_out') {
        npc.koTimer -= dt;
        npc.rig.group.rotation.x = THREE.MathUtils.damp(npc.rig.group.rotation.x, Math.PI / 2, 10, dt);
        if (npc.koTimer <= 0) {
          npc.state = 'strolling';
          npc.hp = 60;
          npc.rig.group.rotation.x = 0;
        }
        continue;
      }

      if (npc.isPolice && this.phase === 'playing') {
        this.stepPoliceOfficer(npc, dt);
        continue;
      }

      const dPlayer = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);

      // Evaluate player presence reaction
      if (this.phase === 'playing' && dPlayer < 22) {
        const reaction = evaluateNpcSocialReaction(npc.role, dPlayer, playerCtx, npc.seed);
        if (reaction) {
          npc.state = reaction.state;
          if (npc.bubbleTimer <= 0) {
            npc.bubbleText = reaction.line;
            npc.bubbleTone = reaction.tone;
            npc.bubbleTimer = 3.8;
          }
          if (reaction.state === 'fleeing') {
            const awayX = npc.x - this.playerX;
            const awayZ = npc.z - this.playerZ;
            const d = Math.max(0.1, Math.hypot(awayX, awayZ));
            npc.targetX = npc.x + (awayX / d) * 24;
            npc.targetZ = npc.z + (awayZ / d) * 24;
          } else if (reaction.state === 'confronting') {
            npc.targetX = this.playerX;
            npc.targetZ = this.playerZ;
            if (dPlayer < 15 && npc.shootCooldown <= 0) {
              npc.shootCooldown = 1.6;
              this.fireEnemyShot(npc);
            }
          }
        }
      }

      npc.shootCooldown = Math.max(0, npc.shootCooldown - dt);

      // NPC-to-NPC social chatting when strolling calmly
      if (npc.state === 'strolling' && npc.chatTimer <= 0) {
        for (let j = i + 1; j < this.npcs.length; j++) {
          const other = this.npcs[j];
          if (other.isPolice || other.state !== 'strolling') continue;
          const pairDist = Math.hypot(npc.x - other.x, npc.z - other.z);
          if (pairDist < 3.2) {
            npc.state = 'chatting';
            other.state = 'chatting';
            npc.chatTimer = 4.2;
            other.chatTimer = 4.2;
            npc.partnerId = other.id;
            other.partnerId = npc.id;
            npc.bubbleText = pickNpcPairChatter(npc.seed + this.timeOfDay);
            npc.bubbleTone = 'chat';
            npc.bubbleTimer = 4.0;
            npc.yaw = Math.atan2(-(other.x - npc.x), -(other.z - npc.z));
            other.yaw = Math.atan2(-(npc.x - other.x), -(npc.z - other.z));
            break;
          }
        }
      }

      if (npc.state === 'chatting') {
        npc.chatTimer -= dt;
        npc.rig.leftArm.rotation.x = Math.sin(performance.now() * 0.006) * 0.35 - 0.3;
        npc.rig.rightArm.rotation.x = Math.cos(performance.now() * 0.006) * 0.35 - 0.3;
        if (npc.chatTimer <= 0) {
          npc.state = 'strolling';
          npc.chatTimer = 8; // cooldown before next chat
        }
      } else if (npc.state === 'reacting_player') {
        npc.yaw = Math.atan2(-(this.playerX - npc.x), -(this.playerZ - npc.z));
        npc.rig.rightArm.rotation.x = -2.4 + Math.sin(performance.now() * 0.01) * 0.4;
        if (dPlayer > 12) npc.state = 'strolling';
      } else {
        // Move toward routine target
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.2) {
          const zone = getNpcRoutineTarget(npc.role, this.timeOfDay, npc.seed + Math.random());
          npc.targetX = zone.x + (Math.random() - 0.5) * 26;
          npc.targetZ = zone.z + (Math.random() - 0.5) * 26;
          if (npc.state === 'fleeing') npc.state = 'strolling';
        } else {
          const spd = npc.state === 'fleeing' ? 6.2 : 2.5;
          npc.yaw = Math.atan2(-dx, -dz);
          npc.x += (dx / dist) * spd * dt;
          npc.z += (dz / dist) * spd * dt;
          npc.walkPhase += spd * dt * 1.6;
          const swing = Math.sin(npc.walkPhase) * 0.55;
          npc.rig.leftLeg.rotation.x = swing;
          npc.rig.rightLeg.rotation.x = -swing;
          npc.rig.leftArm.rotation.x = -swing * 0.7;
          npc.rig.rightArm.rotation.x = swing * 0.7;
        }
      }

      const col = resolveBuildingCollision(npc.x, npc.z, 0.5);
      npc.x = THREE.MathUtils.clamp(col.x, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      npc.z = THREE.MathUtils.clamp(col.z, -WORLD_HALF_EXTENT + 4, BEACH_Z_START + 12);
      npc.rig.group.position.set(npc.x, 0, npc.z);
      npc.rig.group.rotation.y = npc.yaw;
    }
  }

  private stepPoliceOfficer(cop: WorldNpc, dt: number) {
    if (this.wantedStars === 0) {
      cop.rig.group.visible = false;
      return;
    }
    cop.rig.group.visible = true;
    const dx = this.playerX - cop.x;
    const dz = this.playerZ - cop.z;
    const dist = Math.hypot(dx, dz);
    cop.yaw = Math.atan2(-dx, -dz);
    if (dist > 8) {
      const spd = 5.2 + this.wantedStars * 0.5;
      cop.x += (dx / dist) * spd * dt;
      cop.z += (dz / dist) * spd * dt;
      cop.walkPhase += spd * dt * 1.6;
      const swing = Math.sin(cop.walkPhase) * 0.6;
      cop.rig.leftLeg.rotation.x = swing;
      cop.rig.rightLeg.rotation.x = -swing;
    }
    cop.shootCooldown = Math.max(0, cop.shootCooldown - dt);
    const visRange = 36 * computeVisibilityMultiplier(this.weather);
    if (dist < visRange && cop.shootCooldown <= 0 && this.wantedStars >= 2) {
      cop.shootCooldown = Math.max(0.7, 1.8 - this.wantedStars * 0.16);
      this.fireEnemyShot(cop);
    }
    // Busted check if 1-star officer catches slow/stopped player on foot
    if (dist < 2.2 && !this.activeVehicle && this.wantedStars >= 1 && this.health < 22) {
      this.triggerGameOver('busted');
    }
    const col = resolveBuildingCollision(cop.x, cop.z, 0.5);
    cop.x = col.x;
    cop.z = col.z;
    cop.rig.group.position.set(cop.x, 0, cop.z);
    cop.rig.group.rotation.y = cop.yaw;
  }

  private fireEnemyShot(shooter: WorldNpc) {
    const dx = this.playerX - shooter.x;
    const dz = this.playerZ - shooter.z;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    const speed = 56;
    soundEngine.playGunshot(false);
    this.spawnTracer(
      shooter.x,
      1.35,
      shooter.z,
      (dx / d) * speed + (Math.random() - 0.5) * 4,
      0,
      (dz / d) * speed + (Math.random() - 0.5) * 4,
      false,
      shooter.isPolice ? 7 + this.wantedStars * 1.5 : 8,
    );
  }

  private updatePoliceAI(dt: number) {
    if (this.wantedStars === 0) {
      if (this.policeHeliGroup) this.policeHeliGroup.visible = false;
      return;
    }

    const resp = getPoliceResponseForStars(this.wantedStars);
    const visRange = 42 * computeVisibilityMultiplier(this.weather);

    // Check if any police unit has sight on player
    let inSight = false;
    let activePoliceCars = 0;
    let activePoliceOfficers = 0;

    for (const v of this.vehicles) {
      if (v.isPolice && !v.occupiedByPlayer) {
        activePoliceCars++;
        if (Math.hypot(v.x - this.playerX, v.z - this.playerZ) < visRange) {
          inSight = true;
        }
      }
    }
    for (const n of this.npcs) {
      if (n.isPolice && n.state !== 'knocked_out') {
        activePoliceOfficers++;
        if (Math.hypot(n.x - this.playerX, n.z - this.playerZ) < visRange) {
          inSight = true;
        }
      }
    }

    // Spawn pursuit police cruisers / SWAT / foot officers up to star limit
    this.policeSpawnTimer -= dt;
    if (this.policeSpawnTimer <= 0) {
      this.policeSpawnTimer = 3.2;
      if (activePoliceCars < resp.maxPursuitVehicles) {
        const angle = Math.random() * Math.PI * 2;
        const sx = THREE.MathUtils.clamp(
          this.playerX + Math.cos(angle) * 48,
          -WORLD_HALF_EXTENT + 12,
          WORLD_HALF_EXTENT - 12,
        );
        const sz = THREE.MathUtils.clamp(
          this.playerZ + Math.sin(angle) * 48,
          -WORLD_HALF_EXTENT + 12,
          BEACH_Z_START - 8,
        );
        this.spawnVehicleInstance(
          resp.tacticalUnits ? 'goliath' : 'cruiser',
          sx,
          0,
          sz,
          0,
          true,
          resp.tacticalUnits ? '#09090b' : undefined,
        ).isPolice = true;
      }
      if (activePoliceOfficers < resp.maxFootOfficers) {
        const copCust: CharacterCustomization = {
          presetId: 'cop',
          skinTone: '#8d5524',
          hairStyle: 'fade',
          hairColor: '#111827',
          jacketColor: resp.tacticalUnits ? '#09090b' : '#1e3a8a',
          pantsColor: '#0f172a',
        };
        const rig = createHumanModel(copCust, this.textures.contactShadowTex, true);
        rig.weaponMesh.visible = resp.armedResponse;
        const angle = Math.random() * Math.PI * 2;
        const sx = THREE.MathUtils.clamp(
          this.playerX + Math.cos(angle) * 32,
          -WORLD_HALF_EXTENT + 8,
          WORLD_HALF_EXTENT - 8,
        );
        const sz = THREE.MathUtils.clamp(
          this.playerZ + Math.sin(angle) * 32,
          -WORLD_HALF_EXTENT + 8,
          BEACH_Z_START - 6,
        );
        rig.group.position.set(sx, 0, sz);
        this.scene.add(rig.group);
        this.npcs.push({
          id: 900 + this.npcs.length,
          role: 'commuter',
          rig,
          x: sx,
          z: sz,
          yaw: 0,
          hp: resp.tacticalUnits ? 120 : 75,
          state: 'confronting',
          targetX: this.playerX,
          targetZ: this.playerZ,
          walkPhase: 0,
          seed: Math.random(),
          partnerId: null,
          chatTimer: 0,
          bubbleText: '',
          bubbleTone: 'hostile',
          bubbleTimer: 0,
          koTimer: 0,
          isPolice: true,
          shootCooldown: 0.8,
          hitFlash: 0,
        });
      }
    }

    // Helicopter pursuit at 5-6 stars
    if (resp.helicopterSupport) {
      if (!this.policeHeliGroup) {
        const heliRig = createVehicleModel(
          VEHICLE_CATALOG.find((v) => v.id === 'skyhawk')!,
          '#0f172a',
          this.textures.contactShadowTex,
        );
        this.policeHeliGroup = heliRig.group;
        this.scene.add(this.policeHeliGroup);
      }
      this.policeHeliGroup.visible = true;
      const t = performance.now() * 0.001;
      this.policeHeliGroup.position.set(
        this.playerX + Math.cos(t * 0.7) * 24,
        24,
        this.playerZ + Math.sin(t * 0.7) * 24,
      );
      this.policeHeliGroup.lookAt(this.playerX, 0, this.playerZ);
      inSight = true;
    } else if (this.policeHeliGroup) {
      this.policeHeliGroup.visible = false;
    }

    // Cooldown wanted heat when out of sight
    this.wantedHeat = stepWantedHeat(this.wantedHeat, inSight, dt, this.weather);
    const nextStars = computeWantedStarsFromHeat(this.wantedHeat);
    if (nextStars < this.wantedStars) {
      this.wantedStars = nextStars;
      if (nextStars === 0) {
        this.onToast('Escaped the police! Wanted level cleared.');
      }
    }
  }

  private updateParticlesAndTracers(dt: number) {
    // Update particles
    for (let i = 0; i < this.PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) {
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _scale.set(s, s, s);
      _mat4.compose(_vecA.set(p.x, p.y, p.z), _quat.identity(), _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _colorA.setRGB(p.r, p.g, p.b));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Update bullet tracers
    for (let i = 0; i < this.TRACER_COUNT; i++) {
      const t = this.tracers[i];
      if (!t.active) {
        _mat4.makeScale(0, 0, 0);
        this.tracerMesh.setMatrixAt(i, _mat4);
        continue;
      }
      t.life -= dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;

      if (t.fromPlayer) {
        for (const npc of this.npcs) {
          if (npc.state === 'knocked_out') continue;
          if (Math.hypot(npc.x - t.x, npc.z - t.z) < 0.95) {
            this.damageNpc(npc, t.damage);
            t.life = 0;
            break;
          }
        }
      } else {
        const hitRadius = this.activeVehicle ? 1.8 : 0.75;
        if (Math.hypot(this.playerX - t.x, this.playerZ - t.z) < hitRadius) {
          this.damagePlayer(t.damage);
          t.life = 0;
        }
      }

      if (t.life <= 0) {
        t.active = false;
        _mat4.makeScale(0, 0, 0);
        this.tracerMesh.setMatrixAt(i, _mat4);
      } else {
        const yaw = Math.atan2(-t.vx, -t.vz);
        _euler.set(0, yaw, 0);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, 1);
        _mat4.compose(_vecA.set(t.x, t.y, t.z), _quat, _scale);
        this.tracerMesh.setMatrixAt(i, _mat4);
      }
    }
    this.tracerMesh.instanceMatrix.needsUpdate = true;
  }

  private damagePlayer(dmg: number) {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
    if (this.activeVehicle) {
      this.activeVehicle.hp -= dmg * 0.65;
      if (this.activeVehicle.hp <= 0) {
        this.spawnParticleBurst(this.playerX, 1.5, this.playerZ, 26, '#f97316');
        this.toggleVehicleEntry();
        dmg *= 1.5;
      } else {
        return;
      }
    }
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.7);
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.health = Math.max(0, this.health - dmg);
    if (this.health <= 0) {
      this.triggerGameOver('wasted');
    }
  }

  private triggerGameOver(reason: 'wasted' | 'busted' | 'victory') {
    this.phase = 'gameover';
    this.gameOverReason = reason;
    document.body.dataset.state = 'gameover';
    soundEngine.silenceLoops();
    this.emitHud();
  }

  private updateMissionProgress(dt: number) {
    if (!this.activeMission) {
      this.beaconGroup.visible = false;
      return;
    }
    const step = this.activeMission.steps[this.missionStepIdx];
    if (!step) return;

    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(step.targetX, 0, step.targetZ);
    this.beaconRing.rotation.z += dt * 1.4;

    const d = Math.hypot(this.playerX - step.targetX, this.playerZ - step.targetZ);
    if (step.type === 'goto' && d <= step.radius) {
      this.advanceMissionStep();
    } else if (step.type === 'escape_police' && d <= step.radius && this.wantedStars === 0) {
      this.advanceMissionStep();
    }
  }

  private updateCamera(dt: number) {
    if (this.cameraMode === 'first_person') {
      const eyeY = this.activeVehicle ? this.playerY + 1.35 : this.playerY + 1.65;
      _vecA.set(this.playerX, eyeY, this.playerZ);
      this.camera.position.copy(_vecA);
      const lookYaw = this.activeVehicle ? this.playerYaw : this.camYaw;
      _vecB.set(
        this.playerX - Math.sin(lookYaw) * 20,
        eyeY - Math.sin(this.camPitch) * 10,
        this.playerZ - Math.cos(lookYaw) * 20,
      );
      this.camera.lookAt(_vecB);
      if (this.playerRig) this.playerRig.group.visible = false;
      return;
    }

    if (!this.activeVehicle && this.playerRig) {
      this.playerRig.group.visible = true;
    }

    const dist =
      this.cameraMode === 'cinematic'
        ? 14
        : this.activeVehicle
          ? this.activeVehicle.spec.category === 'jet'
            ? 15
            : 9.2
          : 6.4;
    const height =
      this.cameraMode === 'cinematic'
        ? 5.2
        : this.activeVehicle
          ? 3.6
          : 2.6;

    const anchorX = this.playerX;
    const anchorY = this.playerY + 1.5;
    const anchorZ = this.playerZ;

    const desiredX = anchorX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const desiredY = anchorY + height + Math.sin(this.camPitch) * dist * 0.7;
    const desiredZ = anchorZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    // Wall pull-in raycast against building colliders so camera never clips inside skyscrapers
    _vecA.set(anchorX, anchorY, anchorZ);
    _vecB.set(desiredX, desiredY, desiredZ);
    _vecC.copy(_vecB).sub(_vecA);
    const fullDist = _vecC.length();
    if (fullDist > 0.1) {
      _vecC.divideScalar(fullDist);
      this.raycaster.set(_vecA, _vecC);
      this.raycaster.far = fullDist;
      const hits = this.raycaster.intersectObjects(this.buildingColliders, true);
      if (hits.length > 0 && hits[0].distance < fullDist) {
        const safeDist = Math.max(1.8, hits[0].distance - 0.6);
        _vecB.copy(_vecA).addScaledVector(_vecC, safeDist);
      }
    }

    const alpha = 1 - Math.exp(-10 * dt);
    this.camPos.lerp(_vecB, alpha);
    _vecA.set(anchorX, anchorY + 0.5, anchorZ);
    this.camLook.lerp(_vecA, alpha);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Trauma camera shake
    if (this.shakeTrauma > 0) {
      const s = this.shakeTrauma * this.shakeTrauma;
      this.camera.rotation.z += (Math.random() - 0.5) * 0.08 * s;
      this.camera.rotation.x += (Math.random() - 0.5) * 0.06 * s;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    }
  }

  private getContextualPrompt(): string | null {
    if (this.activeVehicle) return null;

    for (const v of this.vehicles) {
      if (Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 5.2) {
        return `[F] Drive ${v.spec.name}`;
      }
    }

    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIdx];
      if (step?.type === 'interact') {
        if (Math.hypot(this.playerX - step.targetX, this.playerZ - step.targetZ) < step.radius + 3) {
          return `[E] ${step.instruction}`;
        }
      }
    }

    for (const b of CITY_BUILDINGS) {
      const d = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
      if (b.robberyReward && d < Math.max(b.width, b.depth) * 0.65 + 6) {
        return `[E] Rob ${b.name} ($${b.robberyReward.toLocaleString()})`;
      }
      if (b.propertyId && !this.save.ownedProperties.includes(b.propertyId)) {
        const prop = PROPERTY_LISTINGS.find((p) => p.id === b.propertyId);
        if (prop && d < Math.max(b.width, b.depth) * 0.6 + 6) {
          return `[E] Buy ${prop.name} ($${prop.price.toLocaleString()})`;
        }
      }
    }

    for (const n of this.npcs) {
      if (n.state !== 'knocked_out' && !n.isPolice) {
        if (Math.hypot(n.x - this.playerX, n.z - this.playerZ) < 5.2) {
          return n.role === 'rival'
            ? '[E] Confront Rival'
            : '[E] Greet Citizen (Friendship +1)';
        }
      }
    }

    return null;
  }

  private emitHud() {
    const netWorth = computeNetWorth(this.save);
    const cityRank = computeCityRank(netWorth);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    // Project visible NPC social bubbles
    const socialBubbles: SocialReaction[] = [];
    if (this.phase === 'playing') {
      for (const npc of this.npcs) {
        if (npc.bubbleTimer > 0 && npc.bubbleText && socialBubbles.length < 4) {
          const dist = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);
          if (dist < 28) {
            _vecA.set(npc.x, 2.35, npc.z).project(this.camera);
            if (_vecA.z >= -1 && _vecA.z <= 1) {
              const sx = ((_vecA.x + 1) * 0.5) * w;
              const sy = ((-_vecA.y + 1) * 0.5) * h;
              if (sx > 40 && sx < w - 40 && sy > 40 && sy < h - 40) {
                socialBubbles.push({
                  id: npc.id,
                  text: npc.bubbleText,
                  tone: npc.bubbleTone,
                  screenX: Math.round(sx),
                  screenY: Math.round(sy),
                  visible: true,
                });
              }
            }
          }
        }
      }
    }

    // Radar blips within 90m
    const radarBlips: HudSnapshot['radarBlips'] = [];
    for (const v of this.vehicles) {
      const dx = v.x - this.playerX;
      const dz = v.z - this.playerZ;
      if (Math.hypot(dx, dz) < 95 && !v.occupiedByPlayer) {
        radarBlips.push({
          dx,
          dz,
          kind: v.isPolice && this.wantedStars > 0 ? 'police' : 'vehicle',
        });
      }
    }
    for (const p of PROPERTY_LISTINGS) {
      const dx = p.x - this.playerX;
      const dz = p.z - this.playerZ;
      if (Math.hypot(dx, dz) < 120) {
        radarBlips.push({ dx, dz, kind: 'property' });
      }
    }
    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIdx];
      if (step) {
        radarBlips.push({
          dx: step.targetX - this.playerX,
          dz: step.targetZ - this.playerZ,
          kind: 'mission',
        });
      }
    }

    const step = this.activeMission?.steps[this.missionStepIdx];
    const progressText =
      step?.type === 'eliminate' ? `${this.missionKills}/3 Eliminated` : null;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      cash: Math.round(this.save.cash),
      netWorth,
      respect: Math.round(this.save.respect),
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      stamina: Math.round(this.stamina),
      wantedStars: this.wantedStars,
      wantedCooldown: Math.min(1, this.wantedHeat / 360),
      weaponId: this.weaponId,
      ammo: { ...this.ammo },
      inVehicle: Boolean(this.activeVehicle),
      vehicleName: this.activeVehicle?.spec.name ?? '',
      vehicleCategory: this.activeVehicle?.spec.category ?? null,
      vehicleSpeedKmh: Math.round((this.activeVehicle?.speed ?? 0) * 3.6),
      vehicleHp: Math.round(this.activeVehicle?.hp ?? 0),
      vehicleMaxHp: this.activeVehicle?.spec.maxHp ?? 100,
      vehicleColor: this.activeVehicle?.color ?? '#facc15',
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      weather: this.weather.next,
      weatherWetness: this.weather.wetness,
      districtName: getDistrictName(this.playerX, this.playerZ),
      activeCharacterId: this.save.activeCharacterId,
      activeMissionId: this.activeMission?.id ?? null,
      activeMissionTitle: this.activeMission?.title ?? null,
      activeMissionStepText: step?.instruction ?? null,
      activeMissionProgress: progressText,
      dialogue: this.activeDialogue,
      interactionPrompt: this.getContextualPrompt(),
      ownedProperties: [...this.save.ownedProperties],
      ownedVehicles: [...this.save.ownedVehicles],
      completedMissions: [...this.save.completedMissions],
      friendships: this.save.friendships,
      rivalries: this.save.rivalries,
      cityRank,
      muted: soundEngine.isMuted(),
      gameOverReason: this.gameOverReason,
      socialBubbles,
      radarBlips,
      playerYaw: this.playerYaw,
      playerX: this.playerX,
      playerZ: this.playerZ,
    });
  }

  public getSaveData(): SaveData {
    return this.save;
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    soundEngine.silenceLoops();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
