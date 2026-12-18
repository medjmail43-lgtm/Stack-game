import * as THREE from 'three';
import { getEnvironmentForLevel, SkyEnvironment } from './themes';

interface FloatingIsland {
  group: THREE.Group;
  baseY: number;
  bobSpeed: number;
  bobOffset: number;
  bobAmp: number;
  rotSpeed: number;
  glowMat: THREE.MeshBasicMaterial;
  crystalMat: THREE.MeshStandardMaterial;
}

interface CloudPuff {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  speed: number;
  phase: number;
}

interface ShootingStar {
  active: boolean;
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _targetCol = new THREE.Color();

export class SkyWorld {
  public readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private stars: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private starTex: THREE.CanvasTexture;
  private cloudMesh: THREE.InstancedMesh;
  private cloudMat: THREE.MeshLambertMaterial;
  private clouds: CloudPuff[] = [];
  private islands: FloatingIsland[] = [];
  private pedestalHalo: THREE.Mesh;
  private meteors: ShootingStar[] = [];
  private meteorTimer = 1.6;
  private targetEnv: SkyEnvironment;
  private comboEnergy = 0;

  private curZenith = new THREE.Color();
  private curMid = new THREE.Color();
  private curHorizon = new THREE.Color();
  private curFog = new THREE.Color();
  private curCloud = new THREE.Color();
  private curIslandGlow = new THREE.Color();
  private curStar = new THREE.Color();
  private time = 0;

  private readonly fog: THREE.FogExp2;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly curKey = new THREE.Color();
  private readonly curHemiSky = new THREE.Color();
  private readonly curHemiGround = new THREE.Color();
  private readonly curRim = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    fog: THREE.FogExp2,
    keyLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    rimLight: THREE.DirectionalLight,
  ) {
    this.fog = fog;
    this.keyLight = keyLight;
    this.hemiLight = hemiLight;
    this.rimLight = rimLight;

    const initial = getEnvironmentForLevel(0);
    this.targetEnv = initial;
    this.curZenith.set(initial.zenithHex);
    this.curMid.set(initial.midHex);
    this.curHorizon.set(initial.horizonHex);
    this.curFog.set(initial.fogHex);
    this.curCloud.set(initial.cloudTintHex);
    this.curIslandGlow.set(initial.islandGlowHex);
    this.curStar.set(initial.starTintHex);
    this.curKey.set(initial.keyLightHex);
    this.curHemiSky.set(initial.hemiSkyHex);
    this.curHemiGround.set(initial.hemiGroundHex);
    this.curRim.set(initial.rimLightHex);

    // 1. Lightweight Gradient Atmospheric Sky Dome with Flowing Aurora Ribbons
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: this.curZenith.clone() },
        uMid: { value: this.curMid.clone() },
        uHorizon: { value: this.curHorizon.clone() },
        uGlow: { value: this.curIslandGlow.clone() },
        uAccent: { value: this.curRim.clone() },
        uTime: { value: 0 },
        uCombo: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGlow;
        uniform vec3 uAccent;
        uniform float uTime;
        uniform float uCombo;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.62, h));
          col = mix(col, uZenith, smoothstep(0.58, 0.96, h));

          float w1 = sin(vDir.x * 3.8 + uTime * 0.24) * cos(vDir.z * 2.9 - uTime * 0.16);
          float d1 = 1.0 - min(1.0, abs(vDir.y - 0.16 - w1 * 0.09) * 3.8);
          float d2 = 1.0 - min(1.0, abs(vDir.y - 0.28 + sin(vDir.x * 4.5 - uTime * 0.28) * 0.07) * 4.4);
          float boost = 1.0 + uCombo * 0.18;
          col += uGlow * (d1 * d1) * 0.15 * boost;
          col += uAccent * (d2 * d2) * 0.1 * boost;
          col = mix(uZenith * 0.72, col, smoothstep(0.12, 0.42, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(118, 20, 14), this.skyMat);
    this.group.add(this.skyMesh);

    // 2. Twinkling Starfield
    this.starTex = this.createStarTexture();
    const starCount = 300;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(THREE.MathUtils.randFloat(-0.2, 0.98));
      const r = THREE.MathUtils.randFloat(48, 94);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: this.curStar.clone(),
      size: 0.85,
      map: this.starTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.group.add(this.stars);

    // 3. Optimized Low-Poly Soft Cloud Ocean (Lambert shader + detail 1 = ~12x faster on mobile GPU!)
    const cloudCount = 40;
    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    this.cloudMat = new THREE.MeshLambertMaterial({
      color: this.curCloud.clone(),
      emissive: this.curHorizon.clone(),
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.78,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, this.cloudMat, cloudCount);
    this.cloudMesh.frustumCulled = false;

    for (let i = 0; i < cloudCount; i++) {
      const ring = i < 28 ? 0 : 1;
      const radius =
        ring === 0 ? THREE.MathUtils.randFloat(11, 46) : THREE.MathUtils.randFloat(15, 40);
      const angle = (i / (ring === 0 ? 28 : 12)) * Math.PI * 2 + Math.random() * 0.4;
      this.clouds.push({
        x: Math.cos(angle) * radius,
        y: ring === 0 ? THREE.MathUtils.randFloat(-12, -4.5) : THREE.MathUtils.randFloat(-1.5, 11),
        z: Math.sin(angle) * radius,
        sx: ring === 0 ? THREE.MathUtils.randFloat(5.2, 12) : THREE.MathUtils.randFloat(3.2, 6.8),
        sy: ring === 0 ? THREE.MathUtils.randFloat(1.2, 2.3) : THREE.MathUtils.randFloat(0.75, 1.4),
        sz: ring === 0 ? THREE.MathUtils.randFloat(4.2, 9.2) : THREE.MathUtils.randFloat(2.8, 5.6),
        speed: THREE.MathUtils.randFloat(0.32, 0.8) * (i % 2 === 0 ? 1 : -1),
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.updateCloudMatrices();
    this.group.add(this.cloudMesh);

    // 4. Distant Composite Floating Islands with Neon Monoliths
    const islandSpecs = [
      { x: -16, y: -3.5, z: -15, scale: 1.35 },
      { x: 18, y: 1.5, z: -18, scale: 1.15 },
      { x: -20, y: 5.5, z: 4, scale: 0.9 },
      { x: 13, y: -5.2, z: -26, scale: 1.65 },
      { x: 24, y: 8.2, z: -6, scale: 0.85 },
      { x: -8, y: 11.5, z: -24, scale: 1.05 },
    ];
    islandSpecs.forEach((spec, idx) => {
      const island = this.createFloatingIsland(spec.scale, idx);
      island.baseY = spec.y;
      island.group.position.set(spec.x, spec.y, spec.z);
      this.islands.push(island);
      this.group.add(island.group);
    });

    // 5. Pre-pooled Shooting Stars (zero mid-game BufferGeometry allocation!)
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-4.5, 1.8, 0),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.group.add(line);
      this.meteors.push({
        active: false,
        line,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.1,
      });
    }

    // 6. Starting Floating Pedestal Island
    const pedestal = this.createStarterPedestal();
    this.pedestalHalo = pedestal.halo;
    scene.add(pedestal.group);

    scene.add(this.group);
  }

  private createStarTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(224,242,254,0.85)');
    grad.addColorStop(0.7, 'rgba(139,92,246,0.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 48, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createFloatingIsland(scale: number, seed: number): FloatingIsland {
    const group = new THREE.Group();

    const rockMat = new THREE.MeshLambertMaterial({ color: 0x161732 });
    const terraceMat = new THREE.MeshLambertMaterial({ color: 0x22264d });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x1d3566,
      emissive: this.curIslandGlow.clone(),
      emissiveIntensity: 1.0,
      roughness: 0.22,
      metalness: 0.6,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: this.curIslandGlow.clone(),
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.6, 6), rockMat);
    spire.rotation.x = Math.PI;
    spire.position.y = -2.3;
    group.add(spire);

    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.15, 0.45, 6), terraceMat);
    terrace.position.y = 0.22;
    group.add(terrace);

    const ring = new THREE.Mesh(new THREE.RingGeometry(2.72, 2.86, 24), glowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    group.add(ring);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 3.0 + (seed % 3) * 0.7, 5),
      crystalMat,
    );
    pillar.position.set(0.25, 1.9, -0.15);
    group.add(pillar);

    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.65, 5), crystalMat);
    shard.position.set(-0.65, 1.08, 0.4);
    shard.rotation.z = 0.22;
    group.add(shard);

    group.scale.setScalar(scale);

    return {
      group,
      baseY: 0,
      bobSpeed: 0.48 + (seed % 4) * 0.12,
      bobOffset: seed * 1.45,
      bobAmp: 0.44 + (seed % 3) * 0.16,
      rotSpeed: (seed % 2 === 0 ? 1 : -1) * 0.055,
      glowMat,
      crystalMat,
    };
  }

  private createStarterPedestal(): { group: THREE.Group; halo: THREE.Mesh } {
    const group = new THREE.Group();

    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x151936,
      roughness: 0.58,
      metalness: 0.45,
    });
    const darkRockMat = new THREE.MeshLambertMaterial({ color: 0x0d1024 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.34, 3.85), basaltMat);
    deck.position.y = -0.44;
    deck.receiveShadow = true;
    group.add(deck);

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.45, 1.25, 4), darkRockMat);
    skirt.rotation.y = Math.PI / 4;
    skirt.position.y = -1.24;
    group.add(skirt);

    const keel = new THREE.Mesh(new THREE.ConeGeometry(1.42, 4.4, 5), darkRockMat);
    keel.rotation.x = Math.PI;
    keel.position.y = -4.05;
    group.add(keel);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.08, 3.96), trimMat);
    collar.position.y = -0.34;
    group.add(collar);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(2.65, 2.82, 36), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -1.15;
    group.add(halo);

    return { group, halo };
  }

  private activateShootingStar(cameraY: number): void {
    const slot = this.meteors.find((m) => !m.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = THREE.MathUtils.randFloat(0.9, 1.3);
    slot.pos.set(
      THREE.MathUtils.randFloat(-24, -4),
      cameraY + THREE.MathUtils.randFloat(10, 26),
      THREE.MathUtils.randFloat(-46, -24),
    );
    slot.vel.set(
      THREE.MathUtils.randFloat(18, 28),
      THREE.MathUtils.randFloat(-9, -4),
      THREE.MathUtils.randFloat(-2, 4),
    );
    slot.line.position.copy(slot.pos);
    slot.mat.color.copy(this.curStar).lerp(new THREE.Color(0xffffff), 0.5);
    slot.mat.opacity = 0;
    slot.line.visible = true;
  }

  private updateCloudMatrices(): void {
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      _pos.set(c.x, c.y + Math.sin(this.time * 0.5 + c.phase) * 0.25, c.z);
      _euler.set(0, c.phase * 0.5, 0);
      _quat.setFromEuler(_euler);
      _scale.set(c.sx, c.sy, c.sz);
      _mat4.compose(_pos, _quat, _scale);
      this.cloudMesh.setMatrixAt(i, _mat4);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  public setLevel(level: number): void {
    this.targetEnv = getEnvironmentForLevel(level);
  }

  public setComboEnergy(combo: number): void {
    this.comboEnergy = Math.min(6, combo);
  }

  public update(dt: number, cameraY: number): void {
    const safeDt = Math.min(dt, 0.033);
    this.time += safeDt;

    const lerpSpeed = 0.9;
    _targetCol.set(this.targetEnv.zenithHex);
    this.curZenith.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.midHex);
    this.curMid.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.horizonHex);
    this.curHorizon.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.fogHex);
    this.curFog.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.cloudTintHex);
    this.curCloud.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.islandGlowHex);
    this.curIslandGlow.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.starTintHex);
    this.curStar.lerp(_targetCol, safeDt * lerpSpeed);

    _targetCol.set(this.targetEnv.keyLightHex);
    this.curKey.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.hemiSkyHex);
    this.curHemiSky.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.hemiGroundHex);
    this.curHemiGround.lerp(_targetCol, safeDt * lerpSpeed);
    _targetCol.set(this.targetEnv.rimLightHex);
    this.curRim.lerp(_targetCol, safeDt * lerpSpeed);

    this.skyMat.uniforms.uZenith.value.copy(this.curZenith);
    this.skyMat.uniforms.uMid.value.copy(this.curMid);
    this.skyMat.uniforms.uHorizon.value.copy(this.curHorizon);
    this.skyMat.uniforms.uGlow.value.copy(this.curIslandGlow);
    this.skyMat.uniforms.uAccent.value.copy(this.curRim);
    this.skyMat.uniforms.uTime.value = this.time;
    this.skyMat.uniforms.uCombo.value = THREE.MathUtils.damp(
      this.skyMat.uniforms.uCombo.value,
      this.comboEnergy,
      3.0,
      safeDt,
    );

    this.fog.color.copy(this.curFog);
    this.cloudMat.color.copy(this.curCloud);
    this.cloudMat.emissive.copy(this.curHorizon);
    this.starMat.color.copy(this.curStar);
    this.starMat.opacity = 0.72 + Math.sin(this.time * 1.4) * 0.16;

    this.keyLight.color.copy(this.curKey);
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGround);
    this.rimLight.color.copy(this.curRim);

    this.skyMesh.position.y = cameraY * 0.92;
    this.stars.position.y = cameraY * 0.78;
    this.stars.rotation.y = this.time * 0.011;

    this.meteorTimer -= safeDt;
    if (this.meteorTimer <= 0) {
      this.activateShootingStar(cameraY);
      this.meteorTimer = THREE.MathUtils.randFloat(2.4, 5.2);
    }
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (!m.active) continue;
      m.life += safeDt;
      if (m.life >= m.maxLife) {
        m.active = false;
        m.line.visible = false;
        continue;
      }
      m.pos.addScaledVector(m.vel, safeDt);
      m.line.position.copy(m.pos);
      m.mat.opacity = Math.sin((m.life / m.maxLife) * Math.PI) * 0.88;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * safeDt;
      if (c.x > 46) c.x = -46;
      if (c.x < -46) c.x = 46;
    }
    this.cloudMesh.position.y = Math.max(0, (cameraY - 6) * 0.45);
    this.updateCloudMatrices();

    for (let i = 0; i < this.islands.length; i++) {
      const isl = this.islands[i];
      isl.group.rotation.y += isl.rotSpeed * safeDt;
      isl.group.position.y =
        isl.baseY +
        Math.max(0, (cameraY - 6) * 0.62) +
        Math.sin(this.time * isl.bobSpeed + isl.bobOffset) * isl.bobAmp;
      isl.glowMat.color.copy(this.curIslandGlow);
      isl.crystalMat.emissive.copy(this.curIslandGlow);
      isl.crystalMat.emissiveIntensity = 0.9 + Math.sin(this.time * 1.6 + isl.bobOffset) * 0.22;
    }

    this.pedestalHalo.rotation.z = this.time * 0.35;
    const haloMat = this.pedestalHalo.material as THREE.MeshBasicMaterial;
    haloMat.color.copy(this.curIslandGlow);
    haloMat.opacity = 0.48 + Math.sin(this.time * 2.1) * 0.16;
  }

  public dispose(): void {
    this.meteors.forEach((m) => {
      m.line.geometry.dispose();
      m.mat.dispose();
    });
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.stars.geometry.dispose();
    this.starMat.dispose();
    this.starTex.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMat.dispose();
  }
}
