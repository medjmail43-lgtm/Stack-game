import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { CinematicCamera } from './camera';
import { EffectsManager } from './effects';
import { QualityMode } from './storage';
import {
  BLOCK_SKINS,
  BlockSkin,
  disposeThemeTextures,
  getBlockColors,
  getEnvironmentForLevel,
  getPaletteForLevel,
  getSkinTextures,
  SkinId,
} from './themes';
import { SkyWorld } from './world';

export type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
export type PrecisionTier = 'perfect' | 'great' | 'good' | 'normal';

export interface CalloutEvent {
  id: number;
  label: string;
  sublabel?: string;
  tier: PrecisionTier;
  screenX: number;
  screenY: number;
}

export interface HudSnapshot {
  state: GameState;
  score: number;
  height: number;
  combo: number;
  maxCombo: number;
  perfects: number;
  paletteName: string;
  realmName: string;
  canRevive: boolean;
  contextLost: boolean;
}

export interface RunSummary {
  score: number;
  height: number;
  maxCombo: number;
  perfects: number;
}

interface StackBlock {
  group: THREE.Group;
  mesh: THREE.Mesh;
  edge: THREE.LineSegments;
  mat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  flash: number;
  settleVel: number;
  settleOffset: number;
  squash: number;
  squashVel: number;
  spawnProgress: number;
}

interface FallingPiece {
  group: THREE.Group;
  mat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
}

interface CascadeWave {
  delay: number;
  block: StackBlock;
  strength: number;
}

const BLOCK_HEIGHT = 0.52;
const INITIAL_SIZE = 3.2;
const MOVE_BOUND = 4.4;
const PERFECT_THRESHOLD = 0.09;
const GREAT_THRESHOLD = 0.24;
const GOOD_THRESHOLD = 0.48;

const _projVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

export interface GameEngineCallbacks {
  onHudChange: (hud: HudSnapshot) => void;
  onCallout: (callout: CalloutEvent) => void;
  onScreenFlash: (colorHex: string) => void;
  onGameOver: (summary: RunSummary) => void;
}

export class PerfectStackEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: GameEngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly fog: THREE.FogExp2;
  private readonly camCtrl: CinematicCamera;
  private readonly world: SkyWorld;
  private readonly effects: EffectsManager;
  public readonly audio = new GameAudio();

  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly towerGroup = new THREE.Group();
  private readonly fallingGroup = new THREE.Group();
  private readonly sharedBoxGeo = new THREE.BoxGeometry(1, BLOCK_HEIGHT, 1);
  private readonly sharedEdgesGeo = new THREE.EdgesGeometry(this.sharedBoxGeo);

  // Subtle holographic target rails framing the previous slab
  private readonly guideGroup = new THREE.Group();
  private readonly guideMat: THREE.LineBasicMaterial;
  private readonly guideLine: THREE.LineSegments;

  // Translucent moving ghost afterimages trailing behind the active block
  private readonly trailGroup = new THREE.Group();
  private readonly trailMeshes: THREE.LineSegments[] = [];
  private readonly trailMats: THREE.LineBasicMaterial[] = [];
  private readonly trailHistory: Array<{ x: number; y: number; z: number }> = [];

  private stack: StackBlock[] = [];
  private fallingPieces: FallingPiece[] = [];
  private cascadeWaves: CascadeWave[] = [];
  private activeBlock: StackBlock | null = null;
  private activeAxis: 'x' | 'z' = 'x';
  private moveDir = 1;
  private moveSpeed = 3.25;
  private bouncePhase = 0;

  private state: GameState = 'menu';
  private score = 0;
  private height = 0;
  private combo = 0;
  private maxCombo = 0;
  private perfects = 0;
  private canRevive = true;
  private contextLost = false;
  private calloutId = 1;
  private menuPulseTime = 0;

  private skin: BlockSkin = BLOCK_SKINS[0];
  private quality: QualityMode = 'auto';
  private hapticsEnabled = true;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private maxAnisotropy = 4;

  constructor(
    container: HTMLElement,
    initialSkinId: SkinId,
    quality: QualityMode,
    hapticsEnabled: boolean,
    callbacks: GameEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = quality;
    this.hapticsEnabled = hapticsEnabled;
    this.skin = BLOCK_SKINS.find((s) => s.id === initialSkinId) ?? BLOCK_SKINS[0];
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && quality !== 'performance',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'performance';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initEnv = getEnvironmentForLevel(0);
    this.fog = new THREE.FogExp2(initEnv.fogHex, 0.0165);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(initEnv.zenithHex);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(initEnv.hemiSkyHex, initEnv.hemiGroundHex, 1.1);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initEnv.keyLightHex, 2.2);
    this.keyLight.position.set(10, 18, 11);
    this.keyLight.castShadow = !this.isSoftwareGl && quality !== 'performance';
    this.keyLight.shadow.mapSize.width = 512;
    this.keyLight.shadow.mapSize.height = 512;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 42;
    const d = 7;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(initEnv.rimLightHex, 1.25);
    this.rimLight.position.set(-10, 10, -10);
    this.scene.add(this.rimLight);

    this.camCtrl = new CinematicCamera(width / Math.max(1, height));
    this.camCtrl.setAspect(width, height);

    this.world = new SkyWorld(this.scene, this.fog, this.keyLight, this.hemiLight, this.rimLight);
    this.effects = new EffectsManager(this.scene);

    // Holographic guide rails showing exact drop footprint along active travel axis
    this.guideMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    this.guideLine = new THREE.LineSegments(guideGeo, this.guideMat);
    this.guideGroup.add(this.guideLine);
    this.guideGroup.visible = false;
    this.scene.add(this.guideGroup);

    // 2 translucent echo ghost trails for moving slab speed feel
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.LineBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: i === 0 ? 0.28 : 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const seg = new THREE.LineSegments(this.sharedEdgesGeo, mat);
      seg.visible = false;
      this.trailMats.push(mat);
      this.trailMeshes.push(seg);
      this.trailGroup.add(seg);
    }
    this.scene.add(this.trailGroup);

    this.scene.add(this.towerGroup);
    this.scene.add(this.fallingGroup);

    this.buildShowcaseTower();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camCtrl.camera);
    }

    this.handleResize = this.handleResize.bind(this);
    this.handleContextLost = this.handleContextLost.bind(this);
    this.handleContextRestored = this.handleContextRestored.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private applyPixelRatio(): void {
    const cap = this.isSoftwareGl
      ? 1
      : this.quality === 'performance'
        ? 1.15
        : this.quality === 'high'
          ? 2
          : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  public setSkin(skinId: SkinId): void {
    const next = BLOCK_SKINS.find((s) => s.id === skinId);
    if (!next) return;
    this.skin = next;
    if (this.state === 'menu') {
      this.buildShowcaseTower();
    } else {
      const tex = getSkinTextures(this.skin.pattern, this.maxAnisotropy);
      this.stack.forEach((b, idx) => {
        const cols = getBlockColors(idx, this.skin);
        b.mat.color.copy(cols.body);
        b.mat.emissive.copy(cols.emissive);
        b.mat.roughness = this.skin.roughness;
        b.mat.metalness = this.skin.metalness;
        b.mat.map = tex.map;
        b.mat.roughnessMap = tex.roughnessMap;
        b.mat.needsUpdate = true;
        b.edgeMat.color.copy(cols.edge);
        b.edgeMat.opacity = this.skin.edgeOpacity;
      });
      if (this.activeBlock) {
        const cols = getBlockColors(this.height + 1, this.skin);
        this.activeBlock.mat.color.copy(cols.body);
        this.activeBlock.mat.emissive.copy(cols.emissive);
        this.activeBlock.mat.roughness = this.skin.roughness;
        this.activeBlock.mat.metalness = this.skin.metalness;
        this.activeBlock.mat.map = tex.map;
        this.activeBlock.mat.roughnessMap = tex.roughnessMap;
        this.activeBlock.mat.needsUpdate = true;
        this.activeBlock.edgeMat.color.copy(cols.edge);
      }
    }
  }

  public setSettings(settings: {
    sfxEnabled: boolean;
    musicEnabled: boolean;
    hapticsEnabled: boolean;
    quality: QualityMode;
  }): void {
    this.audio.setPreferences(settings.sfxEnabled, settings.musicEnabled);
    this.hapticsEnabled = settings.hapticsEnabled;
    if (this.quality !== settings.quality) {
      this.quality = settings.quality;
      this.applyPixelRatio();
      this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.quality !== 'performance';
      this.keyLight.castShadow = this.renderer.shadowMap.enabled;
    }
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported devices
    }
  }

  private createBlock(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    level: number,
    animateIn = false,
  ): StackBlock {
    const tex = getSkinTextures(this.skin.pattern, this.maxAnisotropy);
    const cols = getBlockColors(level, this.skin);

    const mat = new THREE.MeshStandardMaterial({
      color: cols.body,
      emissive: cols.emissive,
      emissiveIntensity: this.skin.emissiveStrength,
      roughness: this.skin.roughness,
      metalness: this.skin.metalness,
      map: tex.map,
      roughnessMap: tex.roughnessMap,
    });

    const group = new THREE.Group();
    const mesh = new THREE.Mesh(this.sharedBoxGeo, mat);
    mesh.scale.set(width, 1, depth);
    mesh.castShadow = !this.isSoftwareGl && this.quality !== 'performance';
    mesh.receiveShadow = true;
    group.add(mesh);

    const edgeMat = new THREE.LineBasicMaterial({
      color: cols.edge,
      transparent: true,
      opacity: this.skin.edgeOpacity,
    });
    const edge = new THREE.LineSegments(this.sharedEdgesGeo, edgeMat);
    edge.scale.set(width + 0.008, 1.014, depth + 0.008);
    group.add(edge);

    group.position.set(x, y, z);
    if (animateIn) {
      group.scale.set(0.01, 0.01, 0.01);
    }

    return {
      group,
      mesh,
      edge,
      mat,
      edgeMat,
      x,
      y,
      z,
      width,
      depth,
      flash: 0,
      settleVel: 0,
      settleOffset: 0,
      squash: 0,
      squashVel: 0,
      spawnProgress: animateIn ? 0 : 1,
    };
  }

  private updateGuideRails(): void {
    const prev = this.stack[this.stack.length - 1];
    if (!prev || this.state !== 'playing') {
      this.guideGroup.visible = false;
      return;
    }
    const y = prev.y + BLOCK_HEIGHT * 0.5 + 0.015;
    const posAttr = this.guideLine.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const halfLen = 4.6;

    if (this.activeAxis === 'x') {
      const z1 = prev.z - prev.depth * 0.5;
      const z2 = prev.z + prev.depth * 0.5;
      arr[0] = prev.x - halfLen; arr[1] = y; arr[2] = z1;
      arr[3] = prev.x + halfLen; arr[4] = y; arr[5] = z1;
      arr[6] = prev.x - halfLen; arr[7] = y; arr[8] = z2;
      arr[9] = prev.x + halfLen; arr[10] = y; arr[11] = z2;
    } else {
      const x1 = prev.x - prev.width * 0.5;
      const x2 = prev.x + prev.width * 0.5;
      arr[0] = x1; arr[1] = y; arr[2] = prev.z - halfLen;
      arr[3] = x1; arr[4] = y; arr[5] = prev.z + halfLen;
      arr[6] = x2; arr[7] = y; arr[8] = prev.z - halfLen;
      arr[9] = x2; arr[10] = y; arr[11] = prev.z + halfLen;
    }
    posAttr.needsUpdate = true;
    this.guideMat.color.copy(prev.edgeMat.color);
    this.guideGroup.visible = true;
  }

  private hideTrails(): void {
    this.trailHistory.length = 0;
    this.trailMeshes.forEach((m) => {
      m.visible = false;
    });
  }

  // Spotless cleanup: destroys every single block, falling shard, trail, wave, and effect
  private clearTower(): void {
    for (let i = 0; i < this.stack.length; i++) {
      const b = this.stack[i];
      this.towerGroup.remove(b.group);
      b.mat.dispose();
      b.edgeMat.dispose();
    }
    this.stack = [];

    if (this.activeBlock) {
      this.towerGroup.remove(this.activeBlock.group);
      this.activeBlock.mat.dispose();
      this.activeBlock.edgeMat.dispose();
      this.activeBlock = null;
    }

    for (let i = 0; i < this.fallingPieces.length; i++) {
      const fp = this.fallingPieces[i];
      this.fallingGroup.remove(fp.group);
      fp.mat.dispose();
      fp.edgeMat.dispose();
    }
    this.fallingPieces = [];

    // Defensively purge any lingering children unconditionally
    while (this.towerGroup.children.length > 0) {
      this.towerGroup.remove(this.towerGroup.children[0]);
    }
    while (this.fallingGroup.children.length > 0) {
      this.fallingGroup.remove(this.fallingGroup.children[0]);
    }

    this.cascadeWaves = [];
    this.guideGroup.visible = false;
    this.hideTrails();
    this.effects.clear();
  }

  private buildShowcaseTower(): void {
    this.clearTower();
    const layers = [
      { w: INITIAL_SIZE, d: INITIAL_SIZE, x: 0, z: 0 },
      { w: 2.95, d: 3.1, x: 0.06, z: 0 },
      { w: 2.75, d: 2.85, x: 0.02, z: -0.05 },
      { w: 2.55, d: 2.55, x: -0.02, z: -0.02 },
      { w: 2.35, d: 2.35, x: -0.02, z: -0.02 },
    ];
    layers.forEach((l, i) => {
      const block = this.createBlock(l.x, i * BLOCK_HEIGHT, l.z, l.w, l.d, i * 3, false);
      this.towerGroup.add(block.group);
      this.stack.push(block);
    });
    this.world.setLevel(0);
    this.world.setComboEnergy(0);
    this.camCtrl.setTowerHeight(1.2);
    this.camCtrl.setMode('menu');
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();

    // Completely wipe every old cube, falling shard, particle, ring, and light beam
    this.clearTower();

    this.score = 0;
    this.height = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfects = 0;
    this.canRevive = true;
    this.activeAxis = 'x';
    this.moveDir = 1;
    this.moveSpeed = 3.2;
    this.bouncePhase = 0;

    // Fresh base monolith slab with energetic pop-in animation + welcome ring pulse
    const base = this.createBlock(0, 0, 0, INITIAL_SIZE, INITIAL_SIZE, 0, true);
    base.flash = 0.85;
    base.squash = 0.14;
    this.towerGroup.add(base.group);
    this.stack.push(base);

    this.effects.emitWelcomePulse(0, BLOCK_HEIGHT * 0.52, 0, INITIAL_SIZE, base.edgeMat.color);

    this.state = 'playing';
    this.world.setLevel(0);
    this.world.setComboEnergy(0);
    // Snap camera immediately back down to pedestal height for a crisp fresh start
    this.camCtrl.reset(true);
    this.camCtrl.setMode('playing');
    this.spawnNextBlock();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.camCtrl.setMode('paused');
    this.audio.playUiClick();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.state !== 'paused') return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.state = 'playing';
    this.camCtrl.setMode('playing');
    this.lastTime = performance.now();
    this.emitHud();
  }

  public goToMenu(): void {
    this.audio.playUiClick();
    this.state = 'menu';
    this.camCtrl.reset(true);
    this.buildShowcaseTower();
    this.emitHud();
  }

  public grantRevive(): void {
    if (this.state !== 'gameover' || !this.canRevive) return;
    this.audio.unlock();
    this.canRevive = false;
    // Clear only lingering falling debris on revive
    for (let i = 0; i < this.fallingPieces.length; i++) {
      const fp = this.fallingPieces[i];
      this.fallingGroup.remove(fp.group);
      fp.mat.dispose();
      fp.edgeMat.dispose();
    }
    this.fallingPieces = [];

    const prev = this.stack[this.stack.length - 1];
    if (prev) {
      prev.width = Math.min(INITIAL_SIZE, Math.max(prev.width, 1.9));
      prev.depth = Math.min(INITIAL_SIZE, Math.max(prev.depth, 1.9));
      prev.mesh.scale.set(prev.width, 1, prev.depth);
      prev.edge.scale.set(prev.width + 0.008, 1.014, prev.depth + 0.008);
      prev.flash = 1.0;
      prev.squash = 0.14;
      this.effects.emitPerfectBurst(
        prev.x,
        prev.y + BLOCK_HEIGHT * 0.5,
        prev.z,
        prev.width,
        prev.depth,
        prev.edgeMat.color,
        3,
      );
      this.audio.playPerfect(3);
    }
    this.state = 'playing';
    this.camCtrl.setMode('playing');
    this.spawnNextBlock();
    this.emitHud();
  }

  private spawnNextBlock(): void {
    const prev = this.stack[this.stack.length - 1];
    const nextY = (this.height + 1) * BLOCK_HEIGHT;
    this.activeAxis = this.height % 2 === 0 ? 'x' : 'z';
    this.moveDir = this.height % 4 < 2 ? 1 : -1;
    const startOffset = -MOVE_BOUND * this.moveDir;

    const sx = this.activeAxis === 'x' ? startOffset : prev.x;
    const sz = this.activeAxis === 'z' ? startOffset : prev.z;

    this.activeBlock = this.createBlock(
      sx,
      nextY,
      sz,
      prev.width,
      prev.depth,
      this.height + 1,
      true,
    );
    this.towerGroup.add(this.activeBlock.group);
    this.hideTrails();
    this.updateGuideRails();

    this.moveSpeed = Math.min(7.8, 3.15 + this.height * 0.075 + Math.sqrt(this.height) * 0.16);
    this.camCtrl.setTowerHeight(nextY);
  }

  private spawnFallingPiece(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    level: number,
    velAxis: 'x' | 'z',
    dirSign: number,
  ): void {
    const block = this.createBlock(x, y, z, width, depth, level, false);
    block.mesh.castShadow = false;
    this.fallingGroup.add(block.group);
    const push = THREE.MathUtils.randFloat(1.0, 2.0) * dirSign;
    this.fallingPieces.push({
      group: block.group,
      mat: block.mat,
      edgeMat: block.edgeMat,
      vx: velAxis === 'x' ? push : THREE.MathUtils.randFloat(-0.35, 0.35),
      vy: THREE.MathUtils.randFloat(0.25, 1.0),
      vz: velAxis === 'z' ? push : THREE.MathUtils.randFloat(-0.35, 0.35),
      vrx:
        velAxis === 'z'
          ? dirSign * THREE.MathUtils.randFloat(1.8, 3.4)
          : THREE.MathUtils.randFloat(-0.6, 0.6),
      vry: THREE.MathUtils.randFloat(-0.7, 0.7),
      vrz:
        velAxis === 'x'
          ? -dirSign * THREE.MathUtils.randFloat(1.8, 3.4)
          : THREE.MathUtils.randFloat(-0.6, 0.6),
      life: 0,
    });
  }

  private queueCascadeWave(strength: number): void {
    const start = Math.max(0, this.stack.length - 8);
    let step = 0;
    for (let i = this.stack.length - 1; i >= start; i--) {
      this.cascadeWaves.push({
        delay: step * 0.045,
        block: this.stack[i],
        strength: strength * (1 - step * 0.1),
      });
      step++;
    }
  }

  private projectCallout(
    worldX: number,
    worldY: number,
    worldZ: number,
    label: string,
    tier: PrecisionTier,
    sublabel?: string,
  ): void {
    _projVec.set(worldX, worldY, worldZ).project(this.camCtrl.camera);
    const sx = THREE.MathUtils.clamp((_projVec.x * 0.5 + 0.5) * 100, 18, 82);
    const sy = THREE.MathUtils.clamp((-_projVec.y * 0.5 + 0.5) * 100 - 4, 20, 74);
    this.callbacks.onCallout({
      id: this.calloutId++,
      label,
      sublabel,
      tier,
      screenX: sx,
      screenY: sy,
    });
  }

  public dropBlock(): void {
    this.audio.unlock();
    if (this.state !== 'playing' || !this.activeBlock) return;

    const current = this.activeBlock;
    const prev = this.stack[this.stack.length - 1];
    const axis = this.activeAxis;

    // Ensure final scale is crisp on drop even if player tapped very fast after spawn
    current.spawnProgress = 1;
    current.group.scale.set(1, 1, 1);

    const delta = axis === 'x' ? current.x - prev.x : current.z - prev.z;
    const absDelta = Math.abs(delta);
    const prevSize = axis === 'x' ? prev.width : prev.depth;

    // Complete miss -> dramatic game over
    if (absDelta >= prevSize) {
      const fallDir = delta >= 0 ? 1 : -1;
      this.effects.emitMissShatter(current.x, current.y, current.z, current.edgeMat.color);
      this.spawnFallingPiece(
        current.x,
        current.y,
        current.z,
        current.width,
        current.depth,
        this.height + 1,
        axis,
        fallDir,
      );
      this.towerGroup.remove(current.group);
      current.mat.dispose();
      current.edgeMat.dispose();
      this.activeBlock = null;
      this.guideGroup.visible = false;
      this.hideTrails();

      this.state = 'gameover';
      this.world.setComboEnergy(0);
      this.camCtrl.addShake(0.36);
      this.camCtrl.addZoomPunch(3.2);
      this.camCtrl.setMode('gameover');
      this.audio.playGameOver();
      this.vibrate([40, 30, 80]);
      this.emitHud();
      this.callbacks.onGameOver({
        score: this.score,
        height: this.height,
        maxCombo: this.maxCombo,
        perfects: this.perfects,
      });
      return;
    }

    let tier: PrecisionTier = 'normal';
    if (absDelta <= PERFECT_THRESHOLD) tier = 'perfect';
    else if (absDelta <= GREAT_THRESHOLD) tier = 'great';
    else if (absDelta <= GOOD_THRESHOLD) tier = 'good';

    this.height += 1;

    if (tier === 'perfect') {
      current.x = prev.x;
      current.z = prev.z;
      current.group.position.set(current.x, current.y, current.z);
      current.flash = 1.25;
      current.settleOffset = 0.08;
      current.squash = 0.19;

      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.perfects += 1;
      this.world.setComboEnergy(this.combo);

      const expanded = this.combo >= 5 && this.combo % 5 === 0;
      if (expanded) {
        current.width = Math.min(INITIAL_SIZE, current.width + 0.24);
        current.depth = Math.min(INITIAL_SIZE, current.depth + 0.24);
        current.mesh.scale.set(current.width, 1, current.depth);
        current.edge.scale.set(current.width + 0.008, 1.014, current.depth + 0.008);
      }

      const bonus = Math.min(6, this.combo);
      this.score += 1 + bonus;

      const edgeCol = current.edgeMat.color;
      this.effects.emitPerfectBurst(
        current.x,
        current.y + BLOCK_HEIGHT * 0.5,
        current.z,
        current.width,
        current.depth,
        edgeCol,
        this.combo,
      );
      this.camCtrl.addShake(Math.min(0.26, 0.1 + this.combo * 0.026));
      this.camCtrl.addZoomPunch(Math.min(4.2, 1.6 + this.combo * 0.42));
      this.audio.playPerfect(this.combo);
      this.vibrate(22);
      this.callbacks.onScreenFlash(`#${edgeCol.getHexString()}`);
      this.projectCallout(
        current.x,
        current.y + BLOCK_HEIGHT,
        current.z,
        this.combo >= 2 ? `PERFECT x${this.combo}` : 'PERFECT',
        'perfect',
        `+${1 + bonus}${expanded ? ' · EXPAND' : ''}`,
      );
    } else {
      this.combo = 0;
      this.world.setComboEnergy(0);
      const newSize = prevSize - absDelta;
      const cutSize = absDelta;
      const overlapCenter = axis === 'x' ? prev.x + delta * 0.5 : prev.z + delta * 0.5;
      const dirSign = delta >= 0 ? 1 : -1;
      const cutCenter = overlapCenter + dirSign * (newSize * 0.5 + cutSize * 0.5);

      if (axis === 'x') {
        current.width = newSize;
        current.x = overlapCenter;
      } else {
        current.depth = newSize;
        current.z = overlapCenter;
      }

      current.group.position.set(current.x, current.y, current.z);
      current.mesh.scale.set(current.width, 1, current.depth);
      current.edge.scale.set(current.width + 0.008, 1.014, current.depth + 0.008);
      current.settleOffset = 0.055;
      current.squash = tier === 'great' ? 0.14 : 0.1;
      current.flash = tier === 'great' ? 0.7 : 0.35;

      const fpX = axis === 'x' ? cutCenter : current.x;
      const fpZ = axis === 'z' ? cutCenter : current.z;
      const fpW = axis === 'x' ? cutSize : current.width;
      const fpD = axis === 'z' ? cutSize : current.depth;
      this.spawnFallingPiece(fpX, current.y, fpZ, fpW, fpD, this.height, axis, dirSign);

      const seamPos = overlapCenter + dirSign * newSize * 0.5;
      this.effects.emitCutSparks(
        axis === 'x' ? seamPos : current.x,
        current.y + BLOCK_HEIGHT * 0.25,
        axis === 'z' ? seamPos : current.z,
        axis,
        axis === 'x' ? current.depth : current.width,
        current.edgeMat.color,
      );
      this.effects.emitDropRipple(
        current.x,
        current.y + BLOCK_HEIGHT * 0.52,
        current.z,
        current.width,
        current.depth,
        current.edgeMat.color,
        tier,
      );

      const pts = tier === 'great' ? 2 : 1;
      this.score += pts;
      this.camCtrl.addShake(tier === 'great' ? 0.08 : 0.05);
      this.audio.playDrop(tier);
      this.audio.playSliceFall();
      this.vibrate(10);

      if (tier === 'great' || tier === 'good') {
        this.projectCallout(
          current.x,
          current.y + BLOCK_HEIGHT,
          current.z,
          tier === 'great' ? 'GREAT' : 'GOOD',
          tier,
          tier === 'great' ? '+2' : '+1',
        );
      }
    }

    this.stack.push(current);
    this.activeBlock = null;

    if (tier === 'perfect') {
      this.queueCascadeWave(0.9);
    }

    // Only top 8 stacked blocks cast shadows — massive mobile GPU win
    if (this.stack.length > 8) {
      this.stack[this.stack.length - 9].mesh.castShadow = false;
    }

    // Trim oldest far-below blocks for steady 60 FPS on mid-range phones
    if (this.stack.length > 34) {
      const oldest = this.stack.shift();
      if (oldest) {
        this.towerGroup.remove(oldest.group);
        oldest.mat.dispose();
        oldest.edgeMat.dispose();
      }
    }

    this.world.setLevel(this.height);
    this.spawnNextBlock();
    this.emitHud();
  }

  private emitHud(): void {
    const palette = getPaletteForLevel(this.height);
    const env = getEnvironmentForLevel(this.height);
    this.callbacks.onHudChange({
      state: this.state,
      score: this.score,
      height: this.height,
      combo: this.combo,
      maxCombo: this.maxCombo,
      perfects: this.perfects,
      paletteName: palette.name,
      realmName: env.name,
      canRevive: this.canRevive,
      contextLost: this.contextLost,
    });
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camCtrl.setAspect(width, height);
    this.renderer.setSize(width, height);
    this.applyPixelRatio();
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.contextLost = true;
    this.emitHud();
  }

  private handleContextRestored(): void {
    this.contextLost = false;
    this.emitHud();
  }

  private handleVisibilityChange(): void {
    if (document.hidden) {
      if (this.state === 'playing') {
        this.pauseGame();
      }
    } else {
      this.lastTime = performance.now();
    }
  }

  private updateSimulation(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.033);

    // Subtle living shimmer on menu showcase tower
    if (this.state === 'menu' && this.stack.length > 0) {
      this.menuPulseTime += safeDt;
      const top = this.stack[this.stack.length - 1];
      top.mat.emissiveIntensity =
        this.skin.emissiveStrength + 0.18 + Math.sin(this.menuPulseTime * 2.4) * 0.14;
    }

    // Active moving slab + smooth spawn pop + ghost echo trails
    if (this.state === 'playing' && this.activeBlock) {
      const ab = this.activeBlock;
      if (ab.spawnProgress < 1) {
        ab.spawnProgress = Math.min(1, ab.spawnProgress + safeDt * 5.6);
        const e = 1 - Math.pow(1 - ab.spawnProgress, 3);
        ab.group.scale.set(e, e, e);
      }

      const step = this.moveSpeed * safeDt * this.moveDir;
      let turned = false;
      if (this.activeAxis === 'x') {
        ab.x += step;
        if (ab.x >= MOVE_BOUND) {
          ab.x = MOVE_BOUND;
          this.moveDir = -1;
          turned = true;
        } else if (ab.x <= -MOVE_BOUND) {
          ab.x = -MOVE_BOUND;
          this.moveDir = 1;
          turned = true;
        }
        this.camCtrl.setMotionSway((ab.x / MOVE_BOUND) * this.moveDir * 0.65);
      } else {
        ab.z += step;
        if (ab.z >= MOVE_BOUND) {
          ab.z = MOVE_BOUND;
          this.moveDir = -1;
          turned = true;
        } else if (ab.z <= -MOVE_BOUND) {
          ab.z = -MOVE_BOUND;
          this.moveDir = 1;
          turned = true;
        }
        this.camCtrl.setMotionSway((ab.z / MOVE_BOUND) * -this.moveDir * 0.65);
      }

      if (turned) {
        this.audio.playTurnWhisper(Math.min(1, (this.moveSpeed - 3.2) / 4.6));
      }

      this.bouncePhase += safeDt * 4.8;
      const hoverY = ab.y + 0.035 + Math.sin(this.bouncePhase) * 0.03;
      ab.group.position.set(ab.x, hoverY, ab.z);

      // Update translucent ghost afterimage trails behind moving slab
      this.trailHistory.unshift({ x: ab.x, y: hoverY, z: ab.z });
      if (this.trailHistory.length > 8) this.trailHistory.pop();
      for (let i = 0; i < this.trailMeshes.length; i++) {
        const sample = this.trailHistory[(i + 1) * 3];
        if (sample && ab.spawnProgress >= 0.8) {
          this.trailMeshes[i].visible = true;
          this.trailMeshes[i].position.set(sample.x, sample.y, sample.z);
          this.trailMeshes[i].scale.set(ab.width + 0.01, 1.0, ab.depth + 0.01);
          this.trailMats[i].color.copy(ab.edgeMat.color);
        } else {
          this.trailMeshes[i].visible = false;
        }
      }

      // Gentle breathing glow on guide rails
      this.guideMat.opacity = 0.2 + Math.sin(this.bouncePhase * 0.9) * 0.08;
    }

    // Cascade neon wave down tower on Perfect placements
    for (let i = this.cascadeWaves.length - 1; i >= 0; i--) {
      const cw = this.cascadeWaves[i];
      cw.delay -= safeDt;
      if (cw.delay <= 0) {
        cw.block.flash = Math.max(cw.block.flash, cw.strength);
        this.cascadeWaves.splice(i, 1);
      }
    }

    // Update block spawn pop, emissive flash, vertical settle, and squash-stretch spring
    for (let i = Math.max(0, this.stack.length - 10); i < this.stack.length; i++) {
      const b = this.stack[i];
      if (b.spawnProgress < 1) {
        b.spawnProgress = Math.min(1, b.spawnProgress + safeDt * 4.5);
        const e = 1 - Math.pow(1 - b.spawnProgress, 3);
        b.group.scale.set(e, e, e);
      } else if (Math.abs(b.squash) > 0.001 || Math.abs(b.squashVel) > 0.001) {
        const springK = 260;
        const dampC = 18;
        const acc = -springK * b.squash - dampC * b.squashVel;
        b.squashVel += acc * safeDt;
        b.squash += b.squashVel * safeDt;
        const sy = Math.max(0.75, 1 - b.squash);
        const sxz = 1 + b.squash * 0.28;
        b.group.scale.set(sxz, sy, sxz);
      }

      if (b.flash > 0.005) {
        b.flash = THREE.MathUtils.damp(b.flash, 0, 6.2, safeDt);
        b.mat.emissiveIntensity = this.skin.emissiveStrength + b.flash * 1.55;
      }

      if (Math.abs(b.settleOffset) > 0.001 || Math.abs(b.settleVel) > 0.001) {
        const springK = 230;
        const dampC = 20;
        const acc = -springK * b.settleOffset - dampC * b.settleVel;
        b.settleVel += acc * safeDt;
        b.settleOffset += b.settleVel * safeDt;
        b.group.position.y = b.y - b.settleOffset;
      }
    }

    // Update falling sliced excess pieces
    for (let i = this.fallingPieces.length - 1; i >= 0; i--) {
      const fp = this.fallingPieces[i];
      fp.life += safeDt;
      fp.vy -= 18.8 * safeDt;
      fp.group.position.x += fp.vx * safeDt;
      fp.group.position.y += fp.vy * safeDt;
      fp.group.position.z += fp.vz * safeDt;
      fp.group.rotation.x += fp.vrx * safeDt;
      fp.group.rotation.y += fp.vry * safeDt;
      fp.group.rotation.z += fp.vrz * safeDt;

      if (fp.life > 1.4) {
        fp.mat.transparent = true;
        fp.mat.opacity = Math.max(0, 1 - (fp.life - 1.4) * 1.25);
        fp.edgeMat.opacity = fp.mat.opacity;
      }
      if (fp.life > 2.3 || fp.group.position.y < this.camCtrl.camera.position.y - 24) {
        this.fallingGroup.remove(fp.group);
        fp.mat.dispose();
        fp.edgeMat.dispose();
        this.fallingPieces.splice(i, 1);
      }
    }

    const topY = this.height * BLOCK_HEIGHT;
    this.keyLight.position.set(10, topY + 18, 11);
    this.keyLight.target.position.set(0, topY, 0);

    this.camCtrl.update(safeDt);
    this.world.update(safeDt, this.camCtrl.camera.position.y);
    this.effects.update(safeDt, topY);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    if (!this.contextLost) {
      this.updateSimulation(dt);
      this.renderer.render(this.scene, this.camCtrl.camera);
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.clearTower();
    this.guideLine.geometry.dispose();
    this.guideMat.dispose();
    this.trailMats.forEach((m) => m.dispose());
    this.sharedBoxGeo.dispose();
    this.sharedEdgesGeo.dispose();
    this.world.dispose();
    this.effects.dispose();
    this.audio.dispose();
    disposeThemeTextures();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
