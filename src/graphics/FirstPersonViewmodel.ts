import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AnimationState, ItemType } from '../types/game.types';
import { createProp } from './PropFactory';
import { batchStaticGroup } from './GeometryBatcher';

export interface ViewmodelUpdateState {
  dt: number;
  elapsed: number;
  visible: boolean;
  heldItem: ItemType;
  animState: AnimationState;
  isEating: boolean;
  moveSpeedNorm: number; // 0..1.5
  suspicion: number; // 0..100
  lookDeltaYaw?: number;
  lookDeltaPitch?: number;
}

/**
 * Compact, properly-scaled stylized chibi hand + subtle Batik wrist cuff.
 * Only shown when actively holding a prop or performing a hand emote!
 */
function buildCompactChibiHand(side: -1 | 1): THREE.Group {
  const raw = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeeb78e, roughness: 0.44, metalness: 0.02 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x7e5436, roughness: 0.56, metalness: 0.03 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xefe0c4, roughness: 0.5, metalness: 0.03 });

  // Neat compact Batik wrist cuff
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.055, 12), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0, 0.088);
  raw.add(cuff);

  const cuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0045, 6, 12), trimMat);
  cuffTrim.position.set(0, 0, 0.06);
  raw.add(cuffTrim);

  // Short neat wrist stub
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.05, 6, 10), skinMat);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.set(0, 0, 0.03);
  raw.add(wrist);

  // Cute rounded vinyl chibi hand + thumb
  const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
  paw.scale.set(0.95, 0.88, 1.08);
  paw.position.set(0, 0, -0.014);
  raw.add(paw);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.022, 4, 8), skinMat);
  thumb.position.set(-side * 0.028, 0.01, -0.015);
  thumb.rotation.z = side * 0.72;
  thumb.rotation.x = -0.3;
  raw.add(thumb);

  return batchStaticGroup(raw, { castShadow: false, receiveShadow: false });
}

function buildViewmodelPhone(): THREE.Group {
  const raw = new THREE.Group();
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.068, 0.122, 0.013, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.25, metalness: 0.4 }),
  );
  const screen = new THREE.Mesh(
    new RoundedBoxGeometry(0.058, 0.104, 0.004, 1, 0.002),
    new THREE.MeshStandardMaterial({
      color: 0x77c8ff,
      emissive: 0x2b74a8,
      emissiveIntensity: 0.8,
      roughness: 0.15,
    }),
  );
  screen.position.z = 0.007;
  raw.add(body, screen);
  return batchStaticGroup(raw, { castShadow: false, receiveShadow: false });
}

function buildViewmodelFan(): THREE.Group {
  const raw = new THREE.Group();
  const bladeA = new THREE.MeshStandardMaterial({ color: 0xf2d9a2, roughness: 0.45, metalness: 0.05 });
  const bladeB = new THREE.MeshStandardMaterial({ color: 0xe3a895, roughness: 0.45, metalness: 0.05 });
  const stick = new THREE.MeshStandardMaterial({ color: 0x8a5b32, roughness: 0.52, metalness: 0.04 });

  for (let i = -3; i <= 3; i++) {
    const blade = new THREE.Mesh(
      new RoundedBoxGeometry(0.032, 0.14, 0.005, 1, 0.002),
      i % 2 === 0 ? bladeA : bladeB,
    );
    const angle = i * 0.22;
    blade.position.set(Math.sin(angle) * 0.068, Math.cos(angle) * 0.068, i * 0.001);
    blade.rotation.z = -angle;
    raw.add(blade);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.05, 8), stick);
  handle.position.y = -0.015;
  raw.add(handle);
  return batchStaticGroup(raw, { castShadow: false, receiveShadow: false });
}

function buildViewmodelSpoon(): THREE.Group {
  const raw = new THREE.Group();
  const silver = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.2, metalness: 0.82 });
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.095, 4, 6), silver);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = -0.048;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), silver);
  bowl.scale.set(0.85, 0.36, 1.32);
  bowl.position.z = -0.11;
  raw.add(stem, bowl);
  return batchStaticGroup(raw, { castShadow: false, receiveShadow: false });
}

/**
 * Clean, Compact First-Person Viewmodel:
 * - Completely HIDDEN when empty-handed (unobstructed FPS view — zero awkward floating hands!)
 * - Shows a neat, compact chibi hand + held prop at the lower corner ONLY when carrying
 *   a Food Plate, Es Sirup, Golden Zuppa Soup, or Tupperware/Kresek, or during Phone / Fan / Pose / Nod emotes!
 */
export class FirstPersonViewmodel {
  public readonly root = new THREE.Group();

  private readonly leftHandPivot = new THREE.Group();
  private readonly rightHandPivot = new THREE.Group();

  private readonly propZuppa: THREE.Group;
  private readonly propPlate: THREE.Group;
  private readonly propSirup: THREE.Group;
  private readonly propKresek: THREE.Group;
  private readonly propPhone: THREE.Group;
  private readonly propFan: THREE.Group;
  private readonly propSpoon: THREE.Group;

  private bobPhase = 0;
  private swayX = 0;
  private swayY = 0;

  constructor() {
    this.root.name = 'fps_compact_viewmodel';

    this.leftHandPivot.add(buildCompactChibiHand(-1));
    this.rightHandPivot.add(buildCompactChibiHand(1));
    this.root.add(this.leftHandPivot, this.rightHandPivot);

    this.propZuppa = createProp('zuppa_soup_bowl');
    this.propZuppa.scale.setScalar(0.36);
    this.propZuppa.position.set(-0.07, 0.015, -0.04);
    this.rightHandPivot.add(this.propZuppa);

    this.propPlate = createProp('food_plate');
    this.propPlate.scale.setScalar(0.34);
    this.propPlate.position.set(0.055, 0.02, -0.045);
    this.leftHandPivot.add(this.propPlate);

    this.propSirup = createProp('sirup_glass');
    this.propSirup.scale.setScalar(0.4);
    this.propSirup.position.set(-0.01, -0.015, -0.03);
    this.rightHandPivot.add(this.propSirup);

    this.propKresek = createProp('kresek_loot');
    this.propKresek.scale.setScalar(0.34);
    this.propKresek.position.set(0, -0.125, -0.035);
    this.rightHandPivot.add(this.propKresek);

    this.propPhone = buildViewmodelPhone();
    this.propPhone.position.set(-0.018, 0.042, -0.018);
    this.propPhone.rotation.set(-0.22, -0.32, 0.14);
    this.rightHandPivot.add(this.propPhone);

    this.propFan = buildViewmodelFan();
    this.propFan.position.set(-0.01, 0.032, -0.018);
    this.propFan.rotation.set(0.15, -0.24, 0.12);
    this.rightHandPivot.add(this.propFan);

    this.propSpoon = buildViewmodelSpoon();
    this.propSpoon.position.set(-0.01, 0.014, -0.018);
    this.rightHandPivot.add(this.propSpoon);

    this.hideAllProps();
  }

  private hideAllProps(): void {
    this.propZuppa.visible = false;
    this.propPlate.visible = false;
    this.propSirup.visible = false;
    this.propKresek.visible = false;
    this.propPhone.visible = false;
    this.propFan.visible = false;
    this.propSpoon.visible = false;
  }

  public update(state: ViewmodelUpdateState): void {
    if (!state.visible) {
      this.root.visible = false;
      return;
    }

    const isPhone = state.animState === 'phone';
    const isFan = state.animState === 'fan';
    const isPose = state.animState === 'pose';
    const isNod = state.animState === 'nod';
    const hasHeldProp =
      state.isEating ||
      state.heldItem === 'food_plate' ||
      state.heldItem === 'sirup_glass' ||
      state.heldItem === 'zuppa_soup' ||
      state.heldItem === 'kresek_loot';

    // Keep FPS view 100% clean when empty-handed and not emoting!
    if (!hasHeldProp && !isPhone && !isFan && !isPose && !isNod) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    const dt = Math.min(Math.max(state.dt, 0), 0.1);
    const t = state.elapsed;
    const blend = 1 - Math.exp(-15 * dt);

    // Subtle look-inertia sway
    const targetSwayX = THREE.MathUtils.clamp(-(state.lookDeltaYaw ?? 0) * 0.25, -0.022, 0.022);
    const targetSwayY = THREE.MathUtils.clamp(-(state.lookDeltaPitch ?? 0) * 0.2, -0.018, 0.018);
    this.swayX = THREE.MathUtils.lerp(this.swayX, targetSwayX, 1 - Math.exp(-10 * dt));
    this.swayY = THREE.MathUtils.lerp(this.swayY, targetSwayY, 1 - Math.exp(-10 * dt));

    if (state.moveSpeedNorm > 0.05) {
      this.bobPhase += dt * (6.8 + state.moveSpeedNorm * 3.6);
    }
    const walkBobY = Math.abs(Math.sin(this.bobPhase)) * 0.012 * Math.min(1, state.moveSpeedNorm);
    const walkBobX = Math.cos(this.bobPhase) * 0.009 * Math.min(1, state.moveSpeedNorm);
    const idleBreath = Math.sin(t * 2.4) * 0.004;

    const susTremor = state.suspicion > 60 ? ((state.suspicion - 60) / 40) * 0.007 : 0;
    const zuppaTremor = state.heldItem === 'zuppa_soup' ? 0.004 + susTremor * 1.2 : susTremor;
    const shakeX = zuppaTremor > 0 ? Math.sin(t * 42.0) * zuppaTremor : 0;
    const shakeY = zuppaTremor > 0 ? Math.cos(t * 37.0) * zuppaTremor * 0.8 : 0;

    this.hideAllProps();
    let showLeft = false;
    let showRight = false;

    let lx = -0.22;
    let ly = -0.2;
    let lz = -0.4;
    let lrx = 0.15;
    let lry = 0.24;
    let lrz = -0.08;

    let rx = 0.22;
    let ry = -0.19;
    let rz = -0.4;
    let rrx = 0.15;
    let rry = -0.22;
    let rrz = 0.08;

    if (isPhone) {
      showRight = true;
      this.propPhone.visible = true;
      rx = 0.18;
      ry = -0.13 + Math.sin(t * 4.2) * 0.007;
      rz = -0.38;
      rrx = 0.36;
      rry = -0.3;
      rrz = 0.1;
    } else if (isFan) {
      showRight = true;
      this.propFan.visible = true;
      const wave = Math.sin(t * 15.0);
      rx = 0.16 + wave * 0.036;
      ry = -0.15 + Math.abs(wave) * 0.012;
      rz = -0.38;
      rrx = 0.22;
      rry = -0.26 + wave * 0.38;
      rrz = 0.1 + wave * 0.32;
    } else if (state.isEating || state.heldItem === 'food_plate') {
      showLeft = true;
      showRight = true;
      this.propPlate.visible = true;
      this.propSpoon.visible = true;

      lx = -0.18;
      ly = -0.18 + idleBreath;
      lz = -0.42;
      lrx = 0.12;
      lry = 0.28;
      lrz = -0.06;

      if (state.isEating) {
        const scoop = (Math.sin(t * 6.5) + 1) * 0.5;
        rx = 0.16 - scoop * 0.11;
        ry = -0.18 + scoop * 0.1;
        rz = -0.38 + scoop * 0.07;
        rrx = 0.2 + scoop * 0.35;
        rry = -0.52 - scoop * 0.22;
        rrz = 0.22;
      } else {
        rx = 0.22;
        ry = -0.2;
        rz = -0.41;
        rrx = 0.14;
        rry = -0.35;
        rrz = 0.1;
      }
    } else if (state.heldItem === 'zuppa_soup') {
      showLeft = true;
      showRight = true;
      this.propZuppa.visible = true;
      rx = 0.12;
      ry = -0.175;
      rz = -0.42;
      rrx = 0.08;
      rry = -0.18;
      rrz = 0.06;

      lx = -0.13;
      ly = -0.18;
      lz = -0.42;
      lrx = 0.08;
      lry = 0.26;
      lrz = -0.08;
    } else if (state.heldItem === 'sirup_glass') {
      showRight = true;
      this.propSirup.visible = true;
      rx = 0.2;
      ry = -0.18 + idleBreath;
      rz = -0.41;
      rrx = 0.08;
      rry = -0.15;
      rrz = 0.04;
    } else if (state.heldItem === 'kresek_loot') {
      showRight = true;
      this.propKresek.visible = true;
      const swing = Math.sin(this.bobPhase) * 0.16 * Math.min(1, state.moveSpeedNorm);
      rx = 0.22;
      ry = -0.15;
      rz = -0.42;
      rrx = 0.08 + swing;
      rry = -0.2;
      rrz = 0.06 + swing * 0.45;
    } else if (isPose) {
      showRight = true;
      rx = 0.17;
      ry = -0.12 + Math.sin(t * 4.5) * 0.016;
      rz = -0.38;
      rrx = 0.58;
      rry = -0.28;
      rrz = -0.22;
    } else if (isNod) {
      showLeft = true;
      showRight = true;
      const nod = Math.sin(t * 5.2) * 0.02;
      lx = -0.11;
      ly = -0.2 - nod;
      lz = -0.4;
      lry = 0.5;
      rx = 0.11;
      ry = -0.2 - nod;
      rz = -0.4;
      rry = -0.5;
    }

    this.leftHandPivot.visible = showLeft;
    this.rightHandPivot.visible = showRight;

    if (showLeft) {
      this.leftHandPivot.position.x = THREE.MathUtils.lerp(
        this.leftHandPivot.position.x,
        lx + walkBobX + this.swayX + shakeX,
        blend,
      );
      this.leftHandPivot.position.y = THREE.MathUtils.lerp(
        this.leftHandPivot.position.y,
        ly + walkBobY + idleBreath + this.swayY + shakeY,
        blend,
      );
      this.leftHandPivot.position.z = THREE.MathUtils.lerp(this.leftHandPivot.position.z, lz, blend);
      this.leftHandPivot.rotation.x = THREE.MathUtils.lerp(this.leftHandPivot.rotation.x, lrx, blend);
      this.leftHandPivot.rotation.y = THREE.MathUtils.lerp(this.leftHandPivot.rotation.y, lry, blend);
      this.leftHandPivot.rotation.z = THREE.MathUtils.lerp(this.leftHandPivot.rotation.z, lrz, blend);
    }

    if (showRight) {
      this.rightHandPivot.position.x = THREE.MathUtils.lerp(
        this.rightHandPivot.position.x,
        rx - walkBobX + this.swayX + shakeX,
        blend,
      );
      this.rightHandPivot.position.y = THREE.MathUtils.lerp(
        this.rightHandPivot.position.y,
        ry + walkBobY + idleBreath + this.swayY + shakeY,
        blend,
      );
      this.rightHandPivot.position.z = THREE.MathUtils.lerp(this.rightHandPivot.position.z, rz, blend);
      this.rightHandPivot.rotation.x = THREE.MathUtils.lerp(this.rightHandPivot.rotation.x, rrx, blend);
      this.rightHandPivot.rotation.y = THREE.MathUtils.lerp(this.rightHandPivot.rotation.y, rry, blend);
      this.rightHandPivot.rotation.z = THREE.MathUtils.lerp(this.rightHandPivot.rotation.z, rrz, blend);
    }
  }
}
