import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BikeId,
  BikeSpec,
  CameraMode,
  ControlInputs,
  EnvironmentId,
  EnvironmentInfo,
  GameModeId,
  GameSettings,
  RiderConfig,
  RidingMode,
  TelemetrySnapshot,
  TimeOfDayMode,
  WeatherMode,
} from './types';
import { ENVIRONMENTS, getBikeById } from './data';
import { LiveDashboardTexture, createShowroomFloorTexture } from './textures';
import { BuiltBike, buildSuperbike } from './models/bikeBuilder';
import {
  LoadedCustomBikeSource,
  applyTexturesToBikeRoot,
  buildCustomBikeFromSource,
  resolveCustomBikeSource,
} from './models/customBikeLoader';
import {
  clearSavedCustomBike,
  loadCustomBikeSource,
  saveCustomBikeSource,
} from './customBikeStorage';
import { BuiltRider, buildRider } from './models/riderBuilder';
import {
  TrafficVehicle,
  TrafficVehicleKind,
  buildTrafficVehicle,
} from './models/trafficBuilder';
import {
  PhysicsState,
  createInitialPhysicsState,
  stepMotorcyclePhysics,
  triggerShift,
} from './engine/physics';
import {
  WorldController,
  buildEnvironmentWorld,
  sampleRoadSpline,
} from './engine/worldBuilder';
import { SuperbikeAudioEngine } from './audio';

export type EngineSceneMode = 'menu' | 'garage' | 'rider' | 'playing';

export interface EngineCallbacks {
  onTelemetry: (t: TelemetrySnapshot) => void;
  onRunFinished?: (result: {
    mode: GameModeId;
    distanceKm: number;
    topSpeedKmh: number;
    score: number;
    elapsedSec: number;
    bestLapSec: number | null;
  }) => void;
}

const CAMERA_ORDER: CameraMode[] = ['rider', 'tank', 'tail', 'chase', 'cinematic'];
const RIDING_MODE_ORDER: RidingMode[] = ['RAIN', 'ROAD', 'SPORT', 'TRACK'];

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private anisotropy: number;

  public readonly audio = new SuperbikeAudioEngine();
  private dashTex: LiveDashboardTexture;

  private sceneMode: EngineSceneMode = 'menu';
  private settings: GameSettings;
  private riderConfig: RiderConfig;
  private currentBikeSpec: BikeSpec;

  // Showroom studio
  private studioGroup = new THREE.Group();
  private showroomBike: BuiltBike | null = null;
  private showroomRider: BuiltRider | null = null;
  private turntableAngle = -0.52;
  private garageOrbitYaw = -0.52;
  private garageOrbitPitch = 0.22;
  private garageZoom = 3.25;
  private riderOrbitYaw = 0.28;
  private riderOrbitPitch = 0.10;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Gameplay state
  private gameMode: GameModeId = 'free_ride';
  private currentEnv: EnvironmentInfo = ENVIRONMENTS[0];
  private world: WorldController | null = null;
  private playerBike: BuiltBike | null = null;
  private playerRider: BuiltRider | null = null;
  private customBikeSource: LoadedCustomBikeSource | null = null;
  private customBikeName: string | null = null;
  private customBikeGen = 0;
  private physics: PhysicsState;
  private inputs: ControlInputs = {
    steer: 0,
    throttle: 0,
    frontBrake: 0,
    rearBrake: 0,
    clutch: false,
    leanUp: false,
    leanDown: false,
    nitro: false,
  };
  private cameraMode: CameraMode = 'rider';
  private freeLook = false;
  private lookBehind = false;
  private lookBehindBlend = 0;
  private freeLookYaw = 0;
  private freeLookPitch = 0;
  private weather: WeatherMode = 'overcast';
  private timeOfDay: TimeOfDayMode = 'day';
  private dismounted = false;
  private standingOnBike = false;
  private riderFootX = 0;
  private riderFootZ = 0;
  private riderFootYaw = 0;
  private walkPhase = 0;
  private walkSpeed = 0;

  // Burnout tire smoke particle pool
  private smokeGroup = new THREE.Group();
  private smokeTex: THREE.CanvasTexture | null = null;
  private smokePuffs: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
  }[] = [];
  private smokeSpawnAccum = 0;

  // AI traffic & race rivals
  private trafficGroup = new THREE.Group();
  private vehicles: TrafficVehicle[] = [];
  private score = 0;
  private nearMisses = 0;
  private lap = 1;
  private totalLaps = 3;
  private lapStartSec = 0;
  private lastLapSec: number | null = null;
  private bestLapSec: number | null = null;
  private raceStatus: 'active' | 'finished' | 'crashed' = 'active';
  private finishReported = false;
  private crashedCooldown = 0;
  private crashRollDir = 1;

  // Pre-allocated temp vectors to avoid GC
  private _camPosTarget = new THREE.Vector3();
  private _camLookTarget = new THREE.Vector3();
  private _currCamPos = new THREE.Vector3(1.2, 1.35, 3.2);
  private _currCamLook = new THREE.Vector3(0, 0.72, 0);

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private lastTelemetryMs = 0;
  private clockElapsed = 0;

  // Bound event listeners
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    initialBikeId: BikeId,
    riderConfig: RiderConfig,
    settings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = { ...settings };
    this.riderConfig = { ...riderConfig };
    this.currentBikeSpec = getBikeById(initialBikeId);
    this.physics = createInitialPhysicsState(this.currentBikeSpec, false);

    // Detect software WebGL cleanly via renderer string
    this.isSoftwareGl = (() => {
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
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyGraphicsQuality(settings.graphics);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040406);

    // Zero-dependency PBR studio environment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.06, 650);
    this.dashTex = new LiveDashboardTexture(this.anisotropy);

    this.buildShowroomStudio();
    this.scene.add(this.studioGroup);
    this.scene.add(this.trafficGroup);
    this.trafficGroup.visible = false;

    this.rebuildShowroomBike();
    this.rebuildShowroomRider();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.onResizeBound = () => this.handleResize();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = () => {
      this.isDraggingOrbit = false;
    };
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextLostBound = (e) => {
      e.preventDefault();
    };

    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private buildShowroomStudio(): void {
    // Dark slate showroom floor matching screenshot vibe
    const floorTex = createShowroomFloorTexture(this.anisotropy);
    const floorGeo = new THREE.CircleGeometry(14, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.28,
      metalness: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.studioGroup.add(floor);

    // Subtle glowing red vertical light pillar bars (signature motif from screenshot!)
    const redBarMat = new THREE.MeshBasicMaterial({ color: 0xef233c });
    const barGeo = new THREE.BoxGeometry(0.032, 3.6, 0.032);
    const pillarPositions = [
      [-1.7, 1.8, -3.2],
      [0.45, 1.8, -3.6],
      [2.8, 1.8, -2.9],
    ];
    pillarPositions.forEach(([x, y, z]) => {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 4.4, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.6, metalness: 0.5 }),
      );
      col.position.set(x, y, z - 0.08);
      this.studioGroup.add(col);
      const strip = new THREE.Mesh(barGeo, redBarMat);
      strip.position.set(x, y, z + 0.08);
      this.studioGroup.add(strip);
    });

    // Overhead cool white key light + subtle crimson & blue rim lights
    const key = new THREE.SpotLight(0xffffff, 24, 18, Math.PI / 4, 0.65, 1.3);
    key.position.set(2.2, 5.4, 3.8);
    key.target.position.set(0, 0.7, 0);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
    }
    this.studioGroup.add(key, key.target);

    const fill = new THREE.HemisphereLight(0xcbd5e1, 0x160a0d, 0.9);
    this.studioGroup.add(fill);

    const redRim = new THREE.PointLight(0xff1e3c, 16, 12, 1.5);
    redRim.position.set(-2.8, 1.6, -2.4);
    this.studioGroup.add(redRim);

    const blueRim = new THREE.PointLight(0x3b82f6, 12, 12, 1.5);
    blueRim.position.set(3.2, 2.0, -1.8);
    this.studioGroup.add(blueRim);

    const frontFill = new THREE.DirectionalLight(0xe2e8f0, 0.85);
    frontFill.position.set(1.5, 2.4, 4.5);
    this.studioGroup.add(frontFill);
  }

  private rebuildShowroomBike(): void {
    if (this.showroomBike) {
      this.studioGroup.remove(this.showroomBike.root);
      this.showroomBike.dispose();
    }
    this.showroomBike = buildSuperbike(this.currentBikeSpec, this.dashTex.texture, this.anisotropy);
    this.showroomBike.headlightSpot.intensity = 0;
    this.showroomBike.kickstandPivot.rotation.x = 1.05; // kickstand parked visually in showroom
    this.showroomBike.leanPivot.rotation.z = THREE.MathUtils.degToRad(5.5);
    this.showroomBike.root.visible = this.sceneMode !== 'rider';
    this.studioGroup.add(this.showroomBike.root);

    if (this.customBikeSource) {
      const gen = this.customBikeGen;
      const src = this.customBikeSource;
      buildCustomBikeFromSource(src, this.currentBikeSpec, this.dashTex.texture, this.anisotropy)
        .then(({ bike }) => {
          if (this.disposed || gen !== this.customBikeGen) {
            bike.dispose();
            return;
          }
          if (this.showroomBike) {
            this.studioGroup.remove(this.showroomBike.root);
            this.showroomBike.dispose();
          }
          bike.headlightSpot.intensity = 0;
          bike.kickstandPivot.rotation.x = 1.05;
          bike.leanPivot.rotation.z = THREE.MathUtils.degToRad(5.5);
          bike.root.visible = this.sceneMode !== 'rider';
          this.showroomBike = bike;
          this.studioGroup.add(bike.root);
        })
        .catch(() => {
          // Keep stock showroom bike on unexpected parse error
        });
    }
  }

  private rebuildShowroomRider(): void {
    if (this.showroomRider) {
      this.studioGroup.remove(this.showroomRider.root);
      this.showroomRider.dispose();
    }
    this.showroomRider = buildRider(this.riderConfig, this.anisotropy);
    this.showroomRider.setPose('standing');
    this.showroomRider.root.position.set(0, 0, 0);
    this.showroomRider.root.visible = this.sceneMode === 'rider';
    this.studioGroup.add(this.showroomRider.root);
  }

  public setSceneMode(mode: EngineSceneMode): void {
    if (this.sceneMode === mode) return;
    this.sceneMode = mode;

    if (mode === 'playing') {
      this.studioGroup.visible = false;
      this.trafficGroup.visible = true;
    } else {
      this.clearGameplayWorld();
      this.studioGroup.visible = true;
      this.trafficGroup.visible = false;
      this.scene.background = new THREE.Color(0x040406);
      this.scene.fog = new THREE.FogExp2(0x040406, 0.055);
      if (this.showroomBike) this.showroomBike.root.visible = mode !== 'rider';
      if (this.showroomRider) this.showroomRider.root.visible = mode === 'rider';
      if (mode === 'garage') {
        this.garageZoom = 3.25;
        this.garageOrbitYaw = -0.52;
        this.garageOrbitPitch = 0.22;
      } else if (mode === 'rider') {
        this.riderOrbitYaw = 0.28;
        this.riderOrbitPitch = 0.1;
      }
      this.audio.update({
        active: false,
        engineOn: false,
        rpm: 0,
        redlineRpm: 14000,
        speedKmh: 0,
        throttleAmt: 0,
        brakeAmt: 0,
      });
    }
  }

  public selectBike(bikeId: BikeId): void {
    const changed = this.currentBikeSpec.id !== bikeId;
    this.currentBikeSpec = getBikeById(bikeId);
    if (changed && this.customBikeSource) {
      this.customBikeSource = null;
      this.customBikeName = null;
      this.customBikeGen += 1;
      void clearSavedCustomBike();
    }
    this.audio.setBike(this.currentBikeSpec);
    this.rebuildShowroomBike();
  }

  public getCustomBikeName(): string | null {
    return this.customBikeName;
  }

  private swapPlayerBike(nextBike: BuiltBike): void {
    const oldBike = this.playerBike;
    const riderMounted = this.playerRider && !this.dismounted;
    if (riderMounted && this.playerRider) {
      this.playerRider.root.parent?.remove(this.playerRider.root);
    }
    if (oldBike) {
      this.scene.remove(oldBike.root);
      oldBike.dispose();
    }
    this.playerBike = nextBike;
    this.playerBike.root.position.set(this.physics.lateralOffset, 0, 0);
    this.playerBike.root.rotation.y = this.physics.headingRad;
    this.playerBike.leanPivot.rotation.z = this.physics.leanAngleRad;
    this.playerBike.chassisGroup.rotation.x = this.physics.pitchRad;
    this.scene.add(this.playerBike.root);
    if (riderMounted && this.playerRider) {
      this.playerBike.riderMount.add(this.playerRider.root);
      this.playerRider.root.rotation.set(0, 0, 0);
      this.syncRiderPose();
    }
  }

  public async importCustomBike(
    files: FileList | File[],
  ): Promise<{ name: string; riggedParts: string[]; textureCount: number }> {
    const source = await resolveCustomBikeSource(files);
    const { bike, riggedParts, textureCount } = await buildCustomBikeFromSource(
      source,
      this.currentBikeSpec,
      this.dashTex.texture,
      this.anisotropy,
    );
    if (this.disposed) {
      bike.dispose();
      throw new Error('Engine disposed.');
    }

    this.customBikeSource = source;
    this.customBikeName = source.label;
    this.customBikeGen += 1;
    void saveCustomBikeSource(source);

    if (this.sceneMode === 'playing') {
      this.swapPlayerBike(bike);
    } else {
      bike.dispose();
    }
    this.rebuildShowroomBike();
    this.audio.playClick(true);
    this.emitTelemetry();
    return { name: source.label, riggedParts, textureCount };
  }

  public async restoreCustomBike(): Promise<{
    name: string;
    riggedParts: string[];
    textureCount: number;
  } | null> {
    const source = await loadCustomBikeSource();
    if (!source || this.disposed) return null;
    const { bike, riggedParts, textureCount } = await buildCustomBikeFromSource(
      source,
      this.currentBikeSpec,
      this.dashTex.texture,
      this.anisotropy,
    );
    if (this.disposed) {
      bike.dispose();
      return null;
    }

    this.customBikeSource = source;
    this.customBikeName = source.label;
    this.customBikeGen += 1;

    if (this.sceneMode === 'playing') {
      this.swapPlayerBike(bike);
    } else {
      bike.dispose();
    }
    this.rebuildShowroomBike();
    this.emitTelemetry();
    return { name: source.label, riggedParts, textureCount };
  }

  public async applyCustomTextures(files: FileList | File[]): Promise<number> {
    if (!this.customBikeSource) {
      throw new Error('Import a 3D bike first.');
    }
    const entries = Array.from(files).map((f) => ({ name: f.name, blob: f as Blob }));
    let applied = 0;
    if (this.sceneMode === 'playing' && this.playerBike) {
      applied = await applyTexturesToBikeRoot(
        this.playerBike.root,
        entries,
        this.anisotropy,
        true,
      );
    }
    if (this.showroomBike && this.customBikeName) {
      const showroomApplied = await applyTexturesToBikeRoot(
        this.showroomBike.root,
        entries,
        this.anisotropy,
        true,
      );
      applied = Math.max(applied, showroomApplied);
    }
    if (applied > 0) {
      this.customBikeSource.extraTextureFiles.push(...entries);
      void saveCustomBikeSource(this.customBikeSource);
      this.audio.playClick(true);
    }
    return applied;
  }

  public async flipCustomBike(): Promise<void> {
    if (!this.customBikeSource) return;
    const prevOffset = this.customBikeSource.yawOffsetRad ?? 0;
    this.customBikeSource.yawOffsetRad = (prevOffset + Math.PI) % (Math.PI * 2);
    this.customBikeGen += 1;
    const gen = this.customBikeGen;
    void saveCustomBikeSource(this.customBikeSource);

    if (this.sceneMode === 'playing') {
      const { bike } = await buildCustomBikeFromSource(
        this.customBikeSource,
        this.currentBikeSpec,
        this.dashTex.texture,
        this.anisotropy,
      );
      if (this.disposed || gen !== this.customBikeGen || this.sceneMode !== 'playing') {
        bike.dispose();
        return;
      }
      this.swapPlayerBike(bike);
    }
    this.rebuildShowroomBike();
    this.audio.playClick(true);
    this.emitTelemetry();
  }

  public clearCustomBike(): void {
    this.customBikeSource = null;
    this.customBikeName = null;
    this.customBikeGen += 1;
    void clearSavedCustomBike();
    if (this.sceneMode === 'playing') {
      const stockBike = buildSuperbike(this.currentBikeSpec, this.dashTex.texture, this.anisotropy);
      this.swapPlayerBike(stockBike);
    }
    this.rebuildShowroomBike();
    this.audio.playClick();
    this.emitTelemetry();
  }

  public updateRiderConfig(cfg: RiderConfig): void {
    this.riderConfig = { ...cfg };
    this.showroomRider?.updateConfig(this.riderConfig);
    this.playerRider?.updateConfig(this.riderConfig);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.audio.applySettings(this.settings);
    this.applyGraphicsQuality(settings.graphics);
  }

  private applyGraphicsQuality(quality: GameSettings['graphics']): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const maxDpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(maxDpr, 1.3));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(maxDpr, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } else {
      this.renderer.setPixelRatio(Math.min(maxDpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  public startSession(mode: GameModeId, envId: EnvironmentId): void {
    this.audio.unlock(this.settings, this.currentBikeSpec);
    this.gameMode = mode;
    this.currentEnv = ENVIRONMENTS.find((e) => e.id === envId) ?? ENVIRONMENTS[0];
    this.timeOfDay = this.currentEnv.defaultTime;
    this.weather = this.currentEnv.id === 'highway' ? 'overcast' : 'clear';
    this.cameraMode = this.settings.defaultCamera;
    this.freeLook = false;
    this.lookBehind = false;
    this.lookBehindBlend = 0;
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;

    this.clearGameplayWorld();
    this.studioGroup.visible = false;
    this.trafficGroup.visible = true;
    this.sceneMode = 'playing';

    // Build 3D endless world
    this.world = buildEnvironmentWorld(
      this.scene,
      this.currentEnv,
      this.timeOfDay,
      this.weather,
      this.anisotropy,
      this.isSoftwareGl || this.settings.graphics === 'low',
    );

    // Build player superbike + articulated rider
    this.physics = createInitialPhysicsState(
      this.currentBikeSpec,
      this.timeOfDay === 'night',
    );
    this.physics.lateralOffset = this.currentEnv.id === 'circuit' ? 0 : this.currentEnv.roadWidth * 0.28;

    this.playerBike = buildSuperbike(this.currentBikeSpec, this.dashTex.texture, this.anisotropy);
    this.scene.add(this.playerBike.root);

    this.playerRider = buildRider(this.riderConfig, this.anisotropy);
    this.playerBike.riderMount.add(this.playerRider.root);
    this.syncRiderPose();

    // Preserve imported custom 3D bike across session restarts
    if (this.customBikeSource) {
      const gen = this.customBikeGen;
      const src = this.customBikeSource;
      buildCustomBikeFromSource(src, this.currentBikeSpec, this.dashTex.texture, this.anisotropy)
        .then(({ bike }) => {
          if (this.disposed || gen !== this.customBikeGen || this.sceneMode !== 'playing') {
            bike.dispose();
            return;
          }
          this.swapPlayerBike(bike);
        })
        .catch(() => {
          // Keep stock bike if re-parse fails
        });
    }

    // Reset mode scoring / laps
    this.score = 0;
    this.nearMisses = 0;
    this.lap = 1;
    this.totalLaps = 3;
    this.lapStartSec = 0;
    this.lastLapSec = null;
    this.bestLapSec = null;
    this.raceStatus = 'active';
    this.finishReported = false;
    this.crashedCooldown = 0;
    this.dismounted = false;
    this.standingOnBike = false;
    this.walkPhase = 0;
    this.walkSpeed = 0;

    this.initBurnoutSmokePool();
    this.spawnTrafficOrRivals();
    this.updateCameraImmediate();
    this.emitTelemetry();
  }

  private clearGameplayWorld(): void {
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    if (this.playerBike) {
      this.scene.remove(this.playerBike.root);
      this.playerBike.dispose();
      this.playerBike = null;
    }
    if (this.playerRider) {
      this.scene.remove(this.playerRider.root);
      this.playerRider.root.parent?.remove(this.playerRider.root);
      this.playerRider.dispose();
      this.playerRider = null;
    }
    while (this.trafficGroup.children.length > 0) {
      this.trafficGroup.remove(this.trafficGroup.children[0]);
    }
    this.vehicles = [];
    this.disposeBurnoutSmokePool();
  }

  private initBurnoutSmokePool(): void {
    this.disposeBurnoutSmokePool();
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0, 'rgba(242,244,248,0.82)');
      grad.addColorStop(0.45, 'rgba(218,224,232,0.48)');
      grad.addColorStop(0.78, 'rgba(195,202,212,0.16)');
      grad.addColorStop(1, 'rgba(195,202,212,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    this.smokeTex = new THREE.CanvasTexture(canvas);
    this.smokeTex.colorSpace = THREE.SRGBColorSpace;
    this.smokeGroup = new THREE.Group();
    this.smokeGroup.name = 'burnout_smoke';
    const count = this.isSoftwareGl ? 18 : 36;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.smokeGroup.add(sprite);
      this.smokePuffs.push({
        sprite,
        mat,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 0.6,
      });
    }
    this.smokeSpawnAccum = 0;
    this.scene.add(this.smokeGroup);
  }

  private disposeBurnoutSmokePool(): void {
    if (this.smokeGroup.parent) {
      this.scene.remove(this.smokeGroup);
    }
    for (const p of this.smokePuffs) {
      p.mat.dispose();
    }
    this.smokePuffs = [];
    this.smokeGroup.clear();
    if (this.smokeTex) {
      this.smokeTex.dispose();
      this.smokeTex = null;
    }
  }

  private updateBurnoutSmoke(dt: number): void {
    if (this.smokePuffs.length === 0) return;
    const intensity = this.physics.burnoutIntensity;
    if (this.physics.isBurnout && intensity > 0.15) {
      this.smokeSpawnAccum += dt * (18 + intensity * 26);
      const h = this.physics.headingRad;
      const sinH = Math.sin(h);
      const cosH = Math.cos(h);
      const rearX = this.physics.lateralOffset + sinH * 0.72;
      const rearZ = cosH * 0.72;
      const rightX = cosH;
      const rightZ = -sinH;

      while (this.smokeSpawnAccum >= 1) {
        this.smokeSpawnAccum -= 1;
        const puff = this.smokePuffs.find((p) => p.life <= 0);
        if (!puff) break;
        const spread = (Math.random() - 0.5) * 0.36;
        puff.life = 1.0;
        puff.maxLife = 0.95 + Math.random() * 0.75;
        puff.baseScale = 0.48 + Math.random() * 0.35;
        puff.sprite.position.set(
          rearX + rightX * spread,
          0.14 + Math.random() * 0.12,
          rearZ + rightZ * spread,
        );
        const backSpeed = 1.6 + Math.random() * 2.4 * intensity;
        const sideDrift = (Math.random() - 0.5) * 1.4;
        puff.vx = sinH * backSpeed + rightX * sideDrift;
        puff.vz = cosH * backSpeed + rightZ * sideDrift;
        puff.vy = 0.75 + Math.random() * 1.25;
        puff.sprite.visible = true;
      }
    }

    const forwardScroll = Math.cos(this.physics.headingRad) * this.physics.speedMs * dt;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      if (p.life <= 0) continue;
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        p.life = 0;
        p.sprite.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const age = 1 - p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt + forwardScroll * 0.35;
      p.vx *= Math.exp(-1.8 * dt);
      p.vz *= Math.exp(-1.8 * dt);
      const scale = p.baseScale + age * 2.45;
      p.sprite.scale.set(scale, scale * 0.9, 1);
      p.mat.opacity = Math.sin(age * Math.PI) * (0.48 + this.physics.burnoutIntensity * 0.25);
    }
  }

  private getLaneX(laneIndex: number): number {
    const lanes = this.currentEnv.lanes;
    const laneW = this.currentEnv.roadWidth / lanes;
    return -this.currentEnv.roadWidth * 0.5 + (laneIndex + 0.5) * laneW;
  }

  private spawnTrafficOrRivals(): void {
    const isNight = this.timeOfDay === 'night';
    if (this.gameMode === 'circuit_racing') {
      // Spawn 5 competitive AI superbikes on the starting grid!
      const colors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x22c55e, 0xe5e7eb];
      for (let i = 0; i < 5; i++) {
        const built = buildTrafficVehicle('bike', isNight, colors[i]);
        const lane = i % this.currentEnv.lanes;
        const v: TrafficVehicle = {
          group: built.group,
          kind: 'bike',
          wheels: built.wheels,
          laneIndex: lane,
          targetLaneIndex: lane,
          laneXOffset: this.getLaneX(lane),
          roadZ: 10 + i * 16,
          speedMs: 0,
          baseSpeedMs: 42 + i * 4.5, // ~150 - 220 km/h race pace
          halfWidth: built.halfWidth,
          halfLength: built.halfLength,
          nearMissAwarded: false,
          isRacer: true,
          brakeLightMat: built.brakeLightMat,
        };
        this.trafficGroup.add(v.group);
        this.vehicles.push(v);
      }
      return;
    }

    const density = this.currentEnv.trafficDensity;
    if (density <= 0) return;
    const qualityMult = this.settings.graphics === 'low' ? 0.65 : 1.0;
    const count = Math.max(
      4,
      Math.round((this.gameMode === 'highway_racing' ? 16 : 11) * density * qualityMult),
    );
    const kinds: TrafficVehicleKind[] = ['sedan', 'coupe', 'pickup', 'truck', 'bike'];
    for (let i = 0; i < count; i++) {
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const built = buildTrafficVehicle(kind, isNight);
      const lane = Math.floor(Math.random() * this.currentEnv.lanes);
      const baseSpeedMs =
        kind === 'truck'
          ? 20 + Math.random() * 5
          : kind === 'pickup'
            ? 24 + Math.random() * 6
            : kind === 'bike'
              ? 30 + Math.random() * 14
              : 24 + Math.random() * 12;
      const v: TrafficVehicle = {
        group: built.group,
        kind,
        wheels: built.wheels,
        laneIndex: lane,
        targetLaneIndex: lane,
        laneXOffset: this.getLaneX(lane),
        roadZ: 28 + i * (260 / count) + Math.random() * 10,
        speedMs: baseSpeedMs,
        baseSpeedMs,
        halfWidth: built.halfWidth,
        halfLength: built.halfLength,
        nearMissAwarded: false,
        brakeLightMat: built.brakeLightMat,
      };
      this.trafficGroup.add(v.group);
      this.vehicles.push(v);
    }
  }

  public setInputs(partial: Partial<ControlInputs>): void {
    Object.assign(this.inputs, partial);
  }

  public shiftGear(direction: 'up' | 'down'): void {
    if (this.sceneMode !== 'playing') return;
    this.audio.unlock(this.settings, this.currentBikeSpec);
    const res = triggerShift(
      this.physics,
      direction,
      this.currentBikeSpec,
      this.inputs.clutch,
      this.settings.autoTransmission,
    );
    if (res.shifted) {
      this.audio.playShift(direction);
    }
    this.emitTelemetry();
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.syncRiderPose();
    this.audio.playClick();
    this.emitTelemetry();
  }

  public setCamera(mode: CameraMode): void {
    this.cameraMode = mode;
    this.syncRiderPose();
    this.emitTelemetry();
  }

  public toggleAutoTransmission(): void {
    this.settings.autoTransmission = !this.settings.autoTransmission;
    this.audio.playClick(true);
    this.emitTelemetry();
  }

  public cycleRidingMode(): void {
    const idx = RIDING_MODE_ORDER.indexOf(this.physics.ridingMode);
    this.physics.ridingMode = RIDING_MODE_ORDER[(idx + 1) % RIDING_MODE_ORDER.length];
    this.audio.playClick(true);
    this.emitTelemetry();
  }

  public toggleStand(): void {
    // Stand upright ON the bike (footpegs/seat stunt stand) while moving or stopped!
    if (this.dismounted) return;
    this.standingOnBike = !this.standingOnBike;
    if (this.standingOnBike) {
      this.physics.tucked = false;
    }
    this.syncRiderPose();
    this.audio.playClick(true);
    this.emitTelemetry();
  }

  public toggleKickstand(): void {
    if (this.physics.speedMs > 4) {
      this.audio.playWarning();
    } else {
      this.physics.standDown = !this.physics.standDown;
      this.physics.parked = this.physics.standDown;
      this.audio.playClick();
    }
    this.emitTelemetry();
  }

  public togglePark(): void {
    this.physics.parked = !this.physics.parked;
    if (!this.physics.parked && this.physics.standDown) {
      this.physics.standDown = false;
    }
    this.audio.playClick();
    this.emitTelemetry();
  }

  public setLookBehind(active: boolean): void {
    this.lookBehind = active;
    this.freeLook = active;
    if (!active) {
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
    }
    this.emitTelemetry();
  }

  public toggleFreeLook(): void {
    this.setLookBehind(!this.lookBehind);
    this.audio.playClick();
  }

  public centerView(): void {
    this.lookBehind = false;
    this.freeLook = false;
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;
    this.audio.playClick();
  }

  public toggleDismount(): void {
    if (this.sceneMode !== 'playing' || !this.playerBike || !this.playerRider) return;
    this.audio.unlock(this.settings, this.currentBikeSpec);

    if (!this.dismounted) {
      if (this.physics.speedMs > 3.5) {
        this.audio.playWarning();
        this.emitTelemetry();
        return;
      }

      // Park the bike on its kickstand and step off onto the road beside it
      this.dismounted = true;
      this.standingOnBike = false;
      this.physics.speedMs = 0;
      this.physics.throttleAmt = 0;
      this.physics.wheelieAngleRad = 0;
      this.physics.wheelieAngVel = 0;
      this.physics.standDown = true;
      this.physics.parked = true;

      const h = this.physics.headingRad;
      const rightX = Math.cos(h);
      const rightZ = -Math.sin(h);
      const maxX = this.currentEnv.roadWidth * 0.5 - 0.45;
      this.riderFootX = THREE.MathUtils.clamp(
        this.physics.lateralOffset - rightX * 1.15,
        -maxX,
        maxX,
      );
      this.riderFootZ = -rightZ * 1.15;
      this.riderFootYaw = h;
      this.walkPhase = 0;
      this.walkSpeed = 0;

      this.scene.add(this.playerRider.root);
      this.playerRider.root.visible = this.cameraMode !== 'tank';
      this.playerRider.setPose('standing');
      this.playerRider.root.position.set(this.riderFootX, 0, this.riderFootZ);
      this.playerRider.root.rotation.set(0, this.riderFootYaw, 0);
      this.audio.playClick(true);
    } else {
      // Hop back onto the bike and retract the kickstand
      this.dismounted = false;
      this.physics.standDown = false;
      this.physics.parked = false;
      this.walkSpeed = 0;
      this.walkPhase = 0;

      this.playerBike.riderMount.add(this.playerRider.root);
      this.playerRider.root.visible = true;
      this.playerRider.root.rotation.set(0, 0, 0);
      this.syncRiderPose();
      this.audio.playClick(true);
    }

    this.emitTelemetry();
  }

  public toggleEngine(): void {
    this.audio.unlock(this.settings, this.currentBikeSpec);
    this.physics.engineOn = !this.physics.engineOn;
    if (this.physics.engineOn) {
      this.physics.killSwitchOn = false;
    }
    this.audio.playClick(true);
    this.emitTelemetry();
  }

  public toggleKillSwitch(): void {
    this.physics.killSwitchOn = !this.physics.killSwitchOn;
    if (this.physics.killSwitchOn) this.physics.engineOn = false;
    this.audio.playClick();
    this.emitTelemetry();
  }

  public toggleAbs(): void {
    this.settings.absEnabled = !this.settings.absEnabled;
    this.audio.playClick();
    this.emitTelemetry();
  }

  public toggleWheelieAssist(): void {
    this.physics.wheelieAssist = !this.physics.wheelieAssist;
    this.audio.playClick();
    this.emitTelemetry();
  }

  public toggleTuck(): void {
    this.physics.tucked = !this.physics.tucked;
    if (this.physics.tucked) this.standingOnBike = false;
    this.syncRiderPose();
    this.audio.playClick();
    this.emitTelemetry();
  }

  public toggleVisor(): void {
    this.physics.visorDark = !this.physics.visorDark;
    this.audio.playClick();
    this.emitTelemetry();
  }

  public cycleWeather(): void {
    const order: WeatherMode[] = ['clear', 'overcast', 'rain'];
    this.weather = order[(order.indexOf(this.weather) + 1) % order.length];
    this.world?.setAtmosphere(this.timeOfDay, this.weather);
    this.audio.playClick();
    this.emitTelemetry();
  }

  public cycleTimeOfDay(): void {
    const order: TimeOfDayMode[] = ['day', 'dusk', 'night'];
    this.timeOfDay = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.physics.headlightOn = this.timeOfDay === 'night' || this.physics.headlightOn;
    this.world?.setAtmosphere(this.timeOfDay, this.weather);
    this.audio.playClick();
    this.emitTelemetry();
  }

  public resetRiderPosition(): void {
    this.physics.lateralOffset = this.currentEnv.id === 'circuit' ? 0 : this.currentEnv.roadWidth * 0.25;
    this.physics.lateralVel = 0;
    this.physics.speedMs = 0;
    this.physics.headingRad = 0;
    this.physics.yawRate = 0;
    this.physics.wrongWay = false;
    this.physics.leanAngleRad = 0;
    this.physics.pitchRad = 0;
    this.physics.wheelieAngleRad = 0;
    this.physics.wheelieAngVel = 0;
    this.physics.loopedOut = false;
    this.physics.gear = 1;
    this.raceStatus = 'active';
    this.crashedCooldown = 0;
    this.standingOnBike = false;
    if (this.dismounted && this.playerBike && this.playerRider) {
      this.dismounted = false;
      this.physics.standDown = false;
      this.physics.parked = false;
      this.playerBike.riderMount.add(this.playerRider.root);
      this.playerRider.root.visible = true;
      this.playerRider.root.rotation.set(0, 0, 0);
    }
    this.syncRiderPose();
    this.audio.playClick();
    this.emitTelemetry();
  }

  public zoomGarage(delta: number): void {
    this.garageZoom = THREE.MathUtils.clamp(this.garageZoom + delta, 2.2, 5.2);
  }

  private syncRiderPose(): void {
    if (!this.playerRider) return;
    if (this.dismounted) {
      this.playerRider.setPose('standing');
      this.playerRider.root.visible = this.cameraMode !== 'tank';
      return;
    }
    if (this.cameraMode === 'rider' || this.cameraMode === 'tank') {
      // Hide body when standing in first-person so elevated camera stays crystal clear
      this.playerRider.root.visible = !this.standingOnBike;
      this.playerRider.setPose('cockpit');
    } else if (this.standingOnBike) {
      this.playerRider.root.visible = true;
      this.playerRider.setPose('peg_stand');
    } else if (this.physics.tucked || this.inputs.leanUp) {
      this.playerRider.root.visible = true;
      this.playerRider.setPose('tucked');
    } else {
      this.playerRider.root.visible = true;
      this.playerRider.setPose('riding');
    }
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = this.settings.cameraSensitivity;

    if (this.sceneMode === 'garage') {
      this.garageOrbitYaw -= dx * 0.008 * sens;
      this.garageOrbitPitch = THREE.MathUtils.clamp(
        this.garageOrbitPitch + dy * 0.006 * sens,
        0.04,
        0.65,
      );
    } else if (this.sceneMode === 'rider') {
      this.riderOrbitYaw -= dx * 0.009 * sens;
      this.riderOrbitPitch = THREE.MathUtils.clamp(
        this.riderOrbitPitch + dy * 0.005 * sens,
        -0.12,
        0.45,
      );
    } else if (this.sceneMode === 'playing' && this.freeLook) {
      this.freeLookYaw = THREE.MathUtils.clamp(
        this.freeLookYaw - dx * 0.006 * sens,
        -1.3,
        1.3,
      );
      this.freeLookPitch = THREE.MathUtils.clamp(
        this.freeLookPitch - dy * 0.005 * sens,
        -0.45,
        0.55,
      );
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.sceneMode === 'garage') {
      this.garageZoom = THREE.MathUtils.clamp(this.garageZoom + e.deltaY * 0.0025, 2.2, 5.2);
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.clockElapsed += dt;

    if (this.sceneMode === 'playing') {
      this.stepGameplay(dt, now);
    } else {
      this.stepShowroom(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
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

  private stepShowroom(dt: number): void {
    if (this.sceneMode === 'menu') {
      // Gentle cinematic turntable sway framing bike on right side of viewport!
      this.turntableAngle += dt * 0.12;
      if (this.showroomBike) {
        this.showroomBike.root.rotation.y = Math.sin(this.turntableAngle) * 0.34 - 0.36;
        this.showroomBike.root.position.set(0.55, 0, 0);
      }
      this._camPosTarget.set(-0.35, 1.05, 3.05);
      this._camLookTarget.set(-0.22, 0.72, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 40, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.sceneMode === 'garage') {
      if (this.showroomBike) {
        this.showroomBike.root.rotation.y = 0;
        this.showroomBike.root.position.set(0, 0, 0);
      }
      const r = this.garageZoom;
      this._camPosTarget.set(
        Math.sin(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * r,
        0.72 + Math.sin(this.garageOrbitPitch) * r,
        Math.cos(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * r,
      );
      this._camLookTarget.set(0, 0.68, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 6, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.sceneMode === 'rider') {
      if (this.showroomRider) {
        this.showroomRider.root.rotation.y = this.riderOrbitYaw * -0.15;
      }
      const r = 2.65;
      this._camPosTarget.set(
        Math.sin(this.riderOrbitYaw) * Math.cos(this.riderOrbitPitch) * r + 0.38,
        1.15 + Math.sin(this.riderOrbitPitch) * r * 0.6,
        Math.cos(this.riderOrbitYaw) * Math.cos(this.riderOrbitPitch) * r,
      );
      this._camLookTarget.set(0.32, 0.98, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 42, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    this._currCamPos.lerp(this._camPosTarget, 1 - Math.exp(-7 * dt));
    this._currCamLook.lerp(this._camLookTarget, 1 - Math.exp(-8 * dt));
    this.camera.position.copy(this._currCamPos);
    this.camera.lookAt(this._currCamLook);
  }

  private stepGameplay(dt: number, nowMs: number): void {
    if (!this.world || !this.playerBike) return;

    if (this.crashedCooldown > 0) {
      this.crashedCooldown -= dt;
      if (this.crashedCooldown <= 0 && this.raceStatus === 'crashed') {
        this.resetRiderPosition();
      }
    }

    if (this.raceStatus === 'active') {
      const effectiveInputs: ControlInputs = this.dismounted
        ? {
            steer: 0,
            throttle: 0,
            frontBrake: 0,
            rearBrake: 0,
            clutch: false,
            leanUp: false,
            leanDown: false,
            nitro: false,
          }
        : this.inputs;
      stepMotorcyclePhysics(
        this.physics,
        effectiveInputs,
        this.currentBikeSpec,
        this.settings,
        this.currentEnv.roadWidth,
        this.weather,
        dt,
      );

      // Over-done wheelie loop-out fall!
      if (this.physics.loopedOut) {
        this.physics.loopedOut = false;
        this.raceStatus = 'crashed';
        this.crashedCooldown = 1.65;
        this.crashRollDir = this.physics.leanAngleRad >= 0 ? 1 : -1;
        this.physics.throttleAmt = 0;
        this.standingOnBike = false;
        this.audio.playCrash();
      }
    } else if (this.raceStatus === 'crashed') {
      // Physical tumble & slide across asphalt before auto-reset
      this.physics.speedMs = THREE.MathUtils.damp(this.physics.speedMs, 0, 2.2, dt);
      this.physics.roadS += Math.cos(this.physics.headingRad) * this.physics.speedMs * dt;
      this.physics.leanAngleRad = THREE.MathUtils.damp(
        this.physics.leanAngleRad,
        this.crashRollDir * 1.42,
        6.5,
        dt,
      );
      this.physics.pitchRad = THREE.MathUtils.damp(this.physics.pitchRad, 1.18, 5.5, dt);
      this.physics.wheelieAngleRad = THREE.MathUtils.damp(this.physics.wheelieAngleRad, 0.08, 6.0, dt);
      this.physics.rpm = THREE.MathUtils.damp(this.physics.rpm, 0, 5.0, dt);
    }

    // Update on-foot walking controls when rider has gotten off the bike
    if (this.dismounted && this.playerRider) {
      const turnRate = 2.4 * this.settings.steeringSensitivity;
      this.riderFootYaw -= this.inputs.steer * turnRate * dt;
      const revIn = Math.max(this.inputs.frontBrake, this.inputs.rearBrake);
      const targetWalk =
        this.inputs.throttle > 0.04
          ? this.inputs.throttle * 3.6
          : revIn > 0.04
            ? -revIn * 2.0
            : 0;
      this.walkSpeed = THREE.MathUtils.damp(this.walkSpeed, targetWalk, 10, dt);
      const wFwdX = -Math.sin(this.riderFootYaw);
      const wFwdZ = -Math.cos(this.riderFootYaw);
      const maxWalkX = this.currentEnv.roadWidth * 0.5 - 0.35;
      this.riderFootX = THREE.MathUtils.clamp(
        this.riderFootX + wFwdX * this.walkSpeed * dt,
        -maxWalkX,
        maxWalkX,
      );
      this.riderFootZ = THREE.MathUtils.clamp(
        this.riderFootZ + wFwdZ * this.walkSpeed * dt,
        -16,
        16,
      );
      this.walkPhase += this.walkSpeed * dt * 3.4;
      this.playerRider.root.visible = this.cameraMode !== 'tank';
      this.playerRider.root.position.set(this.riderFootX, 0, this.riderFootZ);
      this.playerRider.root.rotation.set(0, this.riderFootYaw, 0);
      this.playerRider.setWalkCycle(this.walkPhase, Math.min(1, Math.abs(this.walkSpeed) / 2.2));
    }

    // Update endless scrolling world around roadS
    this.world.update(this.physics.roadS, dt);

    // Apply physical kinematics (including TRUE U-turn heading yaw & wheelie rear-pivot lift!)
    this.playerBike.root.position.set(this.physics.lateralOffset, 0, 0);
    this.playerBike.root.rotation.y = this.physics.headingRad;
    this.playerBike.leanPivot.rotation.z = this.physics.leanAngleRad;
    this.playerBike.chassisGroup.rotation.x = this.physics.pitchRad;
    const wheelieLiftY =
      this.raceStatus === 'crashed'
        ? -0.22
        : Math.sin(Math.max(0, this.physics.wheelieAngleRad)) * 0.72;
    const vibY = (Math.random() - 0.5) * this.physics.engineVibration;
    this.playerBike.chassisGroup.position.y =
      0.56 + wheelieLiftY - this.physics.suspensionCompression * 0.45 + vibY;
    this.playerBike.frontForkPivot.rotation.y = this.physics.steerAngleRad;
    this.playerBike.frontWheelLower.position.y = -0.49 + this.physics.suspensionCompression;
    this.playerBike.frontWheelMesh.rotation.x = this.physics.wheelAngleFront;
    this.playerBike.rearWheelMesh.rotation.x = this.physics.wheelAngleRear;

    // Kickstand smooth fold down/up
    const standTarget = this.physics.standDown ? 1.05 : 0.0;
    this.playerBike.kickstandPivot.rotation.x = THREE.MathUtils.damp(
      this.playerBike.kickstandPivot.rotation.x,
      standTarget,
      10,
      dt,
    );

    // Brake light brightness
    this.playerBike.brakeLightMat.emissiveIntensity =
      this.physics.brakeAmt > 0.15 ? 5.2 : 1.3;

    // Headlight cone brightness
    const beamTarget =
      this.physics.headlightOn && this.physics.engineOn
        ? this.timeOfDay === 'night'
          ? 28
          : 5
        : 0;
    this.playerBike.headlightSpot.intensity = beamTarget;
    this.playerBike.headlightMats.forEach((m) => {
      m.emissiveIntensity = this.physics.headlightOn && this.physics.engineOn ? 3.5 : 0.25;
    });

    // Exhaust flame burst on nitro / shifts
    const flameMat = this.playerBike.exhaustFlame.material as THREE.MeshBasicMaterial;
    flameMat.opacity = this.physics.exhaustFlameIntensity;
    this.playerBike.exhaustFlame.scale.setScalar(
      0.65 + this.physics.exhaustFlameIntensity * 0.75 + Math.random() * 0.25,
    );

    // Rider pose update while mounted (supports standing ON the moving bike!)
    if (
      this.playerRider &&
      !this.dismounted &&
      this.cameraMode !== 'rider' &&
      this.cameraMode !== 'tank'
    ) {
      this.playerRider.root.visible = true;
      if (this.standingOnBike) {
        this.playerRider.setPose('peg_stand');
        const sway =
          Math.sin(this.clockElapsed * 3.8) *
          0.03 *
          Math.min(1, this.physics.speedMs / 25);
        this.playerRider.torsoGroup.rotation.z = sway;
      } else {
        this.playerRider.torsoGroup.rotation.z = 0;
        this.playerRider.setPose(this.inputs.leanUp || this.physics.tucked ? 'tucked' : 'riding');
      }
      // Visually turn the rider's helmet over their shoulder while holding LOOK!
      this.playerRider.headGroup.rotation.y = this.lookBehindBlend * -1.85;
    }

    // Update billowing rear-tire burnout smoke
    this.updateBurnoutSmoke(dt);

    // Update AI traffic & check collisions / near-misses
    this.updateTraffic(dt);

    // Update Race / Time Trial objectives
    this.updateGameModeGoals();

    // Update Live TFT Dashboard texture
    const snapshot = this.buildTelemetrySnapshot();
    this.dashTex.update(snapshot, nowMs);

    // Update procedural audio engine
    this.audio.update({
      active: true,
      engineOn: this.physics.engineOn && !this.physics.killSwitchOn,
      rpm: this.physics.rpm,
      redlineRpm: this.currentBikeSpec.redlineRpm,
      speedKmh: this.physics.speedMs * 3.6,
      throttleAmt: this.dismounted ? 0 : this.physics.throttleAmt,
      brakeAmt: this.dismounted
        ? 0
        : Math.max(this.physics.brakeAmt, this.physics.burnoutIntensity * 0.85),
    });

    // Smooth dynamic camera choreography
    this.updateGameplayCamera(dt);

    // Emit throttled HUD telemetry to React (~22 Hz)
    if (nowMs - this.lastTelemetryMs >= 45) {
      this.lastTelemetryMs = nowMs;
      this.callbacks.onTelemetry(snapshot);
    }
  }

  private updateTraffic(dt: number): void {
    const playerSample = sampleRoadSpline(this.currentEnv, this.physics.roadS);
    const pZ = 0;
    const pX = this.physics.lateralOffset;
    const speedKmh = this.physics.speedMs * 3.6;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];

      // Simple car-following speed reaction
      let targetSpeed = v.baseSpeedMs;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        if (other.laneIndex === v.laneIndex && other.roadZ > v.roadZ && other.roadZ - v.roadZ < 18) {
          targetSpeed = Math.min(targetSpeed, other.speedMs * 0.94);
        }
      }
      if (v.isRacer) {
        // Rubber-band rival bikes mildly so circuit race stays thrilling!
        const gap = v.roadZ;
        if (gap > 85) targetSpeed *= 0.86;
        else if (gap < -30) targetSpeed *= 1.15;
      }
      v.speedMs = THREE.MathUtils.damp(v.speedMs, targetSpeed, 2.5, dt);
      v.brakeLightMat.color.setHex(
        v.speedMs < v.baseSpeedMs * 0.82 ? 0xff1122 : this.timeOfDay === 'night' ? 0xaa1122 : 0x7f1d1d,
      );

      // Advance relative to player's TRUE forward roadS velocity (works seamlessly during U-turns!)
      const playerForwardS = Math.cos(this.physics.headingRad) * this.physics.speedMs;
      v.roadZ += (v.speedMs - playerForwardS) * dt;

      // Recycle vehicle smoothly in BOTH directions so oncoming traffic appears after a U-turn!
      if (!v.isRacer) {
        if (this.physics.wrongWay) {
          if (v.roadZ > 45) {
            v.roadZ = -215 - Math.random() * 55;
            v.laneIndex = Math.floor(Math.random() * this.currentEnv.lanes);
            v.laneXOffset = this.getLaneX(v.laneIndex);
            v.nearMissAwarded = false;
          } else if (v.roadZ < -290) {
            v.roadZ = 35;
            v.nearMissAwarded = false;
          }
        } else {
          if (v.roadZ < -38) {
            v.roadZ = 225 + Math.random() * 55;
            v.laneIndex = Math.floor(Math.random() * this.currentEnv.lanes);
            v.laneXOffset = this.getLaneX(v.laneIndex);
            v.nearMissAwarded = false;
          } else if (v.roadZ > 295) {
            v.roadZ = -26;
            v.nearMissAwarded = false;
          }
        }
      }

      const worldS = this.physics.roadS + v.roadZ;
      const sample = sampleRoadSpline(this.currentEnv, worldS);
      v.group.position.set(
        sample.x - playerSample.x + v.laneXOffset,
        sample.y - playerSample.y,
        -v.roadZ,
      );
      v.group.rotation.y = -Math.atan(sample.tangentX);

      // Spin wheels
      for (const w of v.wheels) {
        w.rotation.x -= (v.speedMs * dt) / 0.36;
      }

      // Collision detection & near-miss bonus scoring
      const dz = Math.abs(v.roadZ - pZ);
      const dx = Math.abs(v.laneXOffset - pX);
      const hitZ = v.halfLength + 0.92;
      const hitX = v.halfWidth + 0.38;

      if (this.raceStatus === 'active' && dz < hitZ && dx < hitX && this.physics.speedMs > 8) {
        // Handle collision with bounce (no popup warning banner)
        this.audio.playCrash();
        this.physics.speedMs *= 0.32;
        this.physics.lateralVel = pX < v.laneXOffset ? -6 : 6;
        v.roadZ += 6; // push slightly ahead to prevent sticky overlap
        if (this.gameMode === 'highway_racing') {
          this.score = Math.max(0, this.score - 250);
        }
      } else if (
        this.raceStatus === 'active' &&
        !v.nearMissAwarded &&
        !v.isRacer &&
        dz < hitZ + 2.2 &&
        dx < hitX + 1.55 &&
        dx >= hitX &&
        speedKmh > 95
      ) {
        v.nearMissAwarded = true;
        this.nearMisses += 1;
        this.score += Math.round(speedKmh * 1.8);
      }
    }

    // Highway passive speed scoring
    if (this.raceStatus === 'active' && this.gameMode === 'highway_racing' && speedKmh > 80) {
      this.score += Math.round((speedKmh / 10) * dt * 2.5);
    }
  }

  private updateGameModeGoals(): void {
    if (this.raceStatus !== 'active') return;
    if (this.gameMode === 'time_trial') {
      if (this.physics.distanceM >= 3000 && !this.finishReported) {
        this.raceStatus = 'finished';
        this.finishReported = true;
        this.score = Math.round(Math.max(100, 20000 - this.physics.elapsedSec * 120));
        this.callbacks.onRunFinished?.({
          mode: this.gameMode,
          distanceKm: this.physics.distanceM / 1000,
          topSpeedKmh: this.physics.topSpeedRunKmh,
          score: this.score,
          elapsedSec: this.physics.elapsedSec,
          bestLapSec: null,
        });
      }
    } else if (this.gameMode === 'circuit_racing') {
      const lapLength = 1400; // 1.4 km crisp GP lap
      const currentLapNum = Math.floor(this.physics.distanceM / lapLength) + 1;
      if (currentLapNum > this.lap) {
        const lapTime = this.physics.elapsedSec - this.lapStartSec;
        this.lapStartSec = this.physics.elapsedSec;
        this.lastLapSec = lapTime;
        if (this.bestLapSec === null || lapTime < this.bestLapSec) {
          this.bestLapSec = lapTime;
        }
        this.lap = currentLapNum;
        if (this.lap > this.totalLaps && !this.finishReported) {
          this.lap = this.totalLaps;
          this.raceStatus = 'finished';
          this.finishReported = true;
          this.callbacks.onRunFinished?.({
            mode: this.gameMode,
            distanceKm: this.physics.distanceM / 1000,
            topSpeedKmh: this.physics.topSpeedRunKmh,
            score: this.score,
            elapsedSec: this.physics.elapsedSec,
            bestLapSec: this.bestLapSec,
          });
        }
      }
    }
  }

  private getRacePosition(): number {
    if (this.gameMode !== 'circuit_racing') return 1;
    let ahead = 0;
    for (const v of this.vehicles) {
      if (v.isRacer && v.roadZ > 0) ahead++;
    }
    return 1 + ahead;
  }

  private updateCameraImmediate(): void {
    this.updateGameplayCamera(1.0);
  }

  private updateGameplayCamera(dt: number): void {
    const pX = this.physics.lateralOffset;
    const h = this.physics.headingRad; // 0 = forward (-Z), ±PI = U-turned backward (+Z)
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    // Bike local basis in world space:
    // Forward vector = (-sinH, 0, -cosH)
    // Right vector   = ( cosH, 0, -sinH)
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    const lean = this.physics.leanAngleRad;
    const pitch = this.physics.pitchRad;
    const speedNorm = THREE.MathUtils.clamp(this.physics.speedMs / 85, 0, 1);
    const distScale = this.settings.cameraDistance;
    const vibX = (Math.random() - 0.5) * this.physics.engineVibration * 1.4;
    const vibY = (Math.random() - 0.5) * this.physics.engineVibration * 1.8;

    // Smoothly blend 0 (looking ahead) -> 1 (looking straight behind) while LOOK is held
    this.lookBehindBlend = THREE.MathUtils.damp(
      this.lookBehindBlend,
      this.lookBehind ? 1 : 0,
      14,
      dt,
    );
    const backYaw = this.lookBehindBlend * Math.PI;

    let targetFov = 58 + speedNorm * 16;

    if (this.dismounted) {
      const lookYaw = this.riderFootYaw + this.freeLookYaw + backYaw;
      const rFwdX = -Math.sin(lookYaw);
      const rFwdZ = -Math.cos(lookYaw);
      if (this.cameraMode === 'tank') {
        // First-person on-foot eye level
        this._camPosTarget.set(this.riderFootX, 1.66, this.riderFootZ);
        this._camLookTarget.set(
          this.riderFootX + rFwdX * 14,
          1.56 + Math.sin(this.freeLookPitch) * 6,
          this.riderFootZ + rFwdZ * 14,
        );
        targetFov = 62;
      } else {
        // Clear third-person view showing both the standing rider & parked bike
        const dist = 3.6 * distScale;
        this._camPosTarget.set(
          this.riderFootX - rFwdX * dist + Math.cos(lookYaw) * 0.55,
          1.72 + Math.sin(this.freeLookPitch) * 1.1,
          this.riderFootZ - rFwdZ * dist - Math.sin(lookYaw) * 0.55,
        );
        const midX = (this.riderFootX + pX) * 0.5;
        const midZ = this.riderFootZ * 0.5;
        this._camLookTarget.set(midX, 0.98, midZ);
        targetFov = 52;
      }
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-9 * dt));
      this.camera.lookAt(this._camLookTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'rider') {
      // Exact first-person cockpit following bike heading (smoothly glances over right shoulder when LOOK is held!)
      const standLift = this.standingOnBike ? 0.42 : 0;
      const tuckDrop = !this.standingOnBike && (this.inputs.leanUp || this.physics.tucked) ? -0.10 : 0;
      const wheelieLift = Math.sin(Math.max(0, this.physics.wheelieAngleRad)) * 0.72;
      const localZ = 0.28 + (!this.standingOnBike && (this.inputs.leanUp || this.physics.tucked) ? -0.12 : 0);
      const shoulderPeek = this.lookBehindBlend * 0.22;
      const localX = -Math.sin(lean) * 0.42 + shoulderPeek;

      const camX = pX + rightX * localX - fwdX * localZ + vibX;
      const camY = 1.24 + standLift + tuckDrop + wheelieLift + pitch * 0.25 + vibY;
      const camZ = rightZ * localX - fwdZ * localZ;

      const lookAngle = h + this.freeLookYaw - backYaw;
      const lookFwdX = -Math.sin(lookAngle);
      const lookFwdZ = -Math.cos(lookAngle);
      const lookDist = 22;

      this._camPosTarget.set(camX, camY, camZ);
      this._camLookTarget.set(
        camX + lookFwdX * lookDist - rightX * Math.sin(lean) * 1.4,
        camY -
          (this.standingOnBike ? 1.05 : this.lookBehindBlend > 0.5 ? 0.35 : 0.85) +
          Math.sin(this.freeLookPitch) * 6 +
          pitch * 14.0,
        camZ + lookFwdZ * lookDist - rightZ * Math.sin(lean) * 1.4,
      );
      targetFov = 64 + speedNorm * 18;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-16 * dt));
      this.camera.lookAt(this._camLookTarget);
      this.camera.rotation.z += lean * 0.48 * (1 - 2 * this.lookBehindBlend);
    } else if (this.cameraMode === 'tank') {
      const standLift = this.standingOnBike ? 0.36 : 0;
      const wheelieLift = Math.sin(Math.max(0, this.physics.wheelieAngleRad)) * 0.72;
      const localX = -Math.sin(lean) * 0.34 + this.lookBehindBlend * 0.20;
      const camX = pX + rightX * localX + fwdX * (0.05 - this.lookBehindBlend * 0.35) + vibX;
      const camY = 1.08 + standLift + wheelieLift + pitch * 0.2 + vibY;
      const camZ = rightZ * localX + fwdZ * (0.05 - this.lookBehindBlend * 0.35);

      const lookAngle = h - backYaw;
      const lookFwdX = -Math.sin(lookAngle);
      const lookFwdZ = -Math.cos(lookAngle);
      this._camPosTarget.set(camX, camY, camZ);
      this._camLookTarget.set(
        camX + lookFwdX * 26 - rightX * Math.sin(lean) * 1.2,
        0.92 + standLift + wheelieLift + pitch * 16.0,
        camZ + lookFwdZ * 26 - rightZ * Math.sin(lean) * 1.2,
      );
      targetFov = 68 + speedNorm * 18;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-16 * dt));
      this.camera.lookAt(this._camLookTarget);
      this.camera.rotation.z += lean * 0.6 * (1 - 2 * this.lookBehindBlend);
    } else if (this.cameraMode === 'tail') {
      const localX = -Math.sin(lean) * 0.28;
      const lookAngle = h - backYaw;
      const lookFwdX = -Math.sin(lookAngle);
      const lookFwdZ = -Math.cos(lookAngle);
      const camOffsetBack = 1.25 - this.lookBehindBlend * 2.6;
      const camX = pX + rightX * localX - fwdX * camOffsetBack;
      const camZ = rightZ * localX - fwdZ * camOffsetBack;
      this._camPosTarget.set(camX, 1.22, camZ);
      this._camLookTarget.set(
        pX + lookFwdX * 20 - rightX * Math.sin(lean) * 1.4,
        0.98 + pitch * 4,
        lookFwdZ * 20 - rightZ * Math.sin(lean) * 1.4,
      );
      targetFov = 60 + speedNorm * 14;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-12 * dt));
      this.camera.lookAt(this._camLookTarget);
      this.camera.rotation.z += lean * 0.32 * (1 - 2 * this.lookBehindBlend);
    } else if (this.cameraMode === 'chase') {
      const d = 3.85 * distScale + speedNorm * 0.65;
      const camAngle = h + this.freeLookYaw - backYaw;
      const backX = Math.sin(camAngle);
      const backZ = Math.cos(camAngle);
      const lookAngle = h - backYaw;
      const lookFwdX = -Math.sin(lookAngle);
      const lookFwdZ = -Math.cos(lookAngle);
      this._camPosTarget.set(
        pX + backX * d - rightX * Math.sin(lean) * 0.45,
        1.78 + Math.sin(this.freeLookPitch) * 1.2,
        backZ * d - rightZ * Math.sin(lean) * 0.45,
      );
      this._camLookTarget.set(pX + lookFwdX * 8, 0.95, lookFwdZ * 8);
      targetFov = 58 + speedNorm * 14;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-11 * dt));
      this.camera.lookAt(this._camLookTarget);
    } else {
      // Cinematic sweeping low side-quarter angle tracking bike heading (flips ahead when holding LOOK)
      const sweep = Math.sin(this.clockElapsed * 0.32) * 0.55;
      const sideOff = 2.65 * distScale + sweep;
      const backOff = 2.35 * (1 - 2 * this.lookBehindBlend);
      const lookAngle = h - backYaw;
      const lookFwdX = -Math.sin(lookAngle);
      const lookFwdZ = -Math.cos(lookAngle);
      this._camPosTarget.set(
        pX + rightX * sideOff - fwdX * backOff,
        1.02,
        rightZ * sideOff - fwdZ * backOff,
      );
      this._camLookTarget.set(pX + lookFwdX * 1.8, 0.72, lookFwdZ * 1.8);
      targetFov = 48 + speedNorm * 10;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-7 * dt));
      this.camera.lookAt(this._camLookTarget);
    }

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();
  }

  private buildTelemetrySnapshot(): TelemetrySnapshot {
    return {
      speedKmh: this.physics.speedMs * 3.6,
      rpm: this.physics.rpm,
      redlineRpm: this.currentBikeSpec.redlineRpm,
      gear: this.physics.gear,
      throttleAmt: this.physics.throttleAmt,
      brakeAmt: this.physics.brakeAmt,
      leanAngleDeg: THREE.MathUtils.radToDeg(this.physics.leanAngleRad),
      pitchDeg: THREE.MathUtils.radToDeg(this.physics.pitchRad),
      headingDeg: Math.round(THREE.MathUtils.radToDeg(-this.physics.headingRad)),
      wrongWay: this.physics.wrongWay,
      fuelPct: this.physics.fuelPct,
      engineTempC: this.physics.engineTempC,
      absActive: this.physics.absActive,
      absEnabled: this.settings.absEnabled,
      headlightOn: this.physics.headlightOn,
      engineOn: this.physics.engineOn,
      killSwitchOn: this.physics.killSwitchOn,
      standDown: this.physics.standDown,
      standingOnBike: this.standingOnBike,
      parked: this.physics.parked,
      dismounted: this.dismounted,
      autoTransmission: this.settings.autoTransmission,
      ridingMode: this.physics.ridingMode,
      cameraMode: this.cameraMode,
      freeLook: this.freeLook,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      tucked: this.physics.tucked || this.inputs.leanUp,
      wheelieAssist: this.physics.wheelieAssist,
      visorDark: this.physics.visorDark,
      nitroPct: this.physics.nitroPct,
      distanceM: this.physics.distanceM,
      elapsedSec: this.physics.elapsedSec,
      score: this.score,
      nearMisses: this.nearMisses,
      lap: this.lap,
      totalLaps: this.totalLaps,
      bestLapSec: this.bestLapSec,
      lastLapSec: this.lastLapSec,
      position: this.getRacePosition(),
      totalRacers: 6,
      raceStatus: this.raceStatus,
      warning: this.physics.warning,
      topSpeedRunKmh: this.physics.topSpeedRunKmh,
      shiftFlash: this.physics.shiftFlash,
      clutchSlipping: this.physics.clutchSlipping,
    };
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(this.buildTelemetrySnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);

    this.clearGameplayWorld();
    this.showroomBike?.dispose();
    this.showroomRider?.dispose();
    this.dashTex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
