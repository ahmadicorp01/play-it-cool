import * as THREE from 'three';
import type { RectBounds } from '../types/game.types';
import type { CollisionSystem } from './CollisionSystem';

export type CameraMode = 'fps' | 'tps';

export interface CameraUpdateContext {
  dt: number;
  elapsed: number;
  targetPos: THREE.Vector3;
  velocityX: number;
  velocityZ: number;
  suspicion: number;
  isSprinting: boolean;
  isNodding: boolean;
}

/**
 * Dual Eye-Level Camera System ("Act Normal" / Roblox Mobile feel):
 * - FPS Mode (Default): Eye-level (~1.15m) with natural walking head-bob & nervous
 *   breathing sway when Suspicion > 60%.
 * - Close TPS Mode: Tight over-the-shoulder angle (~3.2m behind, ~2.1m high, slight shoulder offset)
 *   so players clearly see Budi's funny body language and NPC faces at eye level.
 */
export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'fps';

  // Camera look orientation (yaw = Math.PI looks North toward -Z Pelaminan!)
  private yaw = Math.PI;
  private pitch = -0.05;

  private readonly minPitchFps = -0.68;
  private readonly maxPitchFps = 0.72;
  private readonly minPitchTps = -0.58;
  private readonly maxPitchTps = 0.35;

  private readonly eyeHeight = 1.15;
  private readonly tpsDistance = 3.2;
  private readonly tpsHeight = 2.08;
  private readonly tpsShoulderOffset = 0.34;

  // Scratch vectors (zero per-frame allocations!)
  private readonly desiredPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly currentPos = new THREE.Vector3();

  private bobPhase = 0;
  private currentFov = 68;
  private shakeTimeRemaining = 0;
  private shakeDuration = 0.001;
  private shakeIntensity = 0;
  private punchFovOffset = 0;
  private punchTimeRemaining = 0;
  private punchDuration = 0.001;
  private bounds: RectBounds | null = null;
  private collision: CollisionSystem | null = null;
  private springArmFrac = 1.0;
  private initialized = false;

  constructor(camera: THREE.PerspectiveCamera, initialMode: CameraMode = 'fps') {
    this.camera = camera;
    this.mode = initialMode;
    this.currentFov = initialMode === 'fps' ? 68 : 58;
    this.camera.fov = this.currentFov;
    this.camera.near = 0.06;
    this.camera.far = 145;
    this.camera.updateProjectionMatrix();
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(next: CameraMode): void {
    if (this.mode === next) return;
    this.mode = next;
    // Clamp pitch cleanly for the new mode
    if (next === 'fps') {
      this.pitch = THREE.MathUtils.clamp(this.pitch, this.minPitchFps, this.maxPitchFps);
    } else {
      this.pitch = THREE.MathUtils.clamp(this.pitch, this.minPitchTps, this.maxPitchTps);
    }
  }

  public toggleMode(): CameraMode {
    this.setMode(this.mode === 'fps' ? 'tps' : 'fps');
    return this.mode;
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public setYawPitch(yaw: number, pitch = -0.05): void {
    this.yaw = yaw;
    const minP = this.mode === 'fps' ? this.minPitchFps : this.minPitchTps;
    const maxP = this.mode === 'fps' ? this.maxPitchFps : this.maxPitchTps;
    this.pitch = THREE.MathUtils.clamp(pitch, minP, maxP);
  }

  /**
   * Applies horizontal & vertical look deltas (radians) from touch-drag or desktop mouse look.
   */
  public addLookDelta(deltaYaw: number, deltaPitch: number): void {
    this.yaw += deltaYaw;
    // Keep yaw wrapped cleanly
    if (this.yaw > Math.PI * 2) this.yaw -= Math.PI * 2;
    else if (this.yaw < -Math.PI * 2) this.yaw += Math.PI * 2;

    const minP = this.mode === 'fps' ? this.minPitchFps : this.minPitchTps;
    const maxP = this.mode === 'fps' ? this.maxPitchFps : this.maxPitchTps;
    this.pitch = THREE.MathUtils.clamp(this.pitch + deltaPitch, minP, maxP);
  }

  public setWorldBounds(bounds: RectBounds): void {
    this.bounds = { ...bounds };
  }

  public setCollisionSystem(collision: CollisionSystem): void {
    this.collision = collision;
  }

  public snapTo(targetPos: THREE.Vector3, yaw = Math.PI): void {
    this.yaw = yaw;
    this.pitch = this.mode === 'fps' ? -0.04 : -0.18;
    this.bobPhase = 0;
    this.currentFov = this.mode === 'fps' ? 68 : 58;
    if (this.camera.fov !== this.currentFov) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.mode === 'fps') {
      this.currentPos.set(targetPos.x, targetPos.y + this.eyeHeight, targetPos.z);
    } else {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      this.currentPos.set(
        targetPos.x - fwdX * this.tpsDistance + rightX * this.tpsShoulderOffset,
        targetPos.y + this.tpsHeight,
        targetPos.z - fwdZ * this.tpsDistance + rightZ * this.tpsShoulderOffset,
      );
    }
    this.camera.position.copy(this.currentPos);
    this.initialized = true;
  }

  public triggerShake(intensity = 0.16, durationSeconds = 0.25): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(durationSeconds, 0.05);
    this.shakeTimeRemaining = Math.max(this.shakeTimeRemaining, durationSeconds);
  }

  /**
   * Dramatic instant FOV punch zoom (e.g. -10° on WO catch!) that smoothly eases back out.
   */
  public triggerPunchZoom(fovDelta = -10, durationSeconds = 0.42): void {
    this.punchFovOffset = fovDelta;
    this.punchDuration = Math.max(durationSeconds, 0.1);
    this.punchTimeRemaining = this.punchDuration;
  }

  public update(ctx: CameraUpdateContext): void {
    if (!this.initialized) {
      this.snapTo(ctx.targetPos, this.yaw);
    }

    const dt = Math.min(Math.max(ctx.dt, 0), 0.1);
    const speed = Math.hypot(ctx.velocityX, ctx.velocityZ);

    let activePunch = 0;
    if (this.punchTimeRemaining > 0) {
      this.punchTimeRemaining = Math.max(0, this.punchTimeRemaining - dt);
      const t = this.punchTimeRemaining / this.punchDuration;
      // Snappy ease-out curve so the punch hits immediately and glides back smoothly
      activePunch = this.punchFovOffset * t * t;
    }

    // Smooth FOV transition between FPS (68°, +5° sprint boost) and Close TPS (58°) + Punch Zoom
    const baseFov =
      this.mode === 'fps' ? (ctx.isSprinting ? 74 : 68) : ctx.isSprinting ? 63 : 58;
    const targetFov = baseFov + activePunch;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      const fovSpeed = activePunch !== 0 ? 20 : 8;
      this.currentFov = THREE.MathUtils.lerp(
        this.currentFov,
        targetFov,
        1 - Math.exp(-fovSpeed * dt),
      );
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Forward & Right basis vectors from camera yaw
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const rightX = -cosY;
    const rightZ = sinY;

    // Polite nod camera dip in FPS
    const nodPitchOffset =
      this.mode === 'fps' && ctx.isNodding ? -Math.abs(Math.sin(ctx.elapsed * 5.2)) * 0.14 : 0;

    if (this.mode === 'fps') {
      // Walking head-bob
      const speedNorm = Math.min(1.5, speed / 4.2);
      if (speedNorm > 0.05) {
        this.bobPhase += dt * (7.2 + speedNorm * 4.2);
      }
      const bobY = Math.abs(Math.sin(this.bobPhase)) * 0.052 * Math.min(1, speedNorm);
      const bobX = Math.cos(this.bobPhase) * 0.028 * Math.min(1, speedNorm);

      // Nervous breathing sway when Suspicion > 60%
      let nervousX = 0;
      let nervousY = 0;
      let nervousPitch = 0;
      if (ctx.suspicion > 60) {
        const intensity = Math.min(1, (ctx.suspicion - 60) / 40);
        nervousX = Math.sin(ctx.elapsed * 3.8) * 0.022 * intensity + Math.sin(ctx.elapsed * 19.0) * 0.005 * intensity;
        nervousY = Math.sin(ctx.elapsed * 5.2) * 0.018 * intensity;
        nervousPitch = Math.sin(ctx.elapsed * 4.6) * 0.018 * intensity;
      }

      this.desiredPos.set(
        ctx.targetPos.x + rightX * (bobX + nervousX),
        ctx.targetPos.y + this.eyeHeight + bobY + nervousY,
        ctx.targetPos.z + rightZ * (bobX + nervousX),
      );

      // Crisp near-instant eye follow for snappy FPS feel
      const alpha = 1 - Math.exp(-28 * dt);
      this.currentPos.lerp(this.desiredPos, alpha);
      this.camera.position.copy(this.currentPos);

      const effPitch = THREE.MathUtils.clamp(
        this.pitch + nervousPitch + nodPitchOffset,
        this.minPitchFps,
        this.maxPitchFps,
      );
      const cosP = Math.cos(effPitch);
      const sinP = Math.sin(effPitch);

      this.lookTarget.set(
        this.camera.position.x + sinY * cosP * 8,
        this.camera.position.y + sinP * 8,
        this.camera.position.z + cosY * cosP * 8,
      );
    } else {
      // Close Over-The-Shoulder TPS Mode (~3.2m behind, ~2.08m high, slight pitch)
      const tpsPitch = THREE.MathUtils.clamp(this.pitch, this.minPitchTps, this.maxPitchTps);
      const pitchLift = -Math.sin(tpsPitch) * 1.45;
      const horizDist = this.tpsDistance * Math.cos(tpsPitch * 0.55);

      let camX = ctx.targetPos.x - sinY * horizDist + rightX * this.tpsShoulderOffset;
      let camY = Math.max(0.75, ctx.targetPos.y + this.tpsHeight + pitchLift);
      let camZ = ctx.targetPos.z - cosY * horizDist + rightZ * this.tpsShoulderOffset;

      // Softly keep camera inside the wedding venue boundary so walls/hedges don't block view
      if (this.bounds) {
        camX = THREE.MathUtils.clamp(camX, this.bounds.minX + 0.55, this.bounds.maxX - 0.55);
        camZ = THREE.MathUtils.clamp(camZ, this.bounds.minZ + 0.55, this.bounds.maxZ - 0.55);
      }

      // Spring-Arm Raycast / AABB Wall Check from Budi's head toward desired TPS camera (+0.35m wall buffer!)
      let targetFrac = 1.0;
      if (this.collision) {
        const rayDx = camX - ctx.targetPos.x;
        const rayDz = camZ - ctx.targetPos.z;
        const rayDist = Math.hypot(rayDx, rayDz);
        if (rayDist > 0.1) {
          const hitT = this.collision.raycastWalls(ctx.targetPos.x, ctx.targetPos.z, rayDx, rayDz);
          if (hitT < 1.0) {
            const safeDist = Math.max(0.5, hitT * rayDist - 0.35);
            targetFrac = THREE.MathUtils.clamp(safeDist / rayDist, 0.18, 1.0);
          }
        }
      }

      // Snap inward quickly when hitting a wall; ease smoothly outward when clear
      const armSpeed = targetFrac < this.springArmFrac ? 26 : 9;
      this.springArmFrac = THREE.MathUtils.lerp(
        this.springArmFrac,
        targetFrac,
        1 - Math.exp(-armSpeed * dt),
      );

      const headY = ctx.targetPos.y + this.eyeHeight + 0.15;
      camX = THREE.MathUtils.lerp(ctx.targetPos.x, camX, this.springArmFrac);
      camY = THREE.MathUtils.lerp(headY, camY, Math.max(0.45, this.springArmFrac));
      camZ = THREE.MathUtils.lerp(ctx.targetPos.z, camZ, this.springArmFrac);

      this.desiredPos.set(camX, camY, camZ);
      const posAlpha = 1 - Math.exp(-(targetFrac < 0.99 ? 22 : 12) * dt);
      this.currentPos.lerp(this.desiredPos, posAlpha);
      this.camera.position.copy(this.currentPos);

      // Aim cleanly over Budi's shoulder toward eye-level ahead
      this.lookTarget.set(
        ctx.targetPos.x + sinY * 4.5 + rightX * 0.2,
        ctx.targetPos.y + 1.15 + Math.sin(tpsPitch) * 3.6,
        ctx.targetPos.z + cosY * 4.5 + rightZ * 0.2,
      );
    }

    // Apply decaying procedural shake offset if active
    if (this.shakeTimeRemaining > 0) {
      this.shakeTimeRemaining = Math.max(0, this.shakeTimeRemaining - dt);
      const decay = this.shakeTimeRemaining / this.shakeDuration;
      const mag = this.shakeIntensity * decay * decay * (this.mode === 'fps' ? 0.55 : 1.0);
      this.camera.position.x += (Math.random() * 2 - 1) * mag;
      this.camera.position.y += (Math.random() * 2 - 1) * mag * 0.7;
      if (this.shakeTimeRemaining === 0) {
        this.shakeIntensity = 0;
      }
    }

    this.camera.lookAt(this.lookTarget);
  }
}
