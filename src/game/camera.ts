import * as THREE from 'three';

export type CameraMode = 'menu' | 'playing' | 'paused' | 'gameover';

export class CinematicCamera {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'menu';
  private baseFov = 42;
  private fovPunch = 0;
  private targetHeight = 0;
  private towerHeight = 0;
  private shakeIntensity = 0;
  private shakePhase = 0;
  private orbitTime = 0;
  private tiltOffset = 0;

  private readonly currentPos = new THREE.Vector3(7.4, 7.6, 7.4);
  private readonly targetPos = new THREE.Vector3(7.4, 7.6, 7.4);
  private readonly currentLook = new THREE.Vector3(0, 0.2, 0);
  private readonly targetLook = new THREE.Vector3(0, 0.2, 0);

  constructor(aspect: number) {
    this.baseFov = aspect < 0.72 ? 48 : aspect < 1 ? 44 : 40;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.1, 220);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public setAspect(width: number, height: number): void {
    const aspect = Math.max(0.35, width / Math.max(1, height));
    this.camera.aspect = aspect;
    this.baseFov = aspect < 0.72 ? 48 : aspect < 1 ? 44 : 40;
    this.camera.fov = this.baseFov + this.fovPunch;
    this.camera.updateProjectionMatrix();
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public setTowerHeight(y: number): void {
    this.towerHeight = Math.max(0, y);
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(0.42, Math.max(this.shakeIntensity, amount));
  }

  public addZoomPunch(amount: number): void {
    this.fovPunch = Math.min(4.8, Math.max(this.fovPunch, amount));
  }

  public setMotionSway(norm: number): void {
    this.tiltOffset = norm * 0.18;
  }

  public reset(snap = false): void {
    this.towerHeight = 0;
    this.targetHeight = 0;
    this.shakeIntensity = 0;
    this.fovPunch = 0;
    this.tiltOffset = 0;
    if (snap) {
      const baseDist = this.camera.aspect < 0.72 ? 10.8 : 9.6;
      this.currentPos.set(baseDist * 0.72, 6.2, baseDist * 0.72);
      this.targetPos.copy(this.currentPos);
      this.currentLook.set(0, 0.35, 0);
      this.targetLook.copy(this.currentLook);
      this.camera.position.copy(this.currentPos);
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
    }
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.orbitTime += safeDt;

    if (this.mode === 'menu') {
      const angle = Math.PI * 0.25 + Math.sin(this.orbitTime * 0.3) * 0.34;
      const dist = this.camera.aspect < 0.72 ? 11.4 : 10.2;
      this.targetPos.set(
        Math.cos(angle) * dist,
        this.towerHeight + 5.6 + Math.sin(this.orbitTime * 0.38) * 0.26,
        Math.sin(angle) * dist,
      );
      this.targetLook.set(0, this.towerHeight * 0.5 + 0.5, 0);
    } else if (this.mode === 'gameover') {
      const pullDist = Math.min(28, 10.6 + this.towerHeight * 0.44);
      const angle = Math.PI * 0.25 + Math.sin(this.orbitTime * 0.24) * 0.24;
      this.targetPos.set(
        Math.cos(angle) * pullDist,
        this.towerHeight * 0.62 + 6.4 + this.towerHeight * 0.24,
        Math.sin(angle) * pullDist,
      );
      this.targetLook.set(0, this.towerHeight * 0.48, 0);
    } else {
      this.targetHeight = this.towerHeight;
      const baseDist = this.camera.aspect < 0.72 ? 10.8 : 9.6;
      const dist = Math.min(13.8, baseDist + Math.min(this.towerHeight, 22) * 0.075);
      const elevation = 5.4 + Math.min(this.towerHeight, 24) * 0.04;

      this.targetPos.set(
        dist * 0.72 + this.tiltOffset,
        this.targetHeight + elevation,
        dist * 0.72 - this.tiltOffset * 0.6,
      );
      this.targetLook.set(0, this.targetHeight + 0.35, 0);
    }

    const damping = this.mode === 'gameover' ? 2.5 : this.mode === 'menu' ? 2.2 : 5.4;
    this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this.targetPos.x, damping, safeDt);
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this.targetPos.y, damping, safeDt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this.targetPos.z, damping, safeDt);

    this.currentLook.x = THREE.MathUtils.damp(
      this.currentLook.x,
      this.targetLook.x,
      damping + 0.8,
      safeDt,
    );
    this.currentLook.y = THREE.MathUtils.damp(
      this.currentLook.y,
      this.targetLook.y,
      damping + 0.8,
      safeDt,
    );
    this.currentLook.z = THREE.MathUtils.damp(
      this.currentLook.z,
      this.targetLook.z,
      damping + 0.8,
      safeDt,
    );

    // Elastic FOV zoom punch on Perfect drops
    if (this.fovPunch > 0.01) {
      this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 8.5, safeDt);
      this.camera.fov = this.baseFov + this.fovPunch;
      this.camera.updateProjectionMatrix();
    } else if (this.fovPunch !== 0) {
      this.fovPunch = 0;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle micro shake decay
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.002) {
      this.shakePhase += safeDt * 52;
      sx = Math.sin(this.shakePhase * 1.13) * this.shakeIntensity;
      sy = Math.cos(this.shakePhase * 1.71) * this.shakeIntensity * 0.85;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 11, safeDt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }
}
