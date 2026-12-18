import * as THREE from 'three';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  life: number;
  maxLife: number;
  sx: number;
  sy: number;
  sz: number;
  color: THREE.Color;
}

interface GlowOrb {
  active: boolean;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScaleX: number;
  startScaleZ: number;
  expandMult: number;
  delay: number;
  maxOpacity: number;
}

interface LightPillar {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  maxOpacity: number;
  baseScale: number;
}

interface CutBlade {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _white = new THREE.Color(0xffffff);
const _tmpColor = new THREE.Color();

export class EffectsManager {
  private readonly maxSparks = 140;
  private sparks: SparkParticle[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private sparkGeo: THREE.OctahedronGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private colorDirty = false;

  private glowTex: THREE.CanvasTexture;
  private orbs: GlowOrb[] = [];
  private orbGroup = new THREE.Group();

  private rings: ShockRing[] = [];
  private ringGroup = new THREE.Group();
  private ringGeo: THREE.PlaneGeometry;
  private ringTex: THREE.CanvasTexture;

  private pillars: LightPillar[] = [];
  private pillarGroup = new THREE.Group();
  private pillarGeo: THREE.CylinderGeometry;

  private blades: CutBlade[] = [];
  private bladeGroup = new THREE.Group();
  private bladeGeo: THREE.BoxGeometry;

  private motes: THREE.Points;
  private motePositions: Float32Array;
  private moteMat: THREE.PointsMaterial;

  constructor(scene: THREE.Scene) {
    this.glowTex = this.createSoftGlowTexture();
    this.ringTex = this.createNeonFrameTexture();

    // 1. Pre-allocated spark particle pool
    this.sparkGeo = new THREE.OctahedronGeometry(0.088, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, this.maxSparks);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;

    for (let i = 0; i < this.maxSparks; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        life: 0,
        maxLife: 1,
        sx: 1,
        sy: 1,
        sz: 1,
        color: new THREE.Color(0x22d3ee),
      });
      _mat4.makeTranslation(0, -999, 0);
      this.sparkMesh.setMatrixAt(i, _mat4);
      this.sparkMesh.setColorAt(i, this.sparks[i].color);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    scene.add(this.sparkMesh);

    // 2. Pre-allocated billboard glow orb pool (ZERO mid-game allocations!)
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.orbGroup.add(sprite);
      this.orbs.push({
        active: false,
        sprite,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.5,
      });
    }
    scene.add(this.orbGroup);

    // 3. Pre-allocated glowing shockwave ring pool
    this.ringGeo = new THREE.PlaneGeometry(1, 1);
    this.ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.ringGroup.add(mesh);
      this.rings.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.5,
        startScaleX: 1,
        startScaleZ: 1,
        expandMult: 1,
        delay: 0,
        maxOpacity: 0.9,
      });
    }
    scene.add(this.ringGroup);

    // 4. Pre-allocated vertical light pillar pool
    this.pillarGeo = new THREE.CylinderGeometry(0.55, 0.72, 12, 16, 1, true);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0x67e8f9) },
          uOpacity: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float fade = (1.0 - vUv.y) * smoothstep(0.0, 0.14, vUv.y);
            gl_FragColor = vec4(uColor, fade * uOpacity);
          }
        `,
      });
      const mesh = new THREE.Mesh(this.pillarGeo, mat);
      mesh.visible = false;
      this.pillarGroup.add(mesh);
      this.pillars.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.6,
        maxOpacity: 0.4,
        baseScale: 1,
      });
    }
    scene.add(this.pillarGroup);

    // 5. Pre-allocated laser cut blade pool
    this.bladeGeo = new THREE.BoxGeometry(1, 0.08, 1);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.bladeGeo, mat);
      mesh.visible = false;
      this.bladeGroup.add(mesh);
      this.blades.push({ active: false, mesh, mat, life: 0, maxLife: 0.28 });
    }
    scene.add(this.bladeGroup);

    // 6. Floating luminous sky bokeh motes
    const moteCount = 46;
    this.motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      this.motePositions[i * 3] = THREE.MathUtils.randFloat(-12, 12);
      this.motePositions[i * 3 + 1] = THREE.MathUtils.randFloat(-5, 22);
      this.motePositions[i * 3 + 2] = THREE.MathUtils.randFloat(-12, 12);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePositions, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0xa5f3fc,
      size: 0.44,
      map: this.glowTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    scene.add(this.motes);
  }

  private createSoftGlowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(220,248,255,0.82)');
    g.addColorStop(0.55, 'rgba(139,92,246,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createNeonFrameTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(255,255,255,0.36)';
    ctx.lineWidth = 18;
    ctx.strokeRect(16, 16, 160, 160);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, 160, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, 160, 160);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sx: number,
    sy: number,
    sz: number,
    maxLife: number,
    color: THREE.Color,
  ): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const slot = this.sparks[i];
      if (slot.active) continue;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.vrx = THREE.MathUtils.randFloat(-10, 10);
      slot.vry = THREE.MathUtils.randFloat(-10, 10);
      slot.life = 0;
      slot.maxLife = maxLife;
      slot.sx = sx;
      slot.sy = sy;
      slot.sz = sz;
      slot.color.copy(color);
      this.sparkMesh.setColorAt(i, slot.color);
      this.colorDirty = true;
      return;
    }
  }

  private spawnGlowOrb(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    maxLife: number,
    color: THREE.Color,
  ): void {
    for (let i = 0; i < this.orbs.length; i++) {
      const o = this.orbs[i];
      if (o.active) continue;
      o.active = true;
      o.sprite.position.set(x, y, z);
      o.sprite.scale.set(size, size, 1);
      o.sprite.visible = true;
      o.mat.color.copy(color);
      o.mat.opacity = 0.88;
      o.vx = vx;
      o.vy = vy;
      o.vz = vz;
      o.life = 0;
      o.maxLife = maxLife;
      o.startScale = size;
      return;
    }
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    color: THREE.Color,
    delay: number,
    expandMult: number,
    maxOpacity: number,
    maxLife: number,
  ): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.active) continue;
      r.active = true;
      r.mesh.position.set(x, y, z);
      r.mesh.scale.set(width * 1.14, 1, depth * 1.14);
      r.mesh.visible = delay <= 0;
      r.mat.color.copy(color);
      r.mat.opacity = delay <= 0 ? maxOpacity : 0;
      r.life = 0;
      r.maxLife = maxLife;
      r.startScaleX = width * 1.14;
      r.startScaleZ = depth * 1.14;
      r.expandMult = expandMult;
      r.delay = delay;
      r.maxOpacity = maxOpacity;
      return;
    }
  }

  public emitDropRipple(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    color: THREE.Color,
    tier: 'normal' | 'good' | 'great',
  ): void {
    const opacity = tier === 'great' ? 0.7 : tier === 'good' ? 0.45 : 0.28;
    const expand = tier === 'great' ? 0.55 : 0.34;
    this.spawnRing(x, y, z, width, depth, color, 0, expand, opacity, 0.36);
  }

  public emitCutSparks(
    x: number,
    y: number,
    z: number,
    axis: 'x' | 'z',
    span: number,
    color: THREE.Color,
  ): void {
    _tmpColor.copy(color).lerp(_white, 0.62);

    // Pooled laser cut blade flash
    for (let i = 0; i < this.blades.length; i++) {
      const b = this.blades[i];
      if (b.active) continue;
      b.active = true;
      b.life = 0;
      b.maxLife = 0.26;
      b.mat.color.copy(_tmpColor);
      b.mat.opacity = 0.92;
      b.mesh.position.set(x, y + 0.08, z);
      if (axis === 'x') {
        b.mesh.scale.set(0.08, 1.4, span + 0.22);
      } else {
        b.mesh.scale.set(span + 0.22, 1.4, 0.08);
      }
      b.mesh.visible = true;
      break;
    }

    const count = 16;
    for (let i = 0; i < count; i++) {
      const along = THREE.MathUtils.randFloat(-span * 0.48, span * 0.48);
      const px = axis === 'z' ? x + along : x;
      const pz = axis === 'x' ? z + along : z;
      const spread = THREE.MathUtils.randFloat(0.9, 3.2);
      const vx =
        axis === 'x'
          ? THREE.MathUtils.randFloat(-spread, spread)
          : THREE.MathUtils.randFloat(-0.65, 0.65);
      const vz =
        axis === 'z'
          ? THREE.MathUtils.randFloat(-spread, spread)
          : THREE.MathUtils.randFloat(-0.65, 0.65);
      this.spawnSpark(
        px,
        y,
        pz,
        vx,
        THREE.MathUtils.randFloat(1.7, 4.4),
        vz,
        THREE.MathUtils.randFloat(0.7, 1.35),
        THREE.MathUtils.randFloat(1.1, 2.0),
        THREE.MathUtils.randFloat(0.7, 1.35),
        THREE.MathUtils.randFloat(0.4, 0.74),
        i % 2 === 0 ? _tmpColor : color,
      );
    }
  }

  public emitPerfectBurst(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    color: THREE.Color,
    combo: number,
  ): void {
    _tmpColor.copy(color).lerp(_white, 0.65);

    this.spawnRing(x, y + 0.02, z, width, depth, _tmpColor, 0, 0.88, 0.94, 0.54);
    this.spawnRing(x, y + 0.04, z, width, depth, color, 0.07, 1.24, 0.68, 0.66);
    if (combo >= 3) {
      this.spawnRing(x, y + 0.06, z, width, depth, _tmpColor, 0.14, 1.62, 0.52, 0.78);
    }

    const sparkCount = Math.min(36, 22 + combo * 3);
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i / sparkCount) * Math.PI * 2 + THREE.MathUtils.randFloat(-0.08, 0.08);
      const speed = THREE.MathUtils.randFloat(2.2, 5.4);
      this.spawnSpark(
        x + Math.cos(angle) * width * 0.52,
        y,
        z + Math.sin(angle) * depth * 0.52,
        Math.cos(angle) * speed,
        THREE.MathUtils.randFloat(1.5, 4.8),
        Math.sin(angle) * speed,
        THREE.MathUtils.randFloat(0.75, 1.45),
        THREE.MathUtils.randFloat(1.15, 2.3),
        THREE.MathUtils.randFloat(0.75, 1.45),
        THREE.MathUtils.randFloat(0.48, 0.86),
        i % 3 === 0 ? _white : i % 2 === 0 ? _tmpColor : color,
      );
    }

    const orbCount = Math.min(8, 5 + Math.floor(combo * 0.7));
    for (let i = 0; i < orbCount; i++) {
      const a = (i / orbCount) * Math.PI * 2 + Math.random() * 0.4;
      const r = THREE.MathUtils.randFloat(0.3, Math.max(width, depth) * 0.52);
      this.spawnGlowOrb(
        x + Math.cos(a) * r,
        y + 0.08,
        z + Math.sin(a) * r,
        Math.cos(a) * THREE.MathUtils.randFloat(0.4, 1.2),
        THREE.MathUtils.randFloat(1.6, 3.4),
        Math.sin(a) * THREE.MathUtils.randFloat(0.4, 1.2),
        THREE.MathUtils.randFloat(0.46, 0.86),
        THREE.MathUtils.randFloat(0.5, 0.92),
        i % 2 === 0 ? _tmpColor : color,
      );
    }

    if (combo >= 2) {
      for (let i = 0; i < this.pillars.length; i++) {
        const pl = this.pillars[i];
        if (pl.active) continue;
        pl.active = true;
        pl.life = 0;
        pl.maxLife = 0.58;
        pl.maxOpacity = Math.min(0.5, 0.24 + combo * 0.055);
        pl.baseScale = Math.max(width, depth) * 0.72;
        pl.mat.uniforms.uColor.value.copy(_tmpColor);
        pl.mat.uniforms.uOpacity.value = pl.maxOpacity;
        pl.mesh.position.set(x, y + 5.8, z);
        pl.mesh.scale.set(pl.baseScale, 1, pl.baseScale);
        pl.mesh.visible = true;
        break;
      }
    }
  }

  public emitWelcomePulse(x: number, y: number, z: number, size: number, color: THREE.Color): void {
    _tmpColor.copy(color).lerp(_white, 0.5);
    this.spawnRing(x, y, z, size, size, _tmpColor, 0, 0.85, 0.82, 0.55);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.spawnGlowOrb(
        x + Math.cos(a) * size * 0.52,
        y,
        z + Math.sin(a) * size * 0.52,
        Math.cos(a) * 1.0,
        THREE.MathUtils.randFloat(0.9, 2.0),
        Math.sin(a) * 1.0,
        0.46,
        0.6,
        _tmpColor,
      );
    }
  }

  public emitMissShatter(x: number, y: number, z: number, color: THREE.Color): void {
    for (let i = 0; i < 20; i++) {
      this.spawnSpark(
        x + THREE.MathUtils.randFloat(-0.6, 0.6),
        y + THREE.MathUtils.randFloat(-0.2, 0.2),
        z + THREE.MathUtils.randFloat(-0.6, 0.6),
        THREE.MathUtils.randFloat(-2.5, 2.5),
        THREE.MathUtils.randFloat(0.5, 3.4),
        THREE.MathUtils.randFloat(-2.5, 2.5),
        THREE.MathUtils.randFloat(0.8, 1.4),
        THREE.MathUtils.randFloat(0.8, 1.7),
        THREE.MathUtils.randFloat(0.8, 1.4),
        THREE.MathUtils.randFloat(0.5, 0.95),
        i % 2 === 0 ? color : _white,
      );
    }
  }

  public clear(): void {
    for (let i = 0; i < this.sparks.length; i++) {
      if (this.sparks[i].active) {
        this.sparks[i].active = false;
        _mat4.makeTranslation(0, -999, 0);
        this.sparkMesh.setMatrixAt(i, _mat4);
      }
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.orbs.length; i++) {
      this.orbs[i].active = false;
      this.orbs[i].sprite.visible = false;
    }
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].active = false;
      this.rings[i].mesh.visible = false;
    }
    for (let i = 0; i < this.pillars.length; i++) {
      this.pillars[i].active = false;
      this.pillars[i].mesh.visible = false;
    }
    for (let i = 0; i < this.blades.length; i++) {
      this.blades[i].active = false;
      this.blades[i].mesh.visible = false;
    }
  }

  public update(dt: number, towerY: number): void {
    const safeDt = Math.min(dt, 0.033);
    let dirty = false;

    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      dirty = true;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeTranslation(0, -999, 0);
        this.sparkMesh.setMatrixAt(i, _mat4);
        continue;
      }
      const drag = Math.exp(-1.9 * safeDt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy -= 10.5 * safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;
      p.rx += p.vrx * safeDt;
      p.ry += p.vry * safeDt;

      const t = 1 - p.life / p.maxLife;
      const ease = t * t;
      _pos.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.set(p.sx * ease, p.sy * ease, p.sz * ease);
      _mat4.compose(_pos, _quat, _scale);
      this.sparkMesh.setMatrixAt(i, _mat4);
    }

    if (dirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.colorDirty && this.sparkMesh.instanceColor) {
      this.sparkMesh.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }

    for (let i = 0; i < this.orbs.length; i++) {
      const o = this.orbs[i];
      if (!o.active) continue;
      o.life += safeDt;
      if (o.life >= o.maxLife) {
        o.active = false;
        o.sprite.visible = false;
        continue;
      }
      const p = o.life / o.maxLife;
      o.sprite.position.x += o.vx * safeDt;
      o.sprite.position.y += o.vy * safeDt;
      o.sprite.position.z += o.vz * safeDt;
      o.vy *= Math.exp(-1.4 * safeDt);
      const sc = o.startScale * (1 + p * 0.5);
      o.sprite.scale.set(sc, sc, 1);
      o.mat.opacity = Math.pow(1 - p, 1.8) * 0.88;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life += safeDt;
      if (r.life < r.delay) continue;
      r.mesh.visible = true;
      const activeLife = r.life - r.delay;
      if (activeLife >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = activeLife / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      const expand = 1 + eased * r.expandMult;
      r.mesh.scale.set(r.startScaleX * expand, 1, r.startScaleZ * expand);
      r.mat.opacity = (1 - eased) * r.maxOpacity;
    }

    for (let i = 0; i < this.pillars.length; i++) {
      const pl = this.pillars[i];
      if (!pl.active) continue;
      pl.life += safeDt;
      if (pl.life >= pl.maxLife) {
        pl.active = false;
        pl.mesh.visible = false;
        continue;
      }
      const p = pl.life / pl.maxLife;
      pl.mat.uniforms.uOpacity.value = Math.sin((1 - p) * Math.PI * 0.5) * pl.maxOpacity;
      const s = pl.baseScale * (1 + p * 0.35);
      pl.mesh.scale.set(s, 1, s);
    }

    for (let i = 0; i < this.blades.length; i++) {
      const b = this.blades[i];
      if (!b.active) continue;
      b.life += safeDt;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const p = b.life / b.maxLife;
      b.mat.opacity = (1 - p) * 0.92;
      b.mesh.scale.y = 1.4 * (1 - p * 0.7);
    }

    const minY = towerY - 5;
    const maxY = towerY + 20;
    for (let i = 0; i < this.motePositions.length / 3; i++) {
      let y = this.motePositions[i * 3 + 1] + safeDt * (0.5 + (i % 5) * 0.14);
      if (y > maxY || y < minY - 4) {
        y = minY + Math.random() * 4;
        this.motePositions[i * 3] = THREE.MathUtils.randFloat(-12, 12);
        this.motePositions[i * 3 + 2] = THREE.MathUtils.randFloat(-12, 12);
      }
      this.motePositions[i * 3 + 1] = y;
    }
    (this.motes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.orbs.forEach((o) => o.mat.dispose());
    this.rings.forEach((r) => r.mat.dispose());
    this.pillars.forEach((p) => p.mat.dispose());
    this.blades.forEach((b) => b.mat.dispose());
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.glowTex.dispose();
    this.ringTex.dispose();
    this.ringGeo.dispose();
    this.pillarGeo.dispose();
    this.bladeGeo.dispose();
    this.motes.geometry.dispose();
    this.moteMat.dispose();
  }
}
