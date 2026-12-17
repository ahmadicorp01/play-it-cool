import * as THREE from 'three';

export type ComicPopupTone = 'good' | 'warn' | 'alert' | 'gold';

interface ComicPopupParticle {
  sprite: THREE.Sprite;
  age: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
}

interface SweatDropSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  duration: number;
}

interface SparkleCluster {
  id: string;
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  startIndex: number;
  count: number;
  active: boolean;
}

interface ConfettiSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  age: number;
  duration: number;
  color: THREE.Color;
}

const MAX_SWEAT_DROPS = 16;
const MAX_SPARKLES = 36;
const SPARKLES_PER_CLUSTER = 6;
const MAX_CONFETTI = 64;
const CONFETTI_PALETTE = [0xffd84d, 0xfff3b0, 0xff7c5c, 0x5de696, 0xffe478];

function createComicTextTexture(text: string, tone: ComicPopupTone): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const styles: Record<ComicPopupTone, { bg: string; border: string; fg: string }> = {
      good: { bg: '#eefae9', border: '#54a45e', fg: '#23592b' },
      warn: { bg: '#fff3e2', border: '#e38834', fg: '#80380e' },
      alert: { bg: '#ffecec', border: '#df4646', fg: '#8c1b1b' },
      gold: { bg: '#fff9e6', border: '#d9a438', fg: '#6b4512' },
    };
    const s = styles[tone];

    ctx.save();
    ctx.shadowColor = 'rgba(74, 50, 29, 0.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;

    const x = 18;
    const y = 18;
    const w = 476;
    const h = 88;
    const r = 42;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = s.bg;
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 7;
    ctx.strokeStyle = s.border;
    ctx.stroke();

    ctx.fillStyle = s.fg;
    ctx.font = '900 42px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 63, w - 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Zero-allocation Visual "Juice" & Feedback Manager:
 * - Floating 3D comic text/emoji popups (-15% Santai!, +25% Curiga!, JACKPOT!)
 * - InstancedMesh 3D sweat drops bursting from Budi when Suspicion > 65% (1 DC, 0 per-frame allocs)
 * - Bouncing 3D "!" alert icon above detecting WO guards
 * - Single InstancedMesh orbiting sparkles around Zuppa Soup VIP & Name Tag Panitia (1 DC!)
 * - Pulsing crimson comic screen vignette when Suspicion > 75% (dirty-checked DOM)
 */
export class VFXManager {
  private readonly scene: THREE.Scene;
  private readonly popups: ComicPopupParticle[] = [];
  private readonly sparkles: SparkleCluster[] = [];
  private readonly dummy = new THREE.Object3D();

  // Pooled 1-DC InstancedMesh for sweat drops
  private readonly sweatSlots: SweatDropSlot[] = [];
  private readonly sweatInst: THREE.InstancedMesh;
  private sweatSpawnAccum = 0;

  // Pooled 1-DC InstancedMesh for all hero pickup sparkles
  private readonly sparkleInst: THREE.InstancedMesh;
  private sparkleAllocated = 0;

  // Pooled 1-DC InstancedMesh for Golden Confetti Task Completion Bursts!
  private readonly confettiSlots: ConfettiSlot[] = [];
  private readonly confettiInst: THREE.InstancedMesh;

  private readonly woAlertSprite: THREE.Sprite;
  private vignetteEl: HTMLDivElement | null = null;
  private lastVignetteOpacity = '';

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Pooled Sweat Drops InstancedMesh
    const sweatGeo = new THREE.SphereGeometry(0.036, 8, 6);
    const sweatMat = new THREE.MeshStandardMaterial({
      color: 0x67d5ff,
      emissive: 0x2da8e8,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    });
    this.sweatInst = new THREE.InstancedMesh(sweatGeo, sweatMat, MAX_SWEAT_DROPS);
    this.sweatInst.frustumCulled = false;
    this.sweatInst.castShadow = false;
    this.sweatInst.receiveShadow = false;
    this.sweatInst.count = 0;
    this.scene.add(this.sweatInst);

    for (let i = 0; i < MAX_SWEAT_DROPS; i++) {
      this.sweatSlots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        duration: 0.6,
      });
    }

    // 2. Pooled Pickup Sparkles InstancedMesh
    const sparkleGeo = new THREE.OctahedronGeometry(0.065, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sparkleInst = new THREE.InstancedMesh(sparkleGeo, sparkleMat, MAX_SPARKLES);
    this.sparkleInst.frustumCulled = false;
    this.sparkleInst.castShadow = false;
    this.sparkleInst.receiveShadow = false;
    this.sparkleInst.count = 0;
    this.scene.add(this.sparkleInst);

    // 2b. Pooled Golden Confetti Burst InstancedMesh (1 DC!)
    const confGeo = new THREE.PlaneGeometry(0.11, 0.065);
    const confMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.confettiInst = new THREE.InstancedMesh(confGeo, confMat, MAX_CONFETTI);
    this.confettiInst.frustumCulled = false;
    this.confettiInst.castShadow = false;
    this.confettiInst.receiveShadow = false;
    this.confettiInst.count = 0;
    this.scene.add(this.confettiInst);

    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiSlots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        age: 0,
        duration: 1.4,
        color: new THREE.Color(CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]),
      });
    }

    // 3. Reusable crisp 3D "!" alert icon above detecting WO guards
    const alertTex = createComicTextTexture('❗', 'alert');
    const alertMat = new THREE.SpriteMaterial({
      map: alertTex,
      transparent: true,
      depthTest: false,
    });
    this.woAlertSprite = new THREE.Sprite(alertMat);
    this.woAlertSprite.scale.set(0.9, 0.36, 1);
    this.woAlertSprite.renderOrder = 60;
    this.woAlertSprite.visible = false;
    this.scene.add(this.woAlertSprite);

    this.mountVignette();
  }

  /**
   * Pops a crisp burst of fluttering golden confetti particles (e.g. on task completion!).
   */
  public spawnConfettiBurst(worldPos: THREE.Vector3, count = 24): void {
    let spawned = 0;
    for (let i = 0; i < MAX_CONFETTI && spawned < count; i++) {
      const s = this.confettiSlots[i];
      if (s.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.1 + Math.random() * 2.1;
      s.active = true;
      s.x = worldPos.x + (Math.random() - 0.5) * 0.35;
      s.y = worldPos.y + 1.25 + Math.random() * 0.3;
      s.z = worldPos.z + (Math.random() - 0.5) * 0.35;
      s.vx = Math.cos(angle) * speed;
      s.vy = 2.4 + Math.random() * 2.1;
      s.vz = Math.sin(angle) * speed;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 11;
      s.vry = (Math.random() - 0.5) * 11;
      s.age = 0;
      s.duration = 1.15 + Math.random() * 0.55;
      s.color.setHex(CONFETTI_PALETTE[(spawned + Math.floor(Math.random() * 3)) % CONFETTI_PALETTE.length]);
      spawned++;
    }
  }

  public spawnComicPopup(text: string, tone: ComicPopupTone, worldPos: THREE.Vector3): void {
    const tex = createComicTextTexture(text, tone);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 58;
    sprite.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.3,
      worldPos.y + 1.85,
      worldPos.z,
    );
    sprite.scale.set(0.01, 0.01, 1);
    this.scene.add(sprite);

    this.popups.push({
      sprite,
      age: 0,
      duration: 1.55,
      baseScaleX: 1.55,
      baseScaleY: 0.4,
    });
  }

  public registerSparkle(id: string, pos: THREE.Vector3, colorHex: number): void {
    if (this.sparkleAllocated + SPARKLES_PER_CLUSTER > MAX_SPARKLES) return;
    const startIndex = this.sparkleAllocated;
    const color = new THREE.Color(colorHex);
    for (let i = 0; i < SPARKLES_PER_CLUSTER; i++) {
      this.sparkleInst.setColorAt(startIndex + i, color);
    }
    this.sparkleAllocated += SPARKLES_PER_CLUSTER;
    this.sparkleInst.count = this.sparkleAllocated;
    if (this.sparkleInst.instanceColor) {
      this.sparkleInst.instanceColor.needsUpdate = true;
    }

    this.sparkles.push({
      id,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      color,
      startIndex,
      count: SPARKLES_PER_CLUSTER,
      active: true,
    });
  }

  public setSparkleActive(id: string, active: boolean): void {
    for (let i = 0; i < this.sparkles.length; i++) {
      const s = this.sparkles[i];
      if (s.id === id) {
        s.active = active;
        if (!active) {
          this.dummy.position.set(0, -50, 0);
          this.dummy.scale.setScalar(0.0001);
          this.dummy.updateMatrix();
          for (let k = 0; k < s.count; k++) {
            this.sparkleInst.setMatrixAt(s.startIndex + k, this.dummy.matrix);
          }
          this.sparkleInst.instanceMatrix.needsUpdate = true;
        }
        break;
      }
    }
  }

  public resetAllSparkles(): void {
    for (let i = 0; i < this.sparkles.length; i++) {
      this.sparkles[i].active = true;
    }
    for (let i = 0; i < MAX_SWEAT_DROPS; i++) {
      this.sweatSlots[i].active = false;
    }
    this.sweatInst.count = 0;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiSlots[i].active = false;
    }
    this.confettiInst.count = 0;
    this.woAlertSprite.visible = false;
    this.setVignetteOpacity('0');
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    suspicion: number,
    detectingWoPos: THREE.Vector3 | null,
    hidePlayerSweat = false,
  ): void {
    // 1. Animate floating 3D comic text popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      if (p.age >= p.duration) {
        this.scene.remove(p.sprite);
        p.sprite.material.map?.dispose();
        p.sprite.material.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      p.sprite.position.y += dt * 0.72;
      const pop = Math.min(1, p.age / 0.14);
      const bounce = 1 + 1.15 * Math.pow(pop - 1, 3) + 0.25 * Math.pow(pop - 1, 2);
      const s = Math.max(0.01, bounce);
      p.sprite.scale.set(p.baseScaleX * s, p.baseScaleY * s, 1);
      const rem = p.duration - p.age;
      p.sprite.material.opacity = rem < 0.35 ? Math.max(0, rem / 0.35) : 1;
    }

    // 2. Pooled 3D sweat drops bursting from Budi when Suspicion > 65% (hidden in FPS to avoid eye-clip)
    if (!hidePlayerSweat && suspicion > 65 && suspicion < 100) {
      this.sweatSpawnAccum += dt;
      const spawnRate = suspicion > 85 ? 0.14 : 0.26;
      if (this.sweatSpawnAccum >= spawnRate) {
        this.sweatSpawnAccum = 0;
        for (let i = 0; i < MAX_SWEAT_DROPS; i++) {
          const slot = this.sweatSlots[i];
          if (!slot.active) {
            const angle = Math.random() * Math.PI * 2;
            slot.active = true;
            slot.x = playerPos.x + Math.cos(angle) * 0.28;
            slot.y = playerPos.y + 1.48;
            slot.z = playerPos.z + Math.sin(angle) * 0.28;
            slot.vx = Math.cos(angle) * (0.9 + Math.random() * 0.5);
            slot.vy = 1.55 + Math.random() * 0.65;
            slot.vz = Math.sin(angle) * (0.9 + Math.random() * 0.5);
            slot.age = 0;
            slot.duration = 0.62;
            break;
          }
        }
      }
    }

    let activeSweatCount = 0;
    for (let i = 0; i < MAX_SWEAT_DROPS; i++) {
      const d = this.sweatSlots[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.duration) {
        d.active = false;
        continue;
      }
      d.vy -= 5.8 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const shrink = 1 - d.age / d.duration;

      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(0.85 * shrink, 1.35 * shrink, 0.85 * shrink);
      this.dummy.updateMatrix();
      this.sweatInst.setMatrixAt(activeSweatCount, this.dummy.matrix);
      activeSweatCount++;
    }
    this.sweatInst.count = activeSweatCount;
    if (activeSweatCount > 0) {
      this.sweatInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Bouncing "!" alert icon above detecting WO guard
    if (detectingWoPos) {
      this.woAlertSprite.visible = true;
      const hop = Math.abs(Math.sin(elapsed * 9.5)) * 0.18;
      this.woAlertSprite.position.set(
        detectingWoPos.x,
        detectingWoPos.y + 2.02 + hop,
        detectingWoPos.z,
      );
    } else if (this.woAlertSprite.visible) {
      this.woAlertSprite.visible = false;
    }

    // 4. Twinkling sparkles orbiting Zuppa Soup VIP & Name Tag Panitia (1 InstancedMesh!)
    let anyActiveSparkle = false;
    for (let c = 0; c < this.sparkles.length; c++) {
      const cluster = this.sparkles[c];
      if (!cluster.active) continue;
      anyActiveSparkle = true;
      for (let idx = 0; idx < cluster.count; idx++) {
        const a = elapsed * 2.2 + (idx * Math.PI * 2) / cluster.count;
        const r = 0.28 + Math.sin(elapsed * 3.1 + idx) * 0.08;
        const tw = 0.5 + 0.5 * Math.sin(elapsed * 7.5 + idx * 1.4);
        this.dummy.position.set(
          cluster.x + Math.cos(a) * r,
          cluster.y + 0.18 + ((elapsed * 0.45 + idx * 0.17) % 0.65),
          cluster.z + Math.sin(a) * r,
        );
        this.dummy.rotation.set(0, elapsed * 3.0, 0);
        this.dummy.scale.setScalar(0.55 + tw * 0.65);
        this.dummy.updateMatrix();
        this.sparkleInst.setMatrixAt(cluster.startIndex + idx, this.dummy.matrix);
      }
    }
    this.sparkleInst.visible = anyActiveSparkle;
    if (anyActiveSparkle) {
      this.sparkleInst.instanceMatrix.needsUpdate = true;
    }

    // 4b. Animate fluttering Golden Confetti Burst particles (1 DC!)
    let activeConfetti = 0;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      const c = this.confettiSlots[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.duration) {
        c.active = false;
        continue;
      }
      // Air drag + gentle gravity flutter
      const drag = Math.exp(-2.2 * dt);
      c.vx *= drag;
      c.vz *= drag;
      c.vy = Math.max(-1.6, c.vy - 4.8 * dt);
      c.x += c.vx * dt;
      c.y = Math.max(0.03, c.y + c.vy * dt);
      c.z += c.vz * dt;
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;

      const fade = c.age > c.duration * 0.72 ? 1 - (c.age - c.duration * 0.72) / (c.duration * 0.28) : 1;
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(c.rx, c.ry, c.rz);
      this.dummy.scale.setScalar(Math.max(0.01, fade));
      this.dummy.updateMatrix();
      this.confettiInst.setMatrixAt(activeConfetti, this.dummy.matrix);
      this.confettiInst.setColorAt(activeConfetti, c.color);
      activeConfetti++;
    }
    this.confettiInst.count = activeConfetti;
    if (activeConfetti > 0) {
      this.confettiInst.instanceMatrix.needsUpdate = true;
      if (this.confettiInst.instanceColor) this.confettiInst.instanceColor.needsUpdate = true;
    }

    // 5. Pulsing red comic screen vignette when Suspicion > 75% (dirty-checked!)
    if (suspicion > 75) {
      const severity = Math.min(1, (suspicion - 75) / 25);
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 8.5);
      this.setVignetteOpacity((severity * pulse * 0.85).toFixed(2));
    } else {
      this.setVignetteOpacity('0');
    }
  }

  // Staff WO carry guidance arrow (golden floating 3D arrow pointing along the ground toward Pos Satpam)
  private carryArrow: THREE.Group | null = null;

  private buildCarryArrow(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'wo_carry_guide_arrow';
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc933,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.9), mat);
    shaft.position.z = -0.25;
    const headGeo = new THREE.ConeGeometry(0.48, 0.8, 4);
    headGeo.rotateX(Math.PI / 2); // cone tip -> +Z
    const head = new THREE.Mesh(headGeo, mat);
    head.scale.y = 0.2;
    head.position.z = 0.6;
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.04, 1.9),
      new THREE.MeshBasicMaterial({
        color: 0xfff0a0,
        transparent: true,
        opacity: 0.28,
        depthTest: false,
      }),
    );
    glow.position.z = 0.1;
    g.add(glow, shaft, head);
    g.traverse((o) => {
      o.renderOrder = 18;
    });
    g.visible = false;
    return g;
  }

  /**
   * Shows / updates the golden carry arrow in front of the carrying Staff WO.
   * Hidden automatically when `visible` is false (prisoner locked in or dropped).
   */
  public updateCarryArrow(
    visible: boolean,
    from: THREE.Vector3,
    target: THREE.Vector3,
    elapsed: number,
  ): void {
    if (!visible) {
      if (this.carryArrow) this.carryArrow.visible = false;
      return;
    }
    if (!this.carryArrow) {
      this.carryArrow = this.buildCarryArrow();
      this.scene.add(this.carryArrow);
    }
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const dist = 2.1;
    this.carryArrow.visible = true;
    this.carryArrow.position.set(
      from.x + nx * dist,
      0.32 + Math.sin(elapsed * 4.2) * 0.07,
      from.z + nz * dist,
    );
    this.carryArrow.rotation.y = Math.atan2(dx, dz);
    const pulse = 1 + Math.sin(elapsed * 6.0) * 0.07;
    this.carryArrow.scale.setScalar(pulse);
  }

  public dispose(): void {
    if (this.carryArrow) {
      this.scene.remove(this.carryArrow);
      this.carryArrow.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).dispose();
      });
      this.carryArrow = null;
    }
    for (const p of this.popups) {
      this.scene.remove(p.sprite);
      p.sprite.material.map?.dispose();
      p.sprite.material.dispose();
    }
    this.scene.remove(this.sweatInst);
    this.sweatInst.geometry.dispose();
    (this.sweatInst.material as THREE.Material).dispose();
    this.scene.remove(this.sparkleInst);
    this.sparkleInst.geometry.dispose();
    (this.sparkleInst.material as THREE.Material).dispose();
    this.scene.remove(this.confettiInst);
    this.confettiInst.geometry.dispose();
    (this.confettiInst.material as THREE.Material).dispose();
    this.scene.remove(this.woAlertSprite);
    if (this.vignetteEl && this.vignetteEl.parentElement) {
      this.vignetteEl.parentElement.removeChild(this.vignetteEl);
    }
    this.vignetteEl = null;
  }

  private setVignetteOpacity(op: string): void {
    if (!this.vignetteEl || this.lastVignetteOpacity === op) return;
    this.lastVignetteOpacity = op;
    this.vignetteEl.style.opacity = op;
  }

  private mountVignette(): void {
    const el = document.createElement('div');
    el.className = 'danger-vignette';
    document.body.appendChild(el);
    this.vignetteEl = el;
  }
}
