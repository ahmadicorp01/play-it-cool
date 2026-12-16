import * as THREE from 'three';
import type { AnimationState, EmoteType, ItemType, Vec3 } from '../types/game.types';
import {
  CharacterAnimator,
  createCharacter,
  type CharacterRig,
} from '../graphics/CharacterFactory';
import { createProp } from '../graphics/PropFactory';
import type { CollisionSystem, CollisionResolution } from '../engine/CollisionSystem';
import {
  GridPathfinder,
  NpcNavigator,
  rotateNpcWithDeadzone,
  type SeparationNeighbor,
  type Vec2Point,
} from '../engine/Pathfinding';
import type { EmoteSystem, TacticalEmoteId } from './EmoteSystem';
import type { VFXManager } from '../graphics/VFXManager';
import type { SoundEngine } from '../audio/SoundEngine';
import type { McChaosEventId } from './WeddingEventDirector';
import { applyDisguiseToRig, type DisguiseId } from './DisguiseSystem';
import {
  computeRoundComedyAwards,
  MP_QUICK_CHAT_LINES,
  type DecodedNpcSnapshot,
  type MpChaosEventPacket,
  type MpDetectiveScanPacket,
  type MpEmoteBroadcastPacket,
  type MpEscapeActionPacket,
  type MpMatchDurationMinutes,
  type MpMatchEndPacket,
  type MpMatchStartPacket,
  type MpObjectiveActionPacket,
  type MpPlayerRoundStats,
  type MpQuickChatPacket,
  type MpRescueActionPacket,
  type MpRole,
  type MpRoleAssignment,
  type MpTaskId,
  type MpWhistleActionPacket,
  type MpWinReason,
  type RemotePlayerTransform,
  type SupabaseStateSync,
} from '../network/SupabaseStateSync';
import {
  clampOutsidePelaminan,
  LivingWeddingNpcDirector,
  WEDDING_CHAIR_SPOTS,
  type LivingNpcBrain,
  type WeddingChairSpot,
} from './AISystem';

export interface MpNpcAgent {
  index: number;
  id: string;
  skin: number; // 0..2 Batik, 3 Kebaya
  isKruKatering: boolean;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  brain: LivingNpcBrain;
  moveSpeed: number;
  baseY: number;
  // Remote client 60 FPS interpolation targets
  targetX: number;
  targetZ: number;
  targetRotY: number;
  targetAnim: AnimationState;
}

export interface MpRemotePlayer {
  id: string;
  nickname: string;
  role: MpRole;
  skin: number;
  rig: CharacterRig;
  animator: CharacterAnimator;
  heldItemType: ItemType;
  heldMesh: THREE.Object3D | null;
  allyMarker: THREE.Mesh | null;
  dangerSprite: THREE.Sprite | null;
  woFlashlight: THREE.SpotLight | null;
  woFlashlightTarget: THREE.Object3D | null;
  woFlashlightBeam: THREE.Mesh | null;
  pocketBulgeMesh: THREE.Group | null;
  pocketLoot: boolean;
  disguiseId: DisguiseId;
  steamAccum: number;
  // 60 FPS Entity Interpolation state
  targetX: number;
  targetZ: number;
  targetRotY: number;
  animState: AnimationState;
  isCaught: boolean;
  isMimic: boolean;
  escaped: boolean;
  initialized: boolean;
  catchGraceTimer: number;
}

export interface MpEvidenceClue {
  id: string;
  taskId: MpTaskId;
  playerId: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  age: number;
  maxAge: number;
  directionSampled: boolean;
  highlightTimer: number;
  group: THREE.Group;
  footprintsGroup: THREE.Group;
  beaconRing: THREE.Mesh;
  badgeSprite: THREE.Sprite;
}

export interface MpHudSnapshot {
  role: MpRole;
  timeRemaining: number;
  objectives: Record<MpTaskId, boolean>;
  allTasksDone: boolean;
  whistleCharges: number;
  maxWhistleCharges: number;
  isMimicMode: boolean;
  isSeated: boolean;
  carriedLoot: ItemType;
  isLootPocketed: boolean;
  detectiveCooldown: number;
  isCaught: boolean;
  isCatchGrace: boolean;
  catchGraceRemaining: number;
  isStunned: boolean;
  stunRemaining: number;
  woDangerIntensity: number;
  jailedCount: number;
  alivePenyusupCount: number;
  totalPenyusupCount: number;
  mcEvent: McChaosEventId | null;
  isBlackoutActive: boolean;
  isDiscoActive: boolean;
  isOfflinePractice: boolean;
}

export interface MpControllerCallbacks {
  onToast: (msg: string, tone?: 'default' | 'good' | 'twist') => void;
  onCameraShake: (intensity: number, duration: number) => void;
  onCatchImpact: (duration: number) => void;
  onLocalKnockback: (dirX: number, dirZ: number, distance: number) => void;
  onBlackoutStateChange: (active: boolean) => void;
  onRemixStateChange: (active: boolean) => void;
  onMatchEnded: (packet: MpMatchEndPacket, isOfflinePractice: boolean) => void;
  onLocalTeleport: (x: number, z: number, rotY: number) => void;
}

/** Exact NPC strolling speed used by both the 15 AI NPCs and Penyusup's "Jalan Santai (NPC Mimic)" mode! */
export const MP_NPC_MIMIC_SPEED = 1.65;

/** Open courtyard position for the Pos Satpam Jail Cage right beside Gapura Janur */
export const POS_SATPAM_POS = new THREE.Vector3(-5.8, 0, 14.6);

const FIFTEEN_NPC_SPAWNS: Array<{ skin: number; x: number; z: number }> = [
  // Zone 2: Seated / Hall guests
  { skin: 0, x: -5.3, z: -5.4 },
  { skin: 1, x: 5.3, z: -2.6 },
  { skin: 2, x: -3.8, z: 0.2 },
  { skin: 3, x: 3.8, z: -8.2 },
  // Zone 2: Buffet & Pelaminan guests
  { skin: 0, x: -9.5, z: 0.4 },
  { skin: 1, x: -9.5, z: -4.4 },
  { skin: 3, x: -1.2, z: -12.8 },
  { skin: 0, x: 1.2, z: -12.8 },
  // Zone 1: Parkiran & Entrance arriving guests
  { skin: 2, x: -2.6, z: 15.2 },
  { skin: 1, x: 2.2, z: 14.8 },
  // Zone 4: VIP Lounge mingling guests
  { skin: 0, x: 18.4, z: 4.2 },
  { skin: 2, x: 18.0, z: -4.4 },
  // Zone 3: 3x Kru Katering (indices 12, 13 & 14) wearing white aprons cycling between Dapur & Buffet!
  { skin: 0, x: -10.0, z: -1.4 },
  { skin: 1, x: -18.5, z: -4.5 },
  { skin: 2, x: -16.8, z: 5.4 },
];

const BLACKOUT_PANIC_BUBBLES: readonly string[] = [
  'LOH MATI LAMPU?!',
  'ZUPPA GUE MANA?!',
  'GELAP BANGET WOI!',
  'ADUH KESANDUNG KURSI!',
  'HP GUE MANA?!',
];

const DISCO_PARTY_BUBBLES: readonly string[] = [
  'ASIK TARIK SIS!! 💃',
  'GOYANG DONG!! 🕺',
  'SEMONGKO!! 🎶',
  'ORGAN TUNGGAL MELEDAK!!',
];

const LAUGH_WO_BUBBLES: readonly string[] = [
  'HAHA SALAH ORANG!',
  'WKWK WO NYA NGANTUK!',
  'HAHA MALU-MALUIN AJA!',
];

const PENYUSUP_SPAWNS: Vec3[] = [
  { x: -1.8, y: 0, z: 6.2 },
  { x: 1.8, y: 0, z: -8.5 },
  { x: -8.6, y: 0, z: -3.0 },
  { x: 8.6, y: 0, z: -2.0 },
  { x: -1.6, y: 0, z: -12.0 },
  { x: 2.2, y: 0, z: 15.2 },
];

const WO_SPAWNS: Vec3[] = [
  { x: 0, y: 0, z: 12.2 },
  { x: 0, y: 0, z: -12.5 },
  { x: 14.8, y: 0, z: -3.5 },
];

const MC_EVENT_POOL: McChaosEventId[] = ['photo_session', 'golden_spotlight', 'buffet_inspection'];

function createPocketBulgeVisual(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pocket_loot_bulge';
  // Subtle stuffed-coat bulge on right hip/torso
  const bulge = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.72 }),
  );
  bulge.scale.set(0.85, 1.0, 1.15);
  bulge.position.set(0.22, 0.14, 0.08);
  g.add(bulge);

  // Subtle floating mini steam wisps rising from pocket!
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xfff7dd,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055 + i * 0.015, 7, 6), steamMat);
    puff.position.set(0.22 + (i - 1) * 0.04, 0.34 + i * 0.16, 0.08);
    puff.name = `steam_${i}`;
    g.add(puff);
  }
  g.visible = false;
  return g;
}

function createEvidenceClueVisual(
  taskId: MpTaskId,
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
): {
  group: THREE.Group;
  footprintsGroup: THREE.Group;
  beaconRing: THREE.Mesh;
  badgeSprite: THREE.Sprite;
} {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Task-specific floor mess / clue prop!
  if (taskId === 'buffet') {
    // Spilled satay peanut sauce puddle + messy dropped paper plates & skewers
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 14),
      new THREE.MeshStandardMaterial({ color: 0x6e3a16, roughness: 0.35 }),
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.018;
    group.add(puddle);

    const plateMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.5 });
    for (let i = 0; i < 2; i++) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.02, 12), plateMat);
      plate.position.set(i === 0 ? -0.22 : 0.24, 0.03, i === 0 ? 0.15 : -0.12);
      plate.rotation.z = i === 0 ? 0.12 : -0.18;
      group.add(plate);
    }
  } else if (taskId === 'tupperware') {
    // Dropped neon-green Tupperware lid + spilled rendang crumbs
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.035, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3ec47c, roughness: 0.4 }),
    );
    lid.position.set(0.14, 0.03, 0.08);
    lid.rotation.y = 0.45;
    group.add(lid);

    const crumbMat = new THREE.MeshStandardMaterial({ color: 0x5c2b14, roughness: 0.7 });
    for (let i = 0; i < 5; i++) {
      const crumb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), crumbMat);
      crumb.position.set((i - 2) * 0.12, 0.03, Math.sin(i * 2.3) * 0.16);
      group.add(crumb);
    }
  } else if (taskId === 'sabotage') {
    // Sparking cut cable + glowing electric cyan/gold core!
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.5 }),
    );
    cable.rotation.z = Math.PI / 2;
    cable.rotation.y = 0.4;
    cable.position.y = 0.04;
    group.add(cable);

    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0x45f5ff }),
    );
    spark.position.set(0.18, 0.14, 0.05);
    spark.name = 'clue_spark';
    group.add(spark);
  } else {
    // Zuppa Soup: Spilled golden creamy soup puddle + flaky pastry shards!
    const soup = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 16),
      new THREE.MeshStandardMaterial({
        color: 0xf4c84c,
        emissive: 0x704808,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    );
    soup.rotation.x = -Math.PI / 2;
    soup.position.y = 0.02;
    group.add(soup);

    const crustMat = new THREE.MeshStandardMaterial({ color: 0xc98332, roughness: 0.65 });
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.1), crustMat);
      shard.position.set(Math.cos(i * 1.6) * 0.28, 0.04, Math.sin(i * 1.6) * 0.25);
      shard.rotation.y = i * 0.9;
      group.add(shard);
    }
  }

  // 2. Directional glowing footprints leading in the Penyusup's escape direction!
  const footprintsGroup = new THREE.Group();
  const angle = Math.atan2(dirX, dirZ);
  footprintsGroup.rotation.y = angle;
  const fpMat = new THREE.MeshBasicMaterial({
    color: 0x3ef2ff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.32), fpMat);
    step.rotation.x = -Math.PI / 2;
    step.position.set((i % 2 === 0 ? -0.14 : 0.14), 0.026, 0.72 + i * 0.62);
    footprintsGroup.add(step);
  }
  // Directional arrow tip at end of footprint trail
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 3), fpMat);
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.04, 3.05);
  footprintsGroup.add(arrow);
  group.add(footprintsGroup);

  // 3. Highlight beacon ring & floating "🔍 JEJAK!" badge (brightens dramatically during WO scan!)
  const ringGeo = new THREE.RingGeometry(0.62, 0.84, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const beaconRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconRing.position.y = 0.03;
  group.add(beaconRing);

  const badgeLabel =
    taskId === 'buffet'
      ? '🔍 SISA SATE'
      : taskId === 'tupperware'
        ? '🔍 TUTUP TUPPERWARE'
        : taskId === 'sabotage'
          ? '🔍 KABEL KORSLET'
          : '🔍 TUMPAHAN ZUPPA';
  const badgeSprite = createWarningBadgeSprite(badgeLabel, 'rgba(12, 46, 68, 0.92)', '#56f0ff');
  badgeSprite.position.set(0, 1.35, 0);
  badgeSprite.scale.set(1.38, 0.5, 1);
  badgeSprite.visible = false;
  group.add(badgeSprite);

  return { group, footprintsGroup, beaconRing, badgeSprite };
}

function describeZoneDirection(x: number, z: number): string {
  if (x <= -13.0) return 'Dapur Katering';
  if (x >= 13.0) return 'VIP Lounge';
  if (z >= 10.5) return 'Gerbang Janur / Parkiran';
  if (x <= -8.0 && z >= -6.8 && z <= 2.5) return 'Meja Prasmanan';
  if (z <= -11.0) return 'depan Pelaminan';
  if (x >= 6.5 && z >= 3.5) return 'Panggung Organ Tunggal';
  return 'Aula Utama';
}

function shortestAngleLerp(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function createCharacterForSkin(
  role: MpRole,
  skin: number,
  displayName: string,
  isKruKatering = false,
): CharacterRig {
  if (role === 'wo') {
    return createCharacter('wo_staff', { displayName });
  }
  if (skin === 3 && !isKruKatering) {
    return createCharacter('ibu_kepo', { displayName });
  }
  return createCharacter('guest_npc', {
    variantIndex: ((skin % 3) + 3) % 3,
    displayName,
    isKruKatering,
  });
}

function createWarningBadgeSprite(label: string, bgHex: string, borderHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = bgHex;
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 8;
    const r = 24;
    ctx.beginPath();
    ctx.moveTo(r + 8, 12);
    ctx.lineTo(248 - r, 12);
    ctx.quadraticCurveTo(248, 12, 248, 12 + r);
    ctx.lineTo(248, 84 - r);
    ctx.quadraticCurveTo(248, 84, 248 - r, 84);
    ctx.lineTo(r + 8, 84);
    ctx.quadraticCurveTo(8, 84, 8, 84 - r);
    ctx.lineTo(8, 12 + r);
    ctx.quadraticCurveTo(8, 12, r + 8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffef8';
    ctx.font = 'bold 34px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.62, 1);
  sprite.renderOrder = 15;
  return sprite;
}

function createWoDangerSprite(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
    ctx.strokeStyle = '#ffd65a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠️', 64, 67);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.68, 0.68, 1);
  sprite.position.set(0, 1.92, 0);
  sprite.visible = false;
  sprite.renderOrder = 20;
  return sprite;
}

interface MpObjectiveBeacon {
  key: MpTaskId | 'escape';
  group: THREE.Group;
  diamond: THREE.Mesh;
  ring: THREE.Mesh;
  sprite: THREE.Sprite;
}

function buildObjectiveBeacons(): MpObjectiveBeacon[] {
  const specs: Array<{
    key: MpTaskId | 'escape';
    x: number;
    z: number;
    label: string;
    colorHex: number;
    bgHex: string;
  }> = [
    { key: 'buffet', x: -10.8, z: -1.8, label: '⭐ PRASMANAN', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'tupperware', x: -24.2, z: -4.5, label: '⭐ TUPPERWARE', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'sabotage', x: -13.5, z: -1.8, label: '⭐ SABOTASE', colorHex: 0xffb732, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'zuppa', x: 21.8, z: -11.5, label: '⭐ ZUPPA EMAS', colorHex: 0xffdf4d, bgHex: 'rgba(122, 24, 38, 0.92)' },
    { key: 'escape', x: 0, z: 12.8, label: '🚪 EXIT JANUR!', colorHex: 0x4be383, bgHex: 'rgba(20, 96, 52, 0.92)' },
  ];

  return specs.map((sp) => {
    const group = new THREE.Group();
    group.position.set(sp.x, 0, sp.z);
    group.visible = false;

    const diamondMat = new THREE.MeshStandardMaterial({
      color: sp.colorHex,
      emissive: sp.colorHex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.65,
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), diamondMat);
    diamond.position.y = 2.18;
    group.add(diamond);

    const ringGeo = new THREE.RingGeometry(0.88, 1.18, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: sp.colorHex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.045;
    group.add(ring);

    const sprite = createWarningBadgeSprite(sp.label, sp.bgHex, '#ffd65a');
    sprite.position.y = 2.82;
    group.add(sprite);

    return { key: sp.key, group, diamond, ring, sprite };
  });
}

function buildPosSatpamCage(): { group: THREE.Group; barsMat: THREE.MeshBasicMaterial; ringMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.copy(POS_SATPAM_POS);

  // Concrete / striped floor pad
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.72 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 2.6), padMat);
  pad.position.y = 0.04;
  group.add(pad);

  // Yellow-black caution rim
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf2be38, roughness: 0.45 });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 2.8), rimMat);
  rim.position.y = 0.025;
  group.add(rim);

  // 4 steel corner posts + roof frame
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.35, metalness: 0.7 });
  const corners = [
    [-1.2, -1.2],
    [1.2, -1.2],
    [-1.2, 1.2],
    [1.2, 1.2],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.45, 8), steelMat);
    post.position.set(cx, 1.24, cz);
    group.add(post);
  }

  // Roof canopy
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2b3e5c, roughness: 0.5 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 2.9), roofMat);
  roof.position.y = 2.52;
  group.add(roof);

  // Translucent glowing security bars
  const barsMat = new THREE.MeshBasicMaterial({
    color: 0xff6b52,
    transparent: true,
    opacity: 0.55,
  });
  for (let i = -3; i <= 3; i++) {
    const offset = i * 0.32;
    const barN = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.35, 6), barsMat);
    barN.position.set(offset, 1.22, -1.2);
    const barS = barN.clone();
    barS.position.set(offset, 1.22, 1.2);
    const barW = barN.clone();
    barW.position.set(-1.2, 1.22, offset);
    const barE = barN.clone();
    barE.position.set(1.2, 1.22, offset);
    group.add(barN, barS, barW, barE);
  }

  // "POS SATPAM" crisp canvas sign board on front & back
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1f293b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffd24d';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffd24d';
    ctx.font = 'bold 52px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🚨 POS SATPAM', 256, 66);
  }
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 0.08), signMat);
  signMesh.position.set(0, 2.86, 1.32);
  const signBack = signMesh.clone();
  signBack.position.z = -1.32;
  signBack.rotation.y = Math.PI;
  group.add(signMesh, signBack);

  // Pulsing rescue ring around cage (visible when someone is jailed!)
  const ringGeo = new THREE.RingGeometry(1.75, 2.15, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x58e68f,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.05;
  ringMesh.visible = false;
  group.add(ringMesh);

  group.visible = false;
  return { group, barsMat, ringMesh };
}

/**
 * Manages a complete Phase 7 Asymmetric Social-Stealth Multiplayer Round ("WO vs Penyusup"):
 * - 15 identical Batik/Kebaya AI Guest NPCs simulated by the Host & interpolated at 60 FPS on clients
 * - Remote Players with 60 FPS lerp/slerp interpolation & ally markers (hidden from enemy WO!)
 * - 3D Pos Satpam Jail Cage + Rescue Mechanic
 * - Penyusup "Jalan Santai (NPC Mimic)" toggle + 4 Shared Heist Tasks + Gapura Janur Escape
 * - Staff WO 3-Charge "Peluit Penangkap" + 3s "MAAF SALAH ORANG!" Stun Penalty
 * - Host-Authoritative Round Timer, MC Events, Win Checks, and MVP Comedy Awards
 * - Also supports Offline Practice mode when Supabase env vars are not yet configured!
 */
export class MultiplayerMatchController {
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionSystem;
  private readonly pathfinder: GridPathfinder;
  private readonly emotes: EmoteSystem;
  private readonly vfx: VFXManager;
  private readonly sound: SoundEngine;
  private readonly sync: SupabaseStateSync;
  private readonly callbacks: MpControllerCallbacks;

  private active = false;
  private offlinePractice = false;
  private matchEnded = false;
  private elapsedSeconds = 0;
  private timeRemaining = 240;

  // Local player MP identity
  private localRole: MpRole = 'penyusup';
  private localSkin = 0;
  private localNickname = 'Tamu';
  private localIsCaught = false;
  private localCatchGraceTimer = 0;
  private pendingAllJailedTimer = 0;
  private woDangerIntensity = 0;
  private localEscaped = false;
  private localMimicMode = false;
  private localSeatedChair: WeddingChairSpot | null = null;
  private localCarriedLoot: ItemType = 'none';
  private localLootPocketed = false;
  private localPocketBulgeMesh: THREE.Group | null = null;
  private localDisguise: DisguiseId = 'batik_tamu';
  private localSwapBoothCooldown = 0;
  private localCrowdBlendTimer = 0;
  private localDetectiveCooldown = 0;
  private localQuickChatCooldown = 0;
  private fuseSabotageCooldown = 0;
  private organSabotageCooldown = 0;
  private localStunTimer = 0;
  private localWhistleCooldown = 0;
  private localRig: CharacterRig | null = null;
  private localAnimator: CharacterAnimator | null = null;
  private localHeldMesh: THREE.Object3D | null = null;
  private localHeldItem: ItemType = 'none';

  // Authoritative Shared Match State
  private assignments: Record<string, MpRoleAssignment> = {};
  private statsMap = new Map<string, MpPlayerRoundStats>();
  private objectives: Record<MpTaskId, boolean> = {
    buffet: false,
    tupperware: false,
    sabotage: false,
    zuppa: false,
  };
  private whistleCharges = 3;
  private readonly maxWhistleCharges = 3;
  private blackoutRemaining = 0;
  private remixRemaining = 0;
  private mcEvent: McChaosEventId | null = null;
  private mcEventRemaining = 0;
  private nextMcCooldown = 35;

  // Entities & Living Wedding Systems
  private readonly npcDirector = new LivingWeddingNpcDirector();
  private readonly mpNpcs: MpNpcAgent[] = [];
  private readonly remotePlayers = new Map<string, MpRemotePlayer>();
  private readonly evidenceClues: MpEvidenceClue[] = [];
  private readonly scanRings: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private readonly posSatpam: { group: THREE.Group; barsMat: THREE.MeshBasicMaterial; ringMesh: THREE.Mesh };
  private readonly objectiveBeacons: MpObjectiveBeacon[];

  // Scratch objects (zero per-frame allocs)
  private readonly neighborsScratch: SeparationNeighbor[] = [];
  private readonly steerScratch: Vec2Point = { x: 0, z: 0 };
  private readonly wallNormScratch: Vec2Point = { x: 0, z: 0 };
  private readonly colScratch: CollisionResolution = { x: 0, z: 0, collided: false };
  private readonly hudScratch: MpHudSnapshot;

  // Offline practice AI bots (only used in offline practice mode!)
  private practiceBots: Array<{
    id: string;
    role: MpRole;
    navigator: NpcNavigator;
    waypoints: Vec3[];
    wpIdx: number;
    waitTimer: number;
    whistleCd: number;
    taskTimer: number;
    alertState: 'patrol' | 'windup' | 'chase';
    windupTimer: number;
    loseSightTimer: number;
  }> = [];

  constructor(
    scene: THREE.Scene,
    collision: CollisionSystem,
    pathfinder: GridPathfinder,
    emotes: EmoteSystem,
    vfx: VFXManager,
    sound: SoundEngine,
    sync: SupabaseStateSync,
    callbacks: MpControllerCallbacks,
  ) {
    this.scene = scene;
    this.collision = collision;
    this.pathfinder = pathfinder;
    this.emotes = emotes;
    this.vfx = vfx;
    this.sound = sound;
    this.sync = sync;
    this.callbacks = callbacks;

    this.posSatpam = buildPosSatpamCage();
    this.scene.add(this.posSatpam.group);

    this.objectiveBeacons = buildObjectiveBeacons();
    for (const b of this.objectiveBeacons) {
      this.scene.add(b.group);
    }

    this.hudScratch = {
      role: 'penyusup',
      timeRemaining: 240,
      objectives: this.objectives,
      allTasksDone: false,
      whistleCharges: 3,
      maxWhistleCharges: 3,
      isMimicMode: false,
      isSeated: false,
      carriedLoot: 'none',
      isLootPocketed: false,
      detectiveCooldown: 0,
      isCaught: false,
      isCatchGrace: false,
      catchGraceRemaining: 0,
      isStunned: false,
      stunRemaining: 0,
      woDangerIntensity: 0,
      jailedCount: 0,
      alivePenyusupCount: 1,
      totalPenyusupCount: 1,
      mcEvent: null,
      isBlackoutActive: false,
      isDiscoActive: false,
      isOfflinePractice: false,
    };
  }

  public isActive(): boolean {
    return this.active;
  }

  public isOfflinePractice(): boolean {
    return this.offlinePractice;
  }

  public getLocalRole(): MpRole {
    return this.localRole;
  }

  public getLocalNickname(): string {
    return this.localNickname;
  }

  public getLocalRig(): CharacterRig | null {
    return this.localRig;
  }

  public getLocalAnimator(): CharacterAnimator | null {
    return this.localAnimator;
  }

  public isLocalCaught(): boolean {
    return this.localIsCaught;
  }

  public isLocalInCatchGrace(): boolean {
    return this.localCatchGraceTimer > 0.05;
  }

  public getWoDangerIntensity(): number {
    return this.woDangerIntensity;
  }

  public isLocalStunned(): boolean {
    return this.localStunTimer > 0.05;
  }

  public isLocalMimicMode(): boolean {
    return this.localMimicMode && this.localRole === 'penyusup';
  }

  public isLocalSeated(): boolean {
    return this.localSeatedChair !== null;
  }

  public getLocalCarriedLoot(): ItemType {
    return this.localCarriedLoot;
  }

  public getLocalDisguise(): DisguiseId {
    return this.localDisguise;
  }

  public getSwapBoothCooldown(): number {
    return this.localSwapBoothCooldown;
  }

  public isLocalCrowdBlending(): boolean {
    return this.localCrowdBlendTimer > 0.05;
  }

  public swapLocalDisguise(next: DisguiseId): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) {
      return false;
    }
    this.localDisguise = next;
    if (this.localRig) {
      applyDisguiseToRig(this.localRig, next);
    }
    this.sound.playHideSlip(true);
    const label =
      next === 'kru_katering'
        ? '👨‍🍳 Menyamar jadi Kru Katering!'
        : next === 'staff_wo'
          ? '🕶️ Menyamar pakai Jas Staf WO!'
          : '👕 Kembali pakai Batik Tamu!';
    this.callbacks.onToast(label, 'good');
    return true;
  }

  /**
   * Mabar Online Identity Swap Booth (Bilik Ruang Ganti, 30s cooldown):
   * Randomizes Penyusup's Guest Batik / Kebaya color & pattern so a WO who memorized their shirt gets outplayed!
   */
  public useIdentitySwapBooth(isFps: boolean): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) {
      return false;
    }
    if (this.localSwapBoothCooldown > 0.05) {
      this.sound.playUiClick();
      this.callbacks.onToast(
        `⏳ Bilik Ruang Ganti cooldown ${Math.ceil(this.localSwapBoothCooldown)}d lagi!`,
      );
      return false;
    }

    const candidates = [0, 1, 2, 3].filter((s) => s !== this.localSkin);
    const nextSkin = candidates[Math.floor(Math.random() * candidates.length)];
    this.localSkin = nextSkin;
    this.localDisguise = 'batik_tamu';
    this.localSwapBoothCooldown = 30.0;

    if (this.localRig) {
      const prevPos = this.localRig.root.position.clone();
      const prevRot = this.localRig.root.rotation.y;
      this.scene.remove(this.localRig.root);
      const newRig = createCharacterForSkin('penyusup', nextSkin, this.localNickname);
      newRig.root.position.copy(prevPos);
      newRig.root.rotation.y = prevRot;
      newRig.setBodyVisible(!isFps);
      this.scene.add(newRig.root);
      const bulge = createPocketBulgeVisual();
      newRig.torso.add(bulge);
      this.localPocketBulgeMesh = bulge;
      this.localRig = newRig;
      this.localAnimator = new CharacterAnimator(newRig, 'idle');
      this.localHeldMesh = null;
      this.localHeldItem = 'none';
      this.syncLocalVisibleHeldProp();
    }

    this.sound.playHideSlip(true);
    this.callbacks.onToast(
      '👕 Bilik Ruang Ganti! Warna Batik/Kebaya berubah — WO bakal bingung!',
      'good',
    );
    return true;
  }

  public isNearChattingNpcs(x: number, z: number): boolean {
    let nearby = 0;
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const p = this.mpNpcs[i].rig.root.position;
      const dSq = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (dSq <= 2.4 * 2.4) {
        nearby++;
        if (nearby >= 2 || this.mpNpcs[i].brain.activity === 'MINGLING') return true;
      }
    }
    return false;
  }

  public triggerLocalCrowdBlend(): boolean {
    if (!this.active || this.matchEnded || this.localIsCaught) return false;
    this.localCrowdBlendTimer = 4.2;
    this.sound.playUiClick();
    if (this.localRig) {
      this.emotes.spawnBubble('Haha iya bener banget!', 'cream', this.localRig.root, 2.6);
    }
    this.callbacks.onToast('🗣️ Nimbrung obrolan tamu! (Menyamar natural)', 'good');
    return true;
  }

  public isLocalLootPocketed(): boolean {
    return this.localLootPocketed && this.localCarriedLoot !== 'none';
  }

  public getDetectiveCooldown(): number {
    return this.localDetectiveCooldown;
  }

  public canSabotageFuse(): boolean {
    return this.fuseSabotageCooldown <= 0.1;
  }

  public canSabotageOrgan(): boolean {
    return this.organSabotageCooldown <= 0.1;
  }

  public findNearestEmptyChair(x: number, z: number): WeddingChairSpot | null {
    return this.npcDirector.findNearestEmptyChair(x, z, 1.65, this.sync.getLocalPlayerId());
  }

  /**
   * Penyusup sits cleanly on an empty wedding chair (100% matching seated NPCs!) or stands up.
   */
  public tryToggleSitChair(playerPos: THREE.Vector3): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) {
      return false;
    }
    if (this.localSeatedChair) {
      this.standUpFromChair(true);
      return true;
    }
    const chair = this.findNearestEmptyChair(playerPos.x, playerPos.z);
    if (!chair) return false;

    const localId = this.sync.getLocalPlayerId();
    if (!this.npcDirector.occupyChair(chair.id, localId)) return false;

    this.localSeatedChair = chair;
    this.sound.playUiClick();
    this.callbacks.onLocalTeleport(chair.seatX, chair.seatZ, chair.faceRotY);
    this.callbacks.onToast('🪑 Duduk santai di kursi tamu! Tekan [E] atau bergerak untuk berdiri.', 'good');
    return true;
  }

  public standUpFromChair(playSfx = false): void {
    const ch = this.localSeatedChair;
    if (!ch) return;
    this.localSeatedChair = null;
    this.npcDirector.releaseChairByOccupant(this.sync.getLocalPlayerId());
    this.callbacks.onLocalTeleport(ch.approachX, ch.approachZ, ch.faceRotY);
    if (playSfx) this.sound.playUiClick();
  }

  /**
   * Penyusup toggles hiding carried loot (Tupperware / Zuppa / Buffet) in their pocket (Key F / Pocket button):
   * - Hidden: empty hands (safe from quick glance), slower movement, subtle coat bulge + faint steam!
   * - Open: full sprint speed, visibly carried in hand!
   */
  public togglePocketLoot(): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) {
      return false;
    }
    if (this.localCarriedLoot === 'none') {
      this.sound.playUiClick();
      this.callbacks.onToast('🎒 Kantong masih kosong — ambil Tupperware / Zuppa / Prasmanan dulu!');
      return false;
    }
    this.localLootPocketed = !this.localLootPocketed;
    this.syncLocalVisibleHeldProp();
    this.sound.playHideSlip(this.localLootPocketed);
    this.callbacks.onToast(
      this.localLootPocketed
        ? '🎒 Barang disembunyikan di saku! (Jalan melambat, hati-hati uap/benjolan!)'
        : '📦 Barang dikeluarkan ke tangan! (Bisa lari penuh, tapi terlihat jelas!)',
      this.localLootPocketed ? 'good' : 'default',
    );
    return this.localLootPocketed;
  }

  /**
   * Broadcasts one of the 4 comedy quick-chat bubbles above the player's head to all clients!
   */
  public triggerQuickChat(msgIdx: number): boolean {
    if (!this.active || this.matchEnded) return false;
    if (msgIdx < 0 || msgIdx >= MP_QUICK_CHAT_LINES.length) return false;
    if (this.localQuickChatCooldown > 0.05) return false;

    this.localQuickChatCooldown = 2.5;
    const text = MP_QUICK_CHAT_LINES[msgIdx];
    this.sound.playUiClick();
    if (this.localRig) {
      this.emotes.spawnBubble(`💬 ${text}`, 'cream', this.localRig.root, 3.0);
    }
    if (!this.offlinePractice) {
      this.sync.broadcastQuickChat({
        playerId: this.sync.getLocalPlayerId(),
        msgIdx,
      });
    }
    return true;
  }

  /**
   * Staff WO Detective Ability ("🔍 Tanya Saksi" — Key Q / Button, 12s CD):
   * - Scans within 10m: reveals glowing footprints & Evidence Clue Props
   * - Makes the nearest AI NPC shout a hilarious directional witness bubble!
   */
  public triggerWoDetectiveScan(localPos: THREE.Vector3): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'wo') return false;
    if (this.localStunTimer > 0.05) {
      this.callbacks.onToast(`😵 Masih pusing salah tangkap (${Math.ceil(this.localStunTimer)}d)!`);
      return false;
    }
    if (this.localDetectiveCooldown > 0.05) {
      this.sound.playUiClick();
      this.callbacks.onToast(`🔍 Tanya Saksi siap dalam ${Math.ceil(this.localDetectiveCooldown)} detik!`);
      return false;
    }

    this.localDetectiveCooldown = 12.0;
    this.sound.playDetectiveScan();
    this.spawnDetectiveScanRing(localPos.x, localPos.z);

    // 1. Highlight all Evidence Clues & directional footprints within 10m!
    let revealedClues = 0;
    let nearestClue: MpEvidenceClue | null = null;
    let nearestClueDist = Infinity;
    for (const clue of this.evidenceClues) {
      const d = Math.hypot(clue.x - localPos.x, clue.z - localPos.z);
      if (d <= 10.5) {
        clue.highlightTimer = 8.5;
        revealedClues++;
      }
      if (d < nearestClueDist) {
        nearestClueDist = d;
        nearestClue = clue;
      }
    }

    // 2. Find nearest AI NPC witness within 10m (fallback up to 14m)
    let witnessNpc: MpNpcAgent | null = null;
    let bestNpcDist = 14.0;
    for (const npc of this.mpNpcs) {
      const d = Math.hypot(
        npc.rig.root.position.x - localPos.x,
        npc.rig.root.position.z - localPos.z,
      );
      if (d < bestNpcDist) {
        bestNpcDist = d;
        witnessNpc = npc;
      }
    }

    // 3. Build an accurate, hilarious Indonesian directional witness callout!
    let witnessText = 'Wah aman kok Pak, cuma pada sibuk makan sate!';
    // Check if an uncaught Penyusup is currently nearby (<= 10m)
    let nearestPenyusup: MpRemotePlayer | null = null;
    let nearestPenyusupDist = 10.0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'penyusup' || rp.isCaught || rp.escaped) continue;
      const d = Math.hypot(rp.rig.root.position.x - localPos.x, rp.rig.root.position.z - localPos.z);
      if (d < nearestPenyusupDist) {
        nearestPenyusupDist = d;
        nearestPenyusup = rp;
      }
    }

    if (nearestClue && nearestClueDist <= 13.0) {
      const escapeZone = describeZoneDirection(
        nearestClue.x + nearestClue.dirX * 5.0,
        nearestClue.z + nearestClue.dirZ * 5.0,
      );
      if (nearestClue.taskId === 'buffet') {
        witnessText = `Meja Prasmanan diacak-acak! Tadi dia lari ke arah ${escapeZone}!`;
      } else if (nearestClue.taskId === 'tupperware') {
        witnessText = `Tadi ada yang bungkus Tupperware, buru-buru ke arah ${escapeZone}!`;
      } else if (nearestClue.taskId === 'sabotage') {
        witnessText = `Barusan ada yang ngoprek kabel lalu kabur ke arah ${escapeZone}!`;
      } else {
        witnessText = `ZUPPA EMAS HILANG! Pelakunya lari ke arah ${escapeZone}!`;
      }
    } else if (nearestPenyusup) {
      const pZone = describeZoneDirection(
        nearestPenyusup.rig.root.position.x,
        nearestPenyusup.rig.root.position.z,
      );
      witnessText =
        nearestPenyusupDist <= 5.5
          ? 'Hati-hati Pak, tamu di sekitar sini kok keringetan banget?!'
          : `Tadi ada yang gelagatnya aneh di arah ${pZone}!`;
    } else if (nearestClue) {
      const clueZone = describeZoneDirection(nearestClue.x, nearestClue.z);
      witnessText = `Kayaknya tadi ribut-ribut di arah ${clueZone} deh Pak!`;
    }

    if (witnessNpc) {
      // Turn witness toward the WO briefly
      const dx = localPos.x - witnessNpc.rig.root.position.x;
      const dz = localPos.z - witnessNpc.rig.root.position.z;
      witnessNpc.rig.root.rotation.y = Math.atan2(dx, dz);
      this.emotes.spawnBubble(`🗣️ "${witnessText}"`, 'good', witnessNpc.rig.root, 4.5);
    }

    this.callbacks.onToast(
      revealedClues > 0
        ? `🔍 ${revealedClues} Jejak Bukti terungkap! Saksi: "${witnessText}"`
        : `🔍 Saksi: "${witnessText}"`,
      revealedClues > 0 ? 'good' : 'default',
    );

    if (!this.offlinePractice) {
      this.sync.broadcastDetectiveScan({
        woId: this.sync.getLocalPlayerId(),
        x: localPos.x,
        z: localPos.z,
        witnessNpcIdx: witnessNpc?.index,
        witnessText,
      });
    }
    return true;
  }

  public areAllTasksCompleted(): boolean {
    return (
      this.objectives.buffet &&
      this.objectives.tupperware &&
      this.objectives.sabotage &&
      this.objectives.zuppa
    );
  }

  public getObjectives(): Readonly<Record<MpTaskId, boolean>> {
    return this.objectives;
  }

  public isBlackoutActive(): boolean {
    return this.blackoutRemaining > 0.05;
  }

  public isRemixActive(): boolean {
    return this.remixRemaining > 0.05;
  }

  public getJailedTeammatesCount(): number {
    let count = 0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup' && rp.isCaught) count++;
    }
    return count;
  }

  public toggleMimicMode(): boolean {
    if (!this.active || this.localRole !== 'penyusup' || this.localIsCaught) return false;
    this.localMimicMode = !this.localMimicMode;
    this.sound.playUiClick();
    this.callbacks.onToast(
      this.localMimicMode
        ? '🚶 Mode Jalan Santai (NPC Mimic) AKTIF — Kecepatan & gaya persis NPC!'
        : '🏃 Mode Jalan Normal AKTIF',
      this.localMimicMode ? 'good' : 'default',
    );
    return this.localMimicMode;
  }

  public getHudSnapshot(): MpHudSnapshot {
    let jailed = this.localRole === 'penyusup' && this.localIsCaught ? 1 : 0;
    let totalPenyusup = this.localRole === 'penyusup' ? 1 : 0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup') {
        totalPenyusup++;
        if (rp.isCaught) jailed++;
      }
    }

    this.hudScratch.role = this.localRole;
    this.hudScratch.timeRemaining = Math.max(0, this.timeRemaining);
    this.hudScratch.objectives = this.objectives;
    this.hudScratch.allTasksDone = this.areAllTasksCompleted();
    this.hudScratch.whistleCharges = this.whistleCharges;
    this.hudScratch.maxWhistleCharges = this.maxWhistleCharges;
    this.hudScratch.isMimicMode = this.localMimicMode;
    this.hudScratch.isSeated = this.localSeatedChair !== null;
    this.hudScratch.carriedLoot = this.localCarriedLoot;
    this.hudScratch.isLootPocketed = this.isLocalLootPocketed();
    this.hudScratch.detectiveCooldown = this.localDetectiveCooldown;
    this.hudScratch.isCaught = this.localIsCaught;
    this.hudScratch.isCatchGrace = this.localCatchGraceTimer > 0.05;
    this.hudScratch.catchGraceRemaining = this.localCatchGraceTimer;
    this.hudScratch.isStunned = this.localStunTimer > 0.05;
    this.hudScratch.stunRemaining = this.localStunTimer;
    this.hudScratch.woDangerIntensity = this.woDangerIntensity;
    this.hudScratch.jailedCount = jailed;
    this.hudScratch.alivePenyusupCount = Math.max(0, totalPenyusup - jailed);
    this.hudScratch.totalPenyusupCount = totalPenyusup;
    this.hudScratch.mcEvent = this.mcEvent;
    this.hudScratch.isBlackoutActive = this.isBlackoutActive();
    this.hudScratch.isDiscoActive = this.isRemixActive();
    this.hudScratch.isOfflinePractice = this.offlinePractice;
    return this.hudScratch;
  }

  /**
   * Starts an Online Supabase Realtime Mabar Match from the Host's MpMatchStartPacket!
   */
  public startOnlineMatch(packet: MpMatchStartPacket, isFps: boolean): void {
    this.teardownEntities();
    this.active = true;
    this.offlinePractice = false;
    this.matchEnded = false;
    this.elapsedSeconds = 0;
    this.timeRemaining = packet.durationSeconds;
    this.assignments = { ...packet.assignments };
    this.resetSharedRoundState();

    const localId = this.sync.getLocalPlayerId();
    const myAssign = this.assignments[localId] ?? {
      role: 'penyusup' as MpRole,
      skin: 0,
      spawnIdx: 0,
      nickname: 'Tamu',
    };

    this.setupLocalPlayer(myAssign, isFps);
    this.initStatsFromAssignments();
    this.spawnRemotePlayers(localId);
    this.spawnFifteenAiNpcs();
    this.posSatpam.group.visible = true;

    const sp = this.getSpawnForAssignment(myAssign);
    this.callbacks.onLocalTeleport(sp.x, sp.z, myAssign.role === 'wo' ? Math.PI : 0);

    // Broadcast initial transform right away
    this.sync.broadcastLocalPlayerTransform(
      {
        x: sp.x,
        z: sp.z,
        rotY: myAssign.role === 'wo' ? Math.PI : 0,
        animState: 'idle',
        heldItem: 'none',
        emote: 'none',
        role: this.localRole,
        isCaught: false,
        isMimic: false,
        escaped: false,
        skin: this.localSkin,
      },
      true,
    );

    this.announceRoleStart();
  }

  /**
   * Starts an Offline Practice Mabar Round (graceful fallback when Supabase env is not configured!).
   */
  public startOfflinePractice(
    role: MpRole,
    durationMinutes: MpMatchDurationMinutes,
    nickname: string,
    isFps: boolean,
  ): void {
    this.teardownEntities();
    this.active = true;
    this.offlinePractice = true;
    this.matchEnded = false;
    this.elapsedSeconds = 0;
    this.timeRemaining = durationMinutes * 60;
    this.resetSharedRoundState();

    const localId = this.sync.getLocalPlayerId();
    const assignments: Record<string, MpRoleAssignment> = {
      [localId]: {
        role,
        skin: role === 'wo' ? -1 : Math.floor(Math.random() * 4),
        spawnIdx: 0,
        nickname,
      },
    };

    // Spawn opposing AI bot players so the player can experience the full asymmetric loop offline!
    if (role === 'penyusup') {
      assignments['bot_wo_1'] = {
        role: 'wo',
        skin: -1,
        spawnIdx: 0,
        nickname: 'Bot WO Galak',
      };
    } else {
      assignments['bot_infil_1'] = {
        role: 'penyusup',
        skin: 0,
        spawnIdx: 0,
        nickname: 'Bot Budi Licin',
      };
      assignments['bot_infil_2'] = {
        role: 'penyusup',
        skin: 3,
        spawnIdx: 1,
        nickname: 'Bot Siska Tupperware',
      };
    }

    this.assignments = assignments;
    this.setupLocalPlayer(assignments[localId], isFps);
    this.initStatsFromAssignments();
    this.spawnRemotePlayers(localId);
    this.spawnFifteenAiNpcs();
    this.initPracticeBots();
    this.posSatpam.group.visible = true;

    const sp = this.getSpawnForAssignment(assignments[localId]);
    this.callbacks.onLocalTeleport(sp.x, sp.z, role === 'wo' ? Math.PI : 0);
    this.announceRoleStart();
  }

  /**
   * Cleanly exits Multiplayer mode, removes all 15 MP NPCs, remote player rigs, Pos Satpam cage.
   */
  public stopAndCleanup(): void {
    this.active = false;
    this.offlinePractice = false;
    this.matchEnded = false;
    this.localIsCaught = false;
    this.localCatchGraceTimer = 0;
    this.pendingAllJailedTimer = 0;
    this.woDangerIntensity = 0;
    this.localEscaped = false;
    this.localMimicMode = false;
    this.localStunTimer = 0;
    this.blackoutRemaining = 0;
    this.remixRemaining = 0;
    this.mcEvent = null;
    this.posSatpam.group.visible = false;
    for (const b of this.objectiveBeacons) {
      b.group.visible = false;
    }
    this.teardownEntities();
  }

  public setLocalBodyVisible(visible: boolean): void {
    this.localRig?.setBodyVisible(visible);
  }

  public equipLocalHeldItem(itemType: ItemType): void {
    this.localCarriedLoot = itemType;
    this.localLootPocketed = false;
    this.syncLocalVisibleHeldProp();
  }

  private syncLocalVisibleHeldProp(): void {
    const isHiddenInPocket = this.localLootPocketed || this.localIsCaught;
    const visibleItem: ItemType = isHiddenInPocket ? 'none' : this.localCarriedLoot;
    if (this.localRig && (this.localHeldItem !== visibleItem || visibleItem === 'none')) {
      if (this.localHeldMesh) {
        this.localHeldMesh.visible = false;
        this.localRig.heldItemSocket.remove(this.localHeldMesh);
        this.localHeldMesh = null;
      }
      if (visibleItem === 'none') {
        this.localRig.clearHeldItem();
      } else {
        const prop = this.createHeldPropMesh(visibleItem);
        if (prop) {
          this.localRig.heldItemSocket.add(prop);
          this.localHeldMesh = prop;
        }
      }
      this.localHeldItem = visibleItem;
    }
    if (this.localPocketBulgeMesh) {
      // Strictly hide pocket bulge & ALL steam puffs whenever item is hidden/dropped/empty/caught!
      this.setPocketSteamVisible(this.localPocketBulgeMesh, false);
    }
  }

  private setPocketSteamVisible(bulgeGroup: THREE.Group, visible: boolean): void {
    bulgeGroup.visible = visible;
    for (let i = 0; i < 3; i++) {
      const puff = bulgeGroup.getObjectByName(`steam_${i}`);
      if (puff) puff.visible = visible;
    }
  }

  public getLocalHeldItem(): ItemType {
    return this.localHeldItem;
  }

  /**
   * Called every frame (60 FPS) during an active Mabar round.
   */
  public update(
    dt: number,
    elapsed: number,
    localPos: THREE.Vector3,
    localRotY: number,
    localAnim: AnimationState,
    localEmote: EmoteType,
  ): void {
    if (!this.active || this.matchEnded) return;

    this.elapsedSeconds += dt;
    if (this.localStunTimer > 0) {
      this.localStunTimer = Math.max(0, this.localStunTimer - dt);
    }
    if (this.localWhistleCooldown > 0) {
      this.localWhistleCooldown = Math.max(0, this.localWhistleCooldown - dt);
    }
    if (this.localDetectiveCooldown > 0) {
      this.localDetectiveCooldown = Math.max(0, this.localDetectiveCooldown - dt);
    }
    if (this.localQuickChatCooldown > 0) {
      this.localQuickChatCooldown = Math.max(0, this.localQuickChatCooldown - dt);
    }
    if (this.localSwapBoothCooldown > 0) {
      this.localSwapBoothCooldown = Math.max(0, this.localSwapBoothCooldown - dt);
    }
    if (this.localCrowdBlendTimer > 0) {
      this.localCrowdBlendTimer = Math.max(0, this.localCrowdBlendTimer - dt);
    }
    if (this.fuseSabotageCooldown > 0) {
      this.fuseSabotageCooldown = Math.max(0, this.fuseSabotageCooldown - dt);
    }
    if (this.organSabotageCooldown > 0) {
      this.organSabotageCooldown = Math.max(0, this.organSabotageCooldown - dt);
    }
    // Tick Evidence Clue Props (25s lifetime, 1.5s escape direction sampling, WO scan highlight!) & Scan Rings
    this.updateEvidenceCluesAndRings(dt, elapsed, localPos);
    // Animate subtle pocket steam if local player has hidden loot in pocket
    if (this.localPocketBulgeMesh && this.localPocketBulgeMesh.visible) {
      this.animatePocketSteam(this.localPocketBulgeMesh, elapsed);
    }
    // 2.0s Catch Grace Feedback before smoothly moving caught Penyusup to Pos Satpam cage!
    if (this.localCatchGraceTimer > 0) {
      this.localCatchGraceTimer = Math.max(0, this.localCatchGraceTimer - dt);
      if (this.localCatchGraceTimer === 0 && this.localIsCaught) {
        this.callbacks.onLocalTeleport(POS_SATPAM_POS.x, POS_SATPAM_POS.z, 0);
        this.callbacks.onToast(
          '🔒 Kamu sekarang di kurungan Pos Satpam! Tunggu rekanmu membebaskanmu!',
          'twist',
        );
      }
    }
    // Delayed all-jailed end check so players always get the 2-second "TERTANGKAP WO!" moment (never instant cut!)
    if (this.pendingAllJailedTimer > 0) {
      this.pendingAllJailedTimer = Math.max(0, this.pendingAllJailedTimer - dt);
      if (this.pendingAllJailedTimer === 0) {
        if (this.areAllPenyusupCurrentlyJailed()) {
          this.concludeMatchAsHost('wo', 'all_penyusup_jailed');
          return;
        }
      }
    }

    // Track Mimic stealth seconds for "Paling Licin Menyamar" award
    if (this.localRole === 'penyusup' && !this.localIsCaught && this.localMimicMode) {
      const myStat = this.statsMap.get(this.sync.getLocalPlayerId());
      if (myStat) myStat.mimicSeconds += dt;
    }

    // Animate floating bobbing 3D objective beacons (⭐ / glowing floor rings)
    this.updateObjectiveBeacons(elapsed);

    // Update WO Danger Proximity Warning (7m + looking toward player -> red pulse + heartbeat + ⚠️)
    this.updateWoDangerProximity(localPos, elapsed);

    // Animate local rig
    if (this.localRig && this.localAnimator) {
      this.localRig.root.position.copy(localPos);
      this.localRig.root.rotation.y = localRotY;
      this.localAnimator.setState(localAnim);
      this.localAnimator.update(dt);
    }

    // Animate Pos Satpam rescue ring if anyone is jailed
    const someoneJailed = this.localIsCaught || this.getJailedTeammatesCount() > 0;
    this.posSatpam.ringMesh.visible = someoneJailed;
    if (someoneJailed) {
      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.08;
      this.posSatpam.ringMesh.scale.setScalar(pulse);
      this.posSatpam.barsMat.opacity = 0.45 + 0.25 * (0.5 + 0.5 * Math.sin(elapsed * 6.0));
    } else {
      this.posSatpam.barsMat.opacity = 0.28;
    }

    const isAuthority = this.offlinePractice || this.sync.isHost();

    if (isAuthority) {
      this.updateHostSimulation(dt, elapsed, localPos);
    } else {
      // Smoothly tick local chaos event timers on remote clients (synced authoritatively by 8 Hz snapshots too!)
      if (this.blackoutRemaining > 0) {
        this.blackoutRemaining = Math.max(0, this.blackoutRemaining - dt);
        if (this.blackoutRemaining === 0) {
          this.callbacks.onBlackoutStateChange(false);
          this.sound.playPowerRestore();
        }
      }
      if (this.remixRemaining > 0) {
        this.remixRemaining = Math.max(0, this.remixRemaining - dt);
        if (this.remixRemaining === 0) {
          this.callbacks.onRemixStateChange(false);
        }
      }
      // Remote client: smooth 60 FPS entity interpolation for all 15 AI NPCs!
      this.interpolateClientNpcs(dt, elapsed);
    }

    // Smooth 60 FPS entity interpolation for all remote players
    this.interpolateRemotePlayers(dt, elapsed);

    // Offline practice AI bots update
    if (this.offlinePractice) {
      this.updatePracticeBots(dt, localPos);
    }

    // Broadcast local player transform at 10 Hz (throttled inside SupabaseStateSync)
    if (!this.offlinePractice) {
      this.sync.broadcastLocalPlayerTransform({
        x: localPos.x,
        z: localPos.z,
        rotY: localRotY,
        animState: localAnim,
        heldItem: this.localHeldItem,
        emote: localEmote,
        role: this.localRole,
        isCaught: this.localIsCaught,
        isMimic: this.localMimicMode,
        escaped: this.localEscaped,
        skin: this.localSkin,
        pocketLoot: this.isLocalLootPocketed(),
        disguiseId: this.localDisguise,
      });
    }
  }

  /**
   * Penyusup completes one of the 4 heist objectives (buffet, tupperware, sabotage, zuppa).
   */
  public reportObjectiveCompleted(
    taskId: MpTaskId,
    kind?: 'fuse' | 'organ',
    cluePos?: THREE.Vector3,
    facingYaw?: number,
  ): void {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) return;

    if (taskId === 'sabotage') {
      if (kind === 'organ') {
        if (this.organSabotageCooldown > 0.1) {
          this.sound.playUiClick();
          this.callbacks.onToast(
            `🔊 Organ Tunggal cooldown ${Math.ceil(this.organSabotageCooldown)} detik!`,
          );
          return;
        }
        this.organSabotageCooldown = 28.0;
      } else {
        if (this.fuseSabotageCooldown > 0.1) {
          this.sound.playUiClick();
          this.callbacks.onToast(
            `⚡ Panel Listrik cooldown ${Math.ceil(this.fuseSabotageCooldown)} detik!`,
          );
          return;
        }
        this.fuseSabotageCooldown = 28.0;
      }
    }

    const px = cluePos ? cluePos.x : this.localRig?.root.position.x ?? 0;
    const pz = cluePos ? cluePos.z : this.localRig?.root.position.z ?? 0;
    const yaw = facingYaw ?? this.localRig?.root.rotation.y ?? 0;

    const pkt: MpObjectiveActionPacket = {
      taskId,
      playerId: this.sync.getLocalPlayerId(),
      kind,
      x: Math.round(px * 100) / 100,
      z: Math.round(pz * 100) / 100,
      dirX: Math.round(Math.sin(yaw) * 100) / 100,
      dirZ: Math.round(Math.cos(yaw) * 100) / 100,
    };
    this.applyObjectiveAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastObjectiveAction(pkt);
    }

    // Explicitly broadcast CHAOS_DISCO (15s) or CHAOS_BLACKOUT (12s) to all players!
    if (taskId === 'sabotage') {
      const chaosPkt: MpChaosEventPacket =
        kind === 'organ'
          ? { kind: 'CHAOS_DISCO', duration: 15, triggeredBy: this.sync.getLocalPlayerId() }
          : { kind: 'CHAOS_BLACKOUT', duration: 12, triggeredBy: this.sync.getLocalPlayerId() };
      this.applyChaosEvent(chaosPkt);
      if (!this.offlinePractice) {
        this.sync.broadcastChaosEvent(chaosPkt);
      }
    }
  }

  /**
   * Penyusup reaches Gapura Janur after all 4 shared tasks are complete!
   */
  public reportLocalEscape(): void {
    if (
      !this.active ||
      this.matchEnded ||
      this.localRole !== 'penyusup' ||
      this.localIsCaught ||
      !this.areAllTasksCompleted()
    ) {
      return;
    }
    const pkt: MpEscapeActionPacket = {
      playerId: this.sync.getLocalPlayerId(),
      authoritative: this.offlinePractice || this.sync.isHost(),
    };
    this.applyEscapeAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastEscapeAction(pkt);
    }
  }

  /**
   * Uncaught Penyusup rescues jailed teammates from Pos Satpam!
   */
  public triggerJailRescue(): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) {
      return false;
    }
    const jailedIds: string[] = [];
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup' && rp.isCaught) {
        jailedIds.push(rp.id);
      }
    }
    if (jailedIds.length === 0) return false;

    const pkt: MpRescueActionPacket = {
      rescuerId: this.sync.getLocalPlayerId(),
      rescuedIds: jailedIds,
      authoritative: this.offlinePractice || this.sync.isHost(),
    };
    this.applyRescueAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastRescueAction(pkt);
    }
    return true;
  }

  /**
   * Staff WO blows the Peluit Penangkap (Catch Whistle) targeting whoever is in front!
   */
  public triggerWoCatchWhistle(localPos: THREE.Vector3, lookYaw: number): void {
    if (!this.active || this.matchEnded || this.localRole !== 'wo') return;
    if (this.localStunTimer > 0.05) {
      this.callbacks.onToast(`😵 Masih pusing salah tangkap (${Math.ceil(this.localStunTimer)}d)!`);
      return;
    }
    if (this.localWhistleCooldown > 0.05) return;
    if (this.whistleCharges <= 0) return;

    this.localWhistleCooldown = 1.1;
    const fwdX = Math.sin(lookYaw);
    const fwdZ = Math.cos(lookYaw);
    const playerMaxRange = 1.85;
    const npcMaxRange = 2.15;

    // 1. Check real uncaught Penyusup players first (tight 1.85m catch range for thrilling chases!)
    let bestPlayer: MpRemotePlayer | null = null;
    let bestPlayerScore = Infinity;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'penyusup' || rp.isCaught || rp.escaped) continue;
      const dx = rp.rig.root.position.x - localPos.x;
      const dz = rp.rig.root.position.z - localPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > playerMaxRange || dist < 0.05) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.35) continue;
      const score = dist - dot * 0.4;
      if (score < bestPlayerScore) {
        bestPlayerScore = score;
        bestPlayer = rp;
      }
    }

    // 2. Check innocent AI NPCs
    let bestNpc: MpNpcAgent | null = null;
    let bestNpcScore = Infinity;
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const npc = this.mpNpcs[i];
      const dx = npc.rig.root.position.x - localPos.x;
      const dz = npc.rig.root.position.z - localPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > npcMaxRange || dist < 0.05) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.35) continue;
      const score = dist - dot * 0.4;
      if (score < bestNpcScore) {
        bestNpcScore = score;
        bestNpc = npc;
      }
    }

    // Pick closer candidate (give slight 0.25m generosity to hitting a real player if overlapping)
    let hitKind: 'player' | 'npc' | 'miss' = 'miss';
    let targetId = '';
    let npcIdx: number | undefined;

    if (bestPlayer && (!bestNpc || bestPlayerScore <= bestNpcScore + 0.25)) {
      hitKind = 'player';
      targetId = bestPlayer.id;
    } else if (bestNpc) {
      hitKind = 'npc';
      targetId = bestNpc.id;
      npcIdx = bestNpc.index;
    }

    const pkt: MpWhistleActionPacket = {
      woId: this.sync.getLocalPlayerId(),
      hitKind,
      targetId,
      npcIdx,
      x: localPos.x,
      z: localPos.z,
      authoritative: this.offlinePractice || this.sync.isHost(),
    };

    if (hitKind === 'miss') {
      this.sound.playAlert();
      this.callbacks.onToast('🎺 PRIIIT! Tidak ada tamu di depanmu — dekati target dulu!');
      return;
    }

    this.applyWhistleAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastWhistleAction(pkt);
    }
  }

  public broadcastLocalEmote(emoteId: TacticalEmoteId): void {
    if (!this.active || this.offlinePractice) return;
    this.sync.broadcastEmoteAction({
      playerId: this.sync.getLocalPlayerId(),
      emoteId,
    });
  }

  // --- Incoming Network Event Handlers (wired from KondanganGameScene) ---

  public handleRemotePlayerPacket(pkt: RemotePlayerTransform): void {
    if (!this.active) return;
    let rp = this.remotePlayers.get(pkt.id);
    if (!rp) {
      // Late-discovered player in room
      const assign: MpRoleAssignment = this.assignments[pkt.id] ?? {
        role: pkt.role,
        skin: pkt.skin,
        spawnIdx: 0,
        nickname: 'Pemain',
      };
      rp = this.createRemotePlayerInstance(pkt.id, assign);
      this.remotePlayers.set(pkt.id, rp);
    }

    rp.targetX = pkt.x;
    rp.targetZ = pkt.z;
    rp.targetRotY = pkt.rotY;
    rp.animState = pkt.animState;
    rp.isCaught = pkt.isCaught;
    rp.isMimic = pkt.isMimic;
    rp.escaped = pkt.escaped;
    rp.pocketLoot = Boolean(pkt.pocketLoot);
    if (rp.pocketBulgeMesh) {
      // Never leave lingering ghost steam when item is hidden in pocket or player is caught
      this.setPocketSteamVisible(rp.pocketBulgeMesh, false);
    }

    // Live-swap remote player skin if they used the Mabar Identity Swap Booth!
    if (typeof pkt.skin === 'number' && pkt.skin !== rp.skin && rp.role === 'penyusup') {
      rp.skin = pkt.skin;
      const oldPos = rp.rig.root.position.clone();
      const oldRot = rp.rig.root.rotation.y;
      this.scene.remove(rp.rig.root);
      const newRig = createCharacterForSkin(rp.role, rp.skin, rp.nickname);
      newRig.root.position.copy(oldPos);
      newRig.root.rotation.y = oldRot;
      this.scene.add(newRig.root);
      if (rp.allyMarker) newRig.root.add(rp.allyMarker);
      if (rp.dangerSprite) newRig.root.add(rp.dangerSprite);
      if (rp.pocketBulgeMesh) newRig.torso.add(rp.pocketBulgeMesh);
      rp.rig = newRig;
      rp.animator = new CharacterAnimator(newRig, rp.animState);
      rp.heldMesh = null;
      if (rp.heldItemType !== 'none') {
        this.setRemoteHeldItem(rp, rp.heldItemType);
      }
      if (rp.disguiseId !== 'batik_tamu') {
        applyDisguiseToRig(rp.rig, rp.disguiseId);
      }
    }

    // Live-swap remote Hitman-Lite disguise mesh!
    const nextDisguise: DisguiseId = pkt.disguiseId ?? 'batik_tamu';
    if (rp.disguiseId !== nextDisguise) {
      rp.disguiseId = nextDisguise;
      applyDisguiseToRig(rp.rig, nextDisguise);
    }

    if (!rp.initialized) {
      rp.initialized = true;
      rp.rig.root.position.set(pkt.x, 0, pkt.z);
      rp.rig.root.rotation.y = pkt.rotY;
    }

    if (rp.heldItemType !== pkt.heldItem) {
      this.setRemoteHeldItem(rp, pkt.heldItem);
    }

    // Track remote Mimic seconds on Host for awards
    if (this.sync.isHost() && rp.role === 'penyusup' && rp.isMimic && !rp.isCaught) {
      const st = this.statsMap.get(rp.id);
      if (st) st.mimicSeconds += 0.1; // 10 Hz packet interval
    }
  }

  public handleHostNpcSnapshot(snap: DecodedNpcSnapshot): void {
    if (!this.active || this.sync.isHost() || this.offlinePractice) return;

    this.timeRemaining = snap.timeRemaining;
    this.objectives = { ...snap.objectives };
    this.whistleCharges = snap.whistleCharges;

    const wasBlackout = this.blackoutRemaining > 0.05;
    this.blackoutRemaining = snap.blackoutRemaining;
    if (wasBlackout !== (this.blackoutRemaining > 0.05)) {
      this.callbacks.onBlackoutStateChange(this.blackoutRemaining > 0.05);
    }

    const wasRemix = this.remixRemaining > 0.05;
    this.remixRemaining = snap.remixRemaining;
    if (wasRemix !== (this.remixRemaining > 0.05)) {
      this.callbacks.onRemixStateChange(this.remixRemaining > 0.05);
    }

    if (snap.mcEvent !== this.mcEvent && snap.mcEvent !== null) {
      this.sound.playPaChime();
      this.announceMcEvent(snap.mcEvent);
    }
    this.mcEvent = snap.mcEvent;
    this.mcEventRemaining = snap.mcEventRemaining;

    for (let i = 0; i < this.mpNpcs.length && i < snap.npcs.length; i++) {
      const npc = this.mpNpcs[i];
      const src = snap.npcs[i];
      npc.targetX = src.x;
      npc.targetZ = src.z;
      npc.targetRotY = src.rotY;
      npc.targetAnim = src.animState;
    }
  }

  public handleIncomingObjective(pkt: MpObjectiveActionPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyObjectiveAction(pkt);
  }

  public handleIncomingChaosEvent(pkt: MpChaosEventPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyChaosEvent(pkt);
  }

  public handleIncomingQuickChat(pkt: MpQuickChatPacket): void {
    if (!this.active) return;
    const text = MP_QUICK_CHAT_LINES[pkt.msgIdx];
    if (!text) return;
    const rp = this.remotePlayers.get(pkt.playerId);
    if (!rp) return;
    this.emotes.spawnBubble(`💬 ${text}`, 'cream', rp.rig.root, 3.0);
  }

  public handleIncomingDetectiveScan(pkt: MpDetectiveScanPacket): void {
    if (!this.active || this.matchEnded) return;
    this.spawnDetectiveScanRing(pkt.x, pkt.z);
    if (typeof pkt.witnessNpcIdx === 'number' && pkt.witnessText && this.mpNpcs[pkt.witnessNpcIdx]) {
      const npc = this.mpNpcs[pkt.witnessNpcIdx];
      this.emotes.spawnBubble(`🗣️ "${pkt.witnessText}"`, 'good', npc.rig.root, 4.2);
    }
  }

  public handleIncomingWhistle(pkt: MpWhistleActionPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyWhistleAction(pkt);
  }

  public handleIncomingRescue(pkt: MpRescueActionPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyRescueAction(pkt);
  }

  public handleIncomingEscape(pkt: MpEscapeActionPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyEscapeAction(pkt);
  }

  public handleIncomingEmote(pkt: MpEmoteBroadcastPacket): void {
    if (!this.active) return;
    const rp = this.remotePlayers.get(pkt.playerId);
    if (!rp) return;
    const bubbleText =
      pkt.emoteId === 'phone'
        ? '📱 Halo bos, bentar lagi...'
        : pkt.emoteId === 'pose'
          ? '📸 Cekrek dulu!'
          : pkt.emoteId === 'fan'
            ? '🥵 Gerah banget tendanya!'
            : '😌 Hehe mantap!';
    this.emotes.spawnBubble(bubbleText, 'cream', rp.rig.root, 2.2);
  }

  public handleIncomingMatchEnd(pkt: MpMatchEndPacket): void {
    if (!this.active || this.matchEnded) return;
    this.matchEnded = true;
    this.sound.playWinFanfare(pkt.winner === this.localRole);
    this.callbacks.onMatchEnded(pkt, false);
  }

  public dispose(): void {
    this.teardownEntities();
    this.scene.remove(this.posSatpam.group);
    for (const b of this.objectiveBeacons) {
      this.scene.remove(b.group);
    }
  }

  // --- Core Simulation & Authoritative Logic ---

  private updateHostSimulation(dt: number, elapsed: number, localPos: THREE.Vector3): void {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.blackoutRemaining > 0) {
      this.blackoutRemaining = Math.max(0, this.blackoutRemaining - dt);
      if (this.blackoutRemaining === 0) {
        this.callbacks.onBlackoutStateChange(false);
        this.sound.playPowerRestore();
        this.callbacks.onToast('💡 Lampu gedung menyala kembali!');
      }
    }

    if (this.remixRemaining > 0) {
      this.remixRemaining = Math.max(0, this.remixRemaining - dt);
      if (this.remixRemaining === 0) {
        this.callbacks.onRemixStateChange(false);
      }
    }

    // Periodic Wedding MC Events synced to all players!
    if (this.mcEvent) {
      this.mcEventRemaining -= dt;
      if (this.mcEventRemaining <= 0) {
        this.mcEvent = null;
        this.mcEventRemaining = 0;
        this.nextMcCooldown = 48 + Math.random() * 14;
      }
    } else {
      this.nextMcCooldown -= dt;
      if (this.nextMcCooldown <= 0) {
        this.mcEvent = MC_EVENT_POOL[Math.floor(Math.random() * MC_EVENT_POOL.length)];
        this.mcEventRemaining = 15.0;
        this.sound.playPaChime();
        this.announceMcEvent(this.mcEvent);
      }
    }

    // Build separation neighbors pool
    this.neighborsScratch.length = 0;
    this.neighborsScratch.push({ id: this.sync.getLocalPlayerId(), x: localPos.x, z: localPos.z });
    for (const rp of this.remotePlayers.values()) {
      this.neighborsScratch.push({ id: rp.id, x: rp.rig.root.position.x, z: rp.rig.root.position.z });
    }
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const n = this.mpNpcs[i];
      this.neighborsScratch.push({ id: n.id, x: n.rig.root.position.x, z: n.rig.root.position.z });
    }

    // Simulate all 15 Living Wedding Guest NPCs (including 2 Kru Katering!)
    const photoActive = this.mcEvent === 'photo_session';
    const discoActive = this.remixRemaining > 0.05;
    const blackoutActive = this.blackoutRemaining > 0.05;

    for (let i = 0; i < this.mpNpcs.length; i++) {
      const npc = this.mpNpcs[i];
      const brain = npc.brain;
      const pos = npc.rig.root.position;
      pos.y = 0;

      // 1. Angry wrong-whistle reaction: jump & wave angrily facing the WO!
      if (brain.angryTimer > 0) {
        brain.angryTimer = Math.max(0, brain.angryTimer - dt);
        const dx = brain.reactLookX - pos.x;
        const dz = brain.reactLookZ - pos.z;
        npc.rig.root.rotation.y = shortestAngleLerp(
          npc.rig.root.rotation.y,
          Math.atan2(dx, dz),
          1 - Math.exp(-12 * dt),
        );
        pos.y = Math.abs(Math.sin(elapsed * 14.0 + i)) * 0.24;
        npc.animator.setState('panic');
        npc.animator.update(dt);
        continue;
      }

      // 2. Nearby NPCs staring & laughing at the WO's wrong whistle!
      if (brain.laughTimer > 0) {
        brain.laughTimer = Math.max(0, brain.laughTimer - dt);
        const dx = brain.reactLookX - pos.x;
        const dz = brain.reactLookZ - pos.z;
        npc.rig.root.rotation.y = shortestAngleLerp(
          npc.rig.root.rotation.y,
          Math.atan2(dx, dz),
          1 - Math.exp(-10 * dt),
        );
        npc.animator.setState(i % 2 === 0 ? 'nod' : 'pose');
        npc.animator.update(dt);
        continue;
      }

      // 3. CHAOS_DISCO: Force AI NPCs to rush toward the Red Carpet and dance wildly!
      if (discoActive) {
        if (brain.activity === 'SIT_CHAIR' && brain.phase === 'acting' && brain.chairId !== null) {
          const ch = WEDDING_CHAIR_SPOTS[brain.chairId];
          if (ch) {
            pos.x = ch.approachX;
            pos.z = ch.approachZ;
          }
          this.npcDirector.releaseNpcSlots(brain);
          brain.phase = 'walking';
        }
        const prevX = pos.x;
        const prevZ = pos.z;
        const st = npc.navigator.computeSteering(
          this.pathfinder,
          npc.id,
          pos.x,
          pos.z,
          brain.discoTargetX,
          brain.discoTargetZ,
          npc.moveSpeed * 1.45,
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.9,
        );
        if (st === 'arrived' || Math.hypot(brain.discoTargetX - pos.x, brain.discoTargetZ - pos.z) < 1.2) {
          npc.rig.root.rotation.y += Math.sin(elapsed * 4.0 + i) * dt * 1.4;
          npc.animator.setState('dance');
        } else {
          const res = this.collision.resolveCircle(
            pos.x + this.steerScratch.x * dt,
            pos.z + this.steerScratch.z * dt,
            0.36,
            this.colScratch,
          );
          pos.x = res.x;
          pos.z = res.z;
          clampOutsidePelaminan(pos);
          npc.rig.root.rotation.y = rotateNpcWithDeadzone(
            npc.rig.root.rotation.y,
            pos.x - prevX,
            pos.z - prevZ,
            dt,
            9.0,
          );
          npc.animator.setState('dance');
        }
        npc.animator.update(dt);
        continue;
      }

      // 4. CHAOS_BLACKOUT: Standing guests briefly panic in place (or stumble nervously)
      if (blackoutActive && !(brain.activity === 'SIT_CHAIR' && brain.phase === 'acting')) {
        npc.rig.root.rotation.y += Math.sin(elapsed * 5.2 + i * 1.7) * dt * 1.8;
        npc.animator.setState('panic');
        npc.animator.update(dt);
        continue;
      }

      // 5. MC Sesi Foto Bareng: gather strictly IN FRONT OF (never on!) the Pelaminan!
      if (photoActive && !brain.isKruKatering) {
        if (brain.activity === 'SIT_CHAIR' && brain.phase === 'acting' && brain.chairId !== null) {
          const ch = WEDDING_CHAIR_SPOTS[brain.chairId];
          if (ch) {
            pos.x = ch.approachX;
            pos.z = ch.approachZ;
          }
          this.npcDirector.releaseNpcSlots(brain);
          brain.phase = 'walking';
        }
        const photoX = -3.2 + (i % 5) * 1.6;
        const photoZ = -11.4 - Math.floor(i / 5) * 0.9; // Strictly >= -13.2 (well in front of Pelaminan!)
        const prevX = pos.x;
        const prevZ = pos.z;
        const st = npc.navigator.computeSteering(
          this.pathfinder,
          npc.id,
          pos.x,
          pos.z,
          photoX,
          photoZ,
          npc.moveSpeed * 1.15,
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.75,
        );
        if (st === 'arrived') {
          npc.rig.root.rotation.y = shortestAngleLerp(npc.rig.root.rotation.y, Math.PI, 1 - Math.exp(-8 * dt));
          npc.animator.setState('pose');
        } else {
          const res = this.collision.resolveCircle(
            pos.x + this.steerScratch.x * dt,
            pos.z + this.steerScratch.z * dt,
            0.36,
            this.colScratch,
          );
          pos.x = res.x;
          pos.z = res.z;
          clampOutsidePelaminan(pos);
          npc.rig.root.rotation.y = rotateNpcWithDeadzone(
            npc.rig.root.rotation.y,
            pos.x - prevX,
            pos.z - prevZ,
            dt,
            8.0,
          );
          npc.animator.setState('walk');
        }
        npc.animator.update(dt);
        continue;
      }

      // 6. Normal Living Wedding Behavior State Machine (QUEUE_BUFFET, SIT_CHAIR, MINGLING, PHOTO_POSE, KRU_KATERING)
      if (brain.phase === 'acting') {
        brain.actionTimer -= dt;
        if (brain.activity === 'SIT_CHAIR' && brain.chairId !== null) {
          const ch = WEDDING_CHAIR_SPOTS[brain.chairId];
          if (ch) {
            pos.x = THREE.MathUtils.lerp(pos.x, ch.seatX, 1 - Math.exp(-10 * dt));
            pos.z = THREE.MathUtils.lerp(pos.z, ch.seatZ, 1 - Math.exp(-10 * dt));
          }
          npc.rig.root.rotation.y = shortestAngleLerp(
            npc.rig.root.rotation.y,
            brain.faceRotY,
            1 - Math.exp(-9 * dt),
          );
          npc.animator.setState('sit');
        } else {
          npc.rig.root.rotation.y = shortestAngleLerp(
            npc.rig.root.rotation.y,
            brain.faceRotY,
            1 - Math.exp(-7 * dt),
          );
          npc.animator.setState(brain.actionAnim);
        }

        if (brain.actionTimer <= 0) {
          // If standing up from a wedding chair, step cleanly back into the open aisle first!
          if (brain.activity === 'SIT_CHAIR' && brain.chairId !== null) {
            const ch = WEDDING_CHAIR_SPOTS[brain.chairId];
            if (ch) {
              pos.x = ch.approachX;
              pos.z = ch.approachZ;
            }
          }
          this.npcDirector.pickNextActivity(brain);
          npc.navigator.reset();
        }
      } else {
        const prevX = pos.x;
        const prevZ = pos.z;
        const st = npc.navigator.computeSteering(
          this.pathfinder,
          npc.id,
          pos.x,
          pos.z,
          brain.targetX,
          brain.targetZ,
          npc.moveSpeed,
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.65,
        );

        if (st === 'arrived') {
          brain.phase = 'acting';
          if (brain.activity === 'SIT_CHAIR' && brain.chairId !== null) {
            const ch = WEDDING_CHAIR_SPOTS[brain.chairId];
            if (ch) {
              pos.x = ch.seatX;
              pos.z = ch.seatZ;
            }
            npc.animator.setState('sit');
          } else {
            npc.animator.setState(brain.actionAnim);
          }
        } else if (st === 'stuck') {
          if (this.collision.getNearestWallNormal(pos.x, pos.z, this.wallNormScratch)) {
            const nudged = this.collision.resolveCircle(
              pos.x + this.wallNormScratch.x * 0.35,
              pos.z + this.wallNormScratch.z * 0.35,
              0.36,
              this.colScratch,
            );
            pos.x = nudged.x;
            pos.z = nudged.z;
            clampOutsidePelaminan(pos);
          }
          this.npcDirector.pickNextActivity(brain);
          npc.navigator.reset();
          npc.animator.setState('idle');
        } else {
          const res = this.collision.resolveCircle(
            pos.x + this.steerScratch.x * dt,
            pos.z + this.steerScratch.z * dt,
            0.36,
            this.colScratch,
          );
          pos.x = res.x;
          pos.z = res.z;
          clampOutsidePelaminan(pos);
          npc.rig.root.rotation.y = rotateNpcWithDeadzone(
            npc.rig.root.rotation.y,
            pos.x - prevX,
            pos.z - prevZ,
            dt,
            8.0,
          );
          npc.animator.setState('walk');
        }
      }

      npc.animator.update(dt);
    }

    // Host broadcasts compressed 15-NPC & objective snapshot at 8 Hz!
    if (!this.offlinePractice) {
      this.sync.broadcastHostNpcSnapshot({
        timeRemaining: this.timeRemaining,
        npcs: this.mpNpcs.map((n) => ({
          x: n.rig.root.position.x,
          z: n.rig.root.position.z,
          rotY: n.rig.root.rotation.y,
          animState: n.animator.getState(),
          skin: n.skin,
        })),
        objectives: this.objectives,
        whistleCharges: this.whistleCharges,
        blackoutRemaining: this.blackoutRemaining,
        remixRemaining: this.remixRemaining,
        mcEvent: this.mcEvent,
        mcEventRemaining: this.mcEventRemaining,
      });
    }

    // Check round timer expiry -> Staff WO wins!
    if (this.timeRemaining <= 0) {
      this.concludeMatchAsHost('wo', 'time_expired');
    }
  }

  /**
   * 60 FPS Entity Interpolation on remote clients for all 15 AI Guest NPCs!
   */
  private interpolateClientNpcs(dt: number, elapsed: number): void {
    const alpha = 1 - Math.exp(-11.5 * dt);
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const npc = this.mpNpcs[i];
      const pos = npc.rig.root.position;
      pos.x = THREE.MathUtils.lerp(pos.x, npc.targetX, alpha);
      pos.z = THREE.MathUtils.lerp(pos.z, npc.targetZ, alpha);
      if (npc.brain.angryTimer > 0) {
        npc.brain.angryTimer = Math.max(0, npc.brain.angryTimer - dt);
        pos.y = Math.abs(Math.sin(elapsed * 14.0 + i)) * 0.24;
      } else {
        pos.y = 0;
      }
      npc.rig.root.rotation.y = shortestAngleLerp(npc.rig.root.rotation.y, npc.targetRotY, alpha);
      npc.animator.setState(npc.targetAnim);
      npc.animator.update(dt);
    }
  }

  /**
   * 60 FPS Entity Interpolation for all remote players!
   */
  private interpolateRemotePlayers(dt: number, elapsed: number): void {
    const alpha = 1 - Math.exp(-13.0 * dt);
    for (const rp of this.remotePlayers.values()) {
      if (rp.catchGraceTimer > 0) {
        rp.catchGraceTimer = Math.max(0, rp.catchGraceTimer - dt);
        if (rp.catchGraceTimer === 0 && rp.isCaught) {
          rp.targetX = POS_SATPAM_POS.x + (Math.random() - 0.5) * 0.9;
          rp.targetZ = POS_SATPAM_POS.z + (Math.random() - 0.5) * 0.9;
          rp.rig.root.position.set(rp.targetX, 0, rp.targetZ);
        }
      }
      const pos = rp.rig.root.position;
      pos.x = THREE.MathUtils.lerp(pos.x, rp.targetX, alpha);
      pos.z = THREE.MathUtils.lerp(pos.z, rp.targetZ, alpha);
      rp.rig.root.rotation.y = shortestAngleLerp(rp.rig.root.rotation.y, rp.targetRotY, alpha);
      rp.animator.setState(rp.isCaught ? 'panic' : rp.animState);
      rp.animator.update(dt);

      if (rp.allyMarker) {
        rp.allyMarker.position.y = 1.68 + Math.sin(elapsed * 4.0) * 0.06;
        rp.allyMarker.rotation.y = elapsed * 2.0;
      }

      // Remote Staff WO 3D SpotLight Flashlight + Beam during CHAOS_BLACKOUT!
      const showFl = rp.role === 'wo' && this.isBlackoutActive();
      if (rp.woFlashlight) {
        rp.woFlashlight.visible = showFl;
      }
      if (rp.woFlashlightBeam) {
        rp.woFlashlightBeam.visible = showFl;
      }

      // Remote Penyusup subtle pocket steam wisps when loot is hidden in pocket!
      if (rp.pocketBulgeMesh && rp.pocketBulgeMesh.visible) {
        this.animatePocketSteam(rp.pocketBulgeMesh, elapsed);
      }
    }
  }

  private applyChaosEvent(pkt: MpChaosEventPacket): void {
    if (pkt.kind === 'CHAOS_DISCO') {
      this.remixRemaining = Math.max(this.remixRemaining, pkt.duration || 15.0);
      this.callbacks.onRemixStateChange(true);
      this.sound.playComicSfx('dangdut');
      this.callbacks.onCameraShake(0.22, 0.32);
      this.callbacks.onToast(
        '🪩 DANGDUT DISCO FEVER (15d)! Semua tamu menyerbu karpet merah & joget heboh!',
        'twist',
      );
      // Pop festive party bubbles on several AI NPCs!
      for (let i = 0; i < this.mpNpcs.length; i += 3) {
        const npc = this.mpNpcs[i];
        const line = DISCO_PARTY_BUBBLES[(i + Math.floor(this.elapsedSeconds)) % DISCO_PARTY_BUBBLES.length];
        this.emotes.spawnBubble(line, 'good', npc.rig.root, 3.6);
      }
    } else if (pkt.kind === 'CHAOS_BLACKOUT') {
      this.blackoutRemaining = Math.max(this.blackoutRemaining, pkt.duration || 12.0);
      this.callbacks.onBlackoutStateChange(true);
      this.sound.playPowerDown();
      this.callbacks.onCameraShake(0.24, 0.36);
      this.callbacks.onToast(
        '⚡ MATI LAMPU TOTAL (12d)! Senter Staff WO menyala — tamu panik gelap-gelapan!',
        'twist',
      );
      // Trigger panicking Indonesian NPC bubbles across the hall!
      for (let i = 0; i < this.mpNpcs.length; i += 2) {
        const npc = this.mpNpcs[i];
        const line = BLACKOUT_PANIC_BUBBLES[i % BLACKOUT_PANIC_BUBBLES.length];
        this.emotes.spawnBubble(line, 'alert', npc.rig.root, 3.6);
      }
    }
  }

  private spawnEvidenceClue(
    taskId: MpTaskId,
    playerId: string,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
  ): void {
    const len = Math.hypot(dirX, dirZ);
    const nx = len > 0.05 ? dirX / len : 0;
    const nz = len > 0.05 ? dirZ / len : 1;
    const vis = createEvidenceClueVisual(taskId, x, z, nx, nz);
    this.scene.add(vis.group);
    this.evidenceClues.push({
      id: `clue_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      taskId,
      playerId,
      x,
      z,
      dirX: nx,
      dirZ: nz,
      age: 0,
      maxAge: 25.0,
      directionSampled: false,
      highlightTimer: 0,
      group: vis.group,
      footprintsGroup: vis.footprintsGroup,
      beaconRing: vis.beaconRing,
      badgeSprite: vis.badgeSprite,
    });
  }

  private spawnDetectiveScanRing(x: number, z: number): void {
    const geo = new THREE.RingGeometry(0.45, 0.72, 36);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.06, z);
    this.scene.add(mesh);
    this.scanRings.push({ mesh, age: 0, maxAge: 0.95 });
  }

  private updateEvidenceCluesAndRings(dt: number, elapsed: number, localPos: THREE.Vector3): void {
    const localId = this.sync.getLocalPlayerId();
    for (let i = this.evidenceClues.length - 1; i >= 0; i--) {
      const c = this.evidenceClues[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.scene.remove(c.group);
        this.evidenceClues.splice(i, 1);
        continue;
      }

      // 1.5s after task completion, sample the ACTUAL direction the Penyusup ran!
      if (!c.directionSampled && c.age >= 1.5) {
        c.directionSampled = true;
        let px: number | null = null;
        let pz: number | null = null;
        if (c.playerId === localId) {
          px = localPos.x;
          pz = localPos.z;
        } else {
          const rp = this.remotePlayers.get(c.playerId);
          if (rp) {
            px = rp.rig.root.position.x;
            pz = rp.rig.root.position.z;
          }
        }
        if (px !== null && pz !== null) {
          const dx = px - c.x;
          const dz = pz - c.z;
          const len = Math.hypot(dx, dz);
          if (len > 0.6) {
            c.dirX = dx / len;
            c.dirZ = dz / len;
            c.footprintsGroup.rotation.y = Math.atan2(c.dirX, c.dirZ);
          }
        }
      }

      if (c.highlightTimer > 0) {
        c.highlightTimer = Math.max(0, c.highlightTimer - dt);
      }

      const highlighted = c.highlightTimer > 0.05;
      c.badgeSprite.visible = highlighted && this.localRole === 'wo';
      const ringMat = c.beaconRing.material as THREE.MeshBasicMaterial;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.0 + i);
      ringMat.opacity = highlighted ? 0.55 + pulse * 0.4 : 0.16;
      c.beaconRing.scale.setScalar(highlighted ? 1.15 + pulse * 0.2 : 0.9);

      c.footprintsGroup.children.forEach((child) => {
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (m) {
          m.opacity = highlighted ? 0.65 + pulse * 0.35 : this.localRole === 'wo' ? 0.14 : 0.08;
        }
      });

      const spark = c.group.getObjectByName('clue_spark');
      if (spark) {
        spark.rotation.y = elapsed * 6.0;
        spark.scale.setScalar(0.8 + pulse * 0.45);
      }
    }

    for (let i = this.scanRings.length - 1; i >= 0; i--) {
      const sr = this.scanRings[i];
      sr.age += dt;
      if (sr.age >= sr.maxAge) {
        this.scene.remove(sr.mesh);
        sr.mesh.geometry.dispose();
        (sr.mesh.material as THREE.Material).dispose();
        this.scanRings.splice(i, 1);
        continue;
      }
      const p = sr.age / sr.maxAge;
      const radiusScale = 1 + p * 14.5; // Expands smoothly out to ~10m!
      sr.mesh.scale.setScalar(radiusScale);
      (sr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.78;
    }
  }

  private animatePocketSteam(bulgeGroup: THREE.Group, elapsed: number): void {
    for (let i = 0; i < 3; i++) {
      const puff = bulgeGroup.getObjectByName(`steam_${i}`);
      if (!puff) continue;
      const phase = (elapsed * 0.9 + i * 0.33) % 1.0;
      puff.position.y = 0.28 + phase * 0.58;
      puff.position.x = 0.22 + Math.sin(elapsed * 3.0 + i * 2.1) * 0.06;
      const s = 0.7 + phase * 0.8;
      puff.scale.setScalar(s);
    }
  }

  private applyObjectiveAction(pkt: MpObjectiveActionPacket): void {
    const wasDone = this.objectives[pkt.taskId];
    this.objectives[pkt.taskId] = true;

    const st = this.statsMap.get(pkt.playerId);
    if (st && !wasDone) {
      st.tasksCompleted += 1;
      if (pkt.taskId === 'tupperware') {
        st.packedTupperware = true;
      }
    }

    // Spawn visible 25-second Evidence Clue Prop + escape direction footprints on the floor!
    const fallbackCoords: Record<MpTaskId, { x: number; z: number }> = {
      buffet: { x: -10.2, z: -1.8 },
      tupperware: { x: -23.5, z: -4.5 },
      sabotage: pkt.kind === 'organ' ? { x: 9.2, z: 6.2 } : { x: -14.2, z: -1.8 },
      zuppa: { x: 21.4, z: -10.6 },
    };
    const cx = typeof pkt.x === 'number' ? pkt.x : fallbackCoords[pkt.taskId].x;
    const cz = typeof pkt.z === 'number' ? pkt.z : fallbackCoords[pkt.taskId].z;
    this.spawnEvidenceClue(pkt.taskId, pkt.playerId, cx, cz, pkt.dirX ?? 0, pkt.dirZ ?? 1);

    // Pop crisp golden confetti + rising celebratory chime whenever a task is newly completed!
    if (!wasDone) {
      this.vfx.spawnConfettiBurst(new THREE.Vector3(cx, 0, cz), 26);
      this.sound.playTaskCompleteChime();
    }

    if (pkt.taskId !== 'sabotage' && !wasDone) {
      const labels: Record<MpTaskId, string> = {
        buffet: '🍢 Misi Prasmanan Selesai! (Jejak bumbu tertinggal 25d)',
        tupperware: '🥡 Tupperware Emak Terbungkus! Tekan [F] untuk sembunyikan di saku!',
        sabotage: '⚡ Sabotase Sukses!',
        zuppa: '🍲 Zuppa Soup Emas Dicuri! Tekan [F] untuk sembunyikan di saku!',
      };
      this.callbacks.onToast(labels[pkt.taskId], 'good');
    }

    if (!wasDone && this.areAllTasksCompleted()) {
      this.sound.playLockdownAlarm();
      this.callbacks.onToast(
        '🚪 SEMUA 4 MISI SELESAI! Penyusup segera kabur lewat Gapura Janur!',
        'twist',
      );
    }
  }

  private applyWhistleAction(pkt: MpWhistleActionPacket): void {
    const localId = this.sync.getLocalPlayerId();
    const isAuthority = this.offlinePractice || this.sync.isHost();

    if (pkt.hitKind === 'player') {
      this.sound.playWhistleBlast();
      this.sound.playCrowdGasp();
      const woStat = this.statsMap.get(pkt.woId);
      if (woStat) woStat.catchesMade += 1;
      const victimStat = this.statsMap.get(pkt.targetId);
      if (victimStat) victimStat.timesCaught += 1;

      if (pkt.woId === localId || pkt.targetId === localId) {
        // Dramatic 0.4s impact hit-stop + camera punch zoom!
        this.callbacks.onCatchImpact(0.4);
      }

      if (pkt.targetId === localId && !this.localIsCaught) {
        // 2-second dramatic "TERCYDUK!!" feedback before moving into Pos Satpam cage!
        this.localIsCaught = true;
        this.localCatchGraceTimer = 2.0;
        this.localMimicMode = false;
        this.callbacks.onCameraShake(0.32, 0.5);
        if (this.localRig) {
          this.vfx.spawnComicPopup('🚨 TERCYDUK!!', 'alert', this.localRig.root.position);
        }
        this.callbacks.onToast(
          '🚨 TERCYDUK!! Digelandang Staff WO ke Pos Satpam...',
          'twist',
        );
      } else {
        const rp = this.remotePlayers.get(pkt.targetId);
        if (rp) {
          rp.isCaught = true;
          rp.catchGraceTimer = 2.0;
          this.vfx.spawnComicPopup('🚨 TERCYDUK!!', 'alert', rp.rig.root.position);
          this.emotes.spawnBubble('😱 TERCYDUK!!', 'alert', rp.rig.root, 2.6);
        }
        const victimName = this.assignments[pkt.targetId]?.nickname ?? 'Penyusup';
        this.callbacks.onToast(`🚨 TERCYDUK!! ${victimName} digelandang ke Pos Satpam!`, 'good');
      }

      if (isAuthority) {
        this.checkAllPenyusupJailed();
      }
    } else if (pkt.hitKind === 'npc') {
      // Innocent AI NPC got whistled -> Lose 1 charge + 3s stun + pushback recoil + angry NPC + laughing crowd!
      this.sound.playBuffPenalty();
      const woStat = this.statsMap.get(pkt.woId);
      if (woStat) woStat.wrongWhistles += 1;

      if (typeof pkt.chargesLeft === 'number') {
        this.whistleCharges = Math.max(0, pkt.chargesLeft);
      } else {
        this.whistleCharges = Math.max(0, this.whistleCharges - 1);
      }

      let hitNpcPos: THREE.Vector3 | null = null;
      if (typeof pkt.npcIdx === 'number' && this.mpNpcs[pkt.npcIdx]) {
        const hitNpc = this.mpNpcs[pkt.npcIdx];
        hitNpcPos = hitNpc.rig.root.position;
        hitNpc.brain.angryTimer = 3.2;
        hitNpc.brain.reactLookX = pkt.x;
        hitNpc.brain.reactLookZ = pkt.z;
        this.emotes.spawnBubble('😡 HEH! SAYA KELUARGA MEMPELAI!', 'alert', hitNpc.rig.root, 3.6);

        // Make 2-3 nearby NPCs turn their heads to stare & laugh at the WO!
        let laughers = 0;
        for (let i = 0; i < this.mpNpcs.length && laughers < 3; i++) {
          if (i === pkt.npcIdx) continue;
          const other = this.mpNpcs[i];
          const d = Math.hypot(
            other.rig.root.position.x - hitNpcPos.x,
            other.rig.root.position.z - hitNpcPos.z,
          );
          if (d <= 9.5) {
            other.brain.laughTimer = 3.2;
            other.brain.reactLookX = pkt.x;
            other.brain.reactLookZ = pkt.z;
            const laughLine = LAUGH_WO_BUBBLES[laughers % LAUGH_WO_BUBBLES.length];
            this.emotes.spawnBubble(`😂 ${laughLine}`, 'warn', other.rig.root, 3.2);
            laughers++;
          }
        }
      }

      if (pkt.woId === localId) {
        this.localStunTimer = 3.0;
        this.callbacks.onCameraShake(0.28, 0.36);

        // Pushback recoil knocking the WO slightly backward away from the angry NPC!
        if (hitNpcPos) {
          const rx = pkt.x - hitNpcPos.x;
          const rz = pkt.z - hitNpcPos.z;
          const rLen = Math.hypot(rx, rz) || 1;
          this.callbacks.onLocalKnockback(rx / rLen, rz / rLen, 1.35);
        }

        if (this.localRig) {
          this.vfx.spawnComicPopup('🎺 SALAH ORANG!', 'alert', this.localRig.root.position);
        }
        // ONLY ONE crisp toast message (never duplicate stacked red banners!)
        this.callbacks.onToast(
          `😱 MAAF SALAH ORANG! Itu tamu asli! Stun 3d • Sisa Peluit: ${this.whistleCharges}/3`,
          'twist',
        );
      } else {
        const woRp = this.remotePlayers.get(pkt.woId);
        if (woRp) {
          this.emotes.spawnBubble('😰 MAAF SALAH ORANG!', 'warn', woRp.rig.root, 3.0);
        }
        this.callbacks.onToast(
          `😂 Staff WO salah tangkap tamu polos! (Sisa Peluit: ${this.whistleCharges}/3)`,
          'good',
        );
      }

      if (isAuthority && this.whistleCharges <= 0) {
        this.concludeMatchAsHost('penyusup', 'wo_out_of_charges');
      }
    }
  }

  private applyRescueAction(pkt: MpRescueActionPacket): void {
    const localId = this.sync.getLocalPlayerId();
    this.sound.playBuffPositive();

    const rescuerStat = this.statsMap.get(pkt.rescuerId);
    if (rescuerStat) rescuerStat.rescuesMade += 1;

    for (const rid of pkt.rescuedIds) {
      if (rid === localId && this.localIsCaught) {
        this.localIsCaught = false;
        this.localCatchGraceTimer = 0;
        this.callbacks.onLocalTeleport(POS_SATPAM_POS.x + 2.2, POS_SATPAM_POS.z, Math.PI);
        this.callbacks.onToast('🔓 BEBAS! Rekanmu membobol kunci Pos Satpam! Kabur!', 'good');
      } else {
        const rp = this.remotePlayers.get(rid);
        if (rp) {
          rp.isCaught = false;
          rp.catchGraceTimer = 0;
          rp.targetX = POS_SATPAM_POS.x + 2.2;
          rp.targetZ = POS_SATPAM_POS.z;
          this.emotes.spawnBubble('🔓 BEBAS!!', 'good', rp.rig.root, 2.5);
        }
      }
    }
    this.pendingAllJailedTimer = 0;

    if (pkt.rescuerId === localId) {
      this.callbacks.onToast('🔓 Pos Satpam berhasil dibobol! Rekanmu bebas!', 'good');
    } else if (!pkt.rescuedIds.includes(localId)) {
      this.callbacks.onToast('🚨 PERINGATAN! Pos Satpam dibobol Penyusup!', 'twist');
    }
  }

  private applyEscapeAction(pkt: MpEscapeActionPacket): void {
    const localId = this.sync.getLocalPlayerId();
    const st = this.statsMap.get(pkt.playerId);
    if (st) st.escaped = true;
    if (pkt.playerId === localId) {
      this.localEscaped = true;
    } else {
      const rp = this.remotePlayers.get(pkt.playerId);
      if (rp) rp.escaped = true;
    }

    if (this.offlinePractice || this.sync.isHost()) {
      this.concludeMatchAsHost('penyusup', 'penyusup_escaped');
    }
  }

  private areAllPenyusupCurrentlyJailed(): boolean {
    let totalPenyusup = 0;
    let jailedPenyusup = 0;

    if (this.localRole === 'penyusup') {
      totalPenyusup++;
      if (this.localIsCaught) jailedPenyusup++;
    }
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup') {
        totalPenyusup++;
        if (rp.isCaught) jailedPenyusup++;
      }
    }
    return totalPenyusup > 0 && jailedPenyusup >= totalPenyusup;
  }

  private checkAllPenyusupJailed(): void {
    if (this.areAllPenyusupCurrentlyJailed() && this.pendingAllJailedTimer <= 0) {
      // Wait 2.0s so the "TERTANGKAP WO!" feedback finishes cleanly before the MVP Awards screen!
      this.pendingAllJailedTimer = 2.0;
    }
  }

  private updateObjectiveBeacons(elapsed: number): void {
    const showForRole = this.localRole === 'penyusup' && !this.localIsCaught;
    const allDone = this.areAllTasksCompleted();

    for (let i = 0; i < this.objectiveBeacons.length; i++) {
      const b = this.objectiveBeacons[i];
      let shouldShow = false;
      if (showForRole) {
        if (b.key === 'escape') {
          shouldShow = allDone;
        } else {
          shouldShow = !this.objectives[b.key];
        }
      }
      b.group.visible = shouldShow;
      if (!shouldShow) continue;

      const bob = Math.sin(elapsed * 3.1 + i * 1.1) * 0.16;
      b.diamond.position.y = 2.18 + bob;
      b.diamond.rotation.y = elapsed * 2.2 + i;
      b.sprite.position.y = 2.82 + bob * 0.8;
      const ringPulse = 1 + Math.sin(elapsed * 3.6 + i) * 0.1;
      b.ring.scale.setScalar(ringPulse);
    }
  }

  private updateWoDangerProximity(localPos: THREE.Vector3, elapsed: number): void {
    let maxDanger = 0;
    const isActivePenyusup = this.localRole === 'penyusup' && !this.localIsCaught;

    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'wo') continue;

      let showWarn = false;
      if (isActivePenyusup) {
        const woPos = rp.rig.root.position;
        const dx = localPos.x - woPos.x;
        const dz = localPos.z - woPos.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= 7.0 && dist > 0.05) {
          const woFwdX = Math.sin(rp.rig.root.rotation.y);
          const woFwdZ = Math.cos(rp.rig.root.rotation.y);
          const dot = (dx * woFwdX + dz * woFwdZ) / dist;
          const lookingAtPlayer = dot >= 0.25 || dist <= 2.8;

          if (
            lookingAtPlayer &&
            this.collision.hasLineOfSight(woPos.x, woPos.z, localPos.x, localPos.z)
          ) {
            showWarn = true;
            const norm = THREE.MathUtils.clamp((7.0 - dist) / (7.0 - 1.8), 0.15, 1.0);
            if (norm > maxDanger) maxDanger = norm;
          }
        }
      }

      if (rp.dangerSprite) {
        rp.dangerSprite.visible = showWarn;
        if (showWarn) {
          const pulse = 0.66 + Math.sin(elapsed * 10.0) * 0.08;
          rp.dangerSprite.scale.set(pulse, pulse, 1);
          rp.dangerSprite.position.y = 1.92 + Math.sin(elapsed * 6.0) * 0.05;
        }
      }
    }

    this.woDangerIntensity = maxDanger;
  }

  private concludeMatchAsHost(winner: MpRole, reason: MpWinReason): void {
    if (this.matchEnded) return;
    this.matchEnded = true;

    const scoreboard = Array.from(this.statsMap.values());
    const awards = computeRoundComedyAwards(scoreboard);
    const packet: MpMatchEndPacket = {
      winner,
      reason,
      elapsedSeconds: this.elapsedSeconds,
      awards,
      scoreboard,
    };

    if (!this.offlinePractice) {
      this.sync.broadcastMatchEnd(packet);
    }

    this.sound.playWinFanfare(winner === this.localRole);
    this.callbacks.onMatchEnded(packet, this.offlinePractice);
  }

  // --- Offline Practice Bot AI (so both roles are immediately testable without .env) ---

  private initPracticeBots(): void {
    this.practiceBots = [];
    for (const rp of this.remotePlayers.values()) {
      const waypoints: Vec3[] =
        rp.role === 'wo'
          ? [
              { x: -8.5, y: 0, z: -2.0 },
              { x: 0.0, y: 0, z: -11.0 },
              { x: 16.5, y: 0, z: -4.0 },
              { x: -16.5, y: 0, z: -4.5 },
              { x: 0.0, y: 0, z: 7.5 },
            ]
          : [
              { x: -10.0, y: 0, z: 0.2 }, // Buffet
              { x: -22.5, y: 0, z: -4.5 }, // Tupperware
              { x: 20.5, y: 0, z: -10.5 }, // Zuppa
              { x: 0.0, y: 0, z: 12.2 }, // Gapura
            ];
      this.practiceBots.push({
        id: rp.id,
        role: rp.role,
        navigator: new NpcNavigator(),
        waypoints,
        wpIdx: 0,
        waitTimer: 0.8,
        whistleCd: 4.0,
        taskTimer: 22 + Math.random() * 16,
        alertState: 'patrol',
        windupTimer: 0,
        loseSightTimer: 0,
      });
    }
  }

  private updatePracticeBots(dt: number, localPos: THREE.Vector3): void {
    for (const bot of this.practiceBots) {
      const rp = this.remotePlayers.get(bot.id);
      if (!rp || rp.isCaught || rp.escaped) continue;

      if (bot.whistleCd > 0) bot.whistleCd = Math.max(0, bot.whistleCd - dt);

      const pos = rp.rig.root.position;
      const wp = bot.waypoints[bot.wpIdx];
      let targetX = wp.x;
      let targetZ = wp.z;
      let speed = bot.role === 'wo' ? 2.45 : MP_NPC_MIMIC_SPEED + 0.35;

      // Practice WO: Fair Alert -> 1.2s Wind-up ("HEH! MENCURIGAKAN!") -> Chase -> 1.8m Catch!
      if (bot.role === 'wo' && this.localRole === 'penyusup' && !this.localIsCaught) {
        const dx = localPos.x - pos.x;
        const dz = localPos.z - pos.z;
        const distToPlayer = Math.hypot(dx, dz);
        const hasLos =
          distToPlayer < 10.5 &&
          this.collision.hasLineOfSight(pos.x, pos.z, localPos.x, localPos.z);
        const looksSuspicious = !this.localMimicMode && distToPlayer < 8.0 && hasLos;

        if (bot.alertState === 'patrol') {
          if (looksSuspicious && bot.whistleCd <= 0) {
            bot.alertState = 'windup';
            bot.windupTimer = 1.2;
            bot.loseSightTimer = 0;
            this.sound.playAlert();
            this.emotes.spawnBubble('⚠️ HEH! MENCURIGAKAN!', 'alert', rp.rig.root, 2.2);
            this.callbacks.onToast('⚠️ Staff WO curiga padamu! Lari atau aktifkan Jalan Santai [C]!', 'twist');
          }
        } else if (bot.alertState === 'windup') {
          // Turn toward player during 1.2s reaction wind-up so player gets a fair head start!
          bot.windupTimer -= dt;
          rp.targetX = pos.x;
          rp.targetZ = pos.z;
          rp.targetRotY = Math.atan2(dx, dz);
          rp.animState = 'whistle';
          if (bot.windupTimer <= 0) {
            bot.alertState = 'chase';
          }
          continue;
        } else if (bot.alertState === 'chase') {
          if (hasLos && !(this.localMimicMode && distToPlayer > 4.5)) {
            bot.loseSightTimer = 0;
            targetX = localPos.x;
            targetZ = localPos.z;
            speed = 3.35; // Exciting chase! Player can sprint (6.05 m/s) & weave through chairs!

            if (distToPlayer <= 1.8 && bot.whistleCd <= 0) {
              bot.whistleCd = 5.5;
              bot.alertState = 'patrol';
              this.applyWhistleAction({
                woId: bot.id,
                hitKind: 'player',
                targetId: this.sync.getLocalPlayerId(),
                x: pos.x,
                z: pos.z,
                authoritative: true,
              });
              continue;
            }
          } else {
            bot.loseSightTimer += dt;
            if (bot.loseSightTimer >= 2.2 || distToPlayer > 10.5) {
              bot.alertState = 'patrol';
              this.emotes.spawnBubble('❓ Lah, ke mana orang tadi?', 'cream', rp.rig.root, 2.2);
            }
          }
        }
      }

      // Practice Penyusup bots complete tasks slowly when local player is Staff WO
      if (bot.role === 'penyusup' && this.localRole === 'wo') {
        bot.taskTimer -= dt;
        if (bot.taskTimer <= 0) {
          bot.taskTimer = 28 + Math.random() * 14;
          const nextTask = (['buffet', 'tupperware', 'sabotage', 'zuppa'] as MpTaskId[]).find(
            (t) => !this.objectives[t],
          );
          if (nextTask) {
            const kind = nextTask === 'sabotage' ? (Math.random() < 0.5 ? 'organ' : 'fuse') : undefined;
            this.applyObjectiveAction({
              taskId: nextTask,
              playerId: bot.id,
              kind,
              x: pos.x,
              z: pos.z,
              dirX: Math.sin(rp.rig.root.rotation.y),
              dirZ: Math.cos(rp.rig.root.rotation.y),
            });
            if (nextTask === 'sabotage') {
              this.applyChaosEvent({
                kind: kind === 'organ' ? 'CHAOS_DISCO' : 'CHAOS_BLACKOUT',
                duration: kind === 'organ' ? 15 : 12,
                triggeredBy: bot.id,
              });
            }
          } else if (Math.hypot(pos.x, pos.z - 12.6) < 2.5) {
            this.applyEscapeAction({ playerId: bot.id, authoritative: true });
          }
        }
      }

      if (bot.waitTimer > 0) {
        bot.waitTimer -= dt;
        rp.animState = 'idle';
      } else {
        const prevX = pos.x;
        const prevZ = pos.z;
        const st = bot.navigator.computeSteering(
          this.pathfinder,
          bot.id,
          pos.x,
          pos.z,
          targetX,
          targetZ,
          speed,
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.8,
        );
        if (st === 'arrived' || st === 'stuck') {
          bot.wpIdx = (bot.wpIdx + 1) % bot.waypoints.length;
          bot.waitTimer = 1.6;
          rp.animState = 'idle';
        } else {
          const res = this.collision.resolveCircle(
            pos.x + this.steerScratch.x * dt,
            pos.z + this.steerScratch.z * dt,
            0.38,
            this.colScratch,
          );
          clampOutsidePelaminan(res);
          rp.targetX = res.x;
          rp.targetZ = res.z;
          rp.targetRotY = rotateNpcWithDeadzone(
            rp.rig.root.rotation.y,
            res.x - prevX,
            res.z - prevZ,
            dt,
            8.0,
          );
          rp.animState = speed > 2.8 ? 'panic' : 'walk';
        }
      }
    }
  }

  // --- Setup & Teardown Helpers ---

  private resetSharedRoundState(): void {
    this.objectives = {
      buffet: false,
      tupperware: false,
      sabotage: false,
      zuppa: false,
    };
    this.whistleCharges = this.maxWhistleCharges;
    this.blackoutRemaining = 0;
    this.remixRemaining = 0;
    this.mcEvent = null;
    this.mcEventRemaining = 0;
    this.nextMcCooldown = 32;
    this.localIsCaught = false;
    this.localCatchGraceTimer = 0;
    this.pendingAllJailedTimer = 0;
    this.woDangerIntensity = 0;
    this.localEscaped = false;
    this.localMimicMode = false;
    this.localSeatedChair = null;
    this.localCarriedLoot = 'none';
    this.localLootPocketed = false;
    this.localPocketBulgeMesh = null;
    this.localDetectiveCooldown = 0;
    this.localQuickChatCooldown = 0;
    this.fuseSabotageCooldown = 0;
    this.organSabotageCooldown = 0;
    this.localStunTimer = 0;
    this.localWhistleCooldown = 0;
    this.localHeldItem = 'none';
    this.localHeldMesh = null;
    this.npcDirector.reset();
  }

  private setupLocalPlayer(assign: MpRoleAssignment, isFps: boolean): void {
    this.localRole = assign.role;
    this.localSkin = assign.skin;
    this.localNickname = assign.nickname;

    const rig = createCharacterForSkin(assign.role, assign.skin, assign.nickname);
    rig.setBodyVisible(!isFps);
    this.scene.add(rig.root);
    this.localRig = rig;
    this.localAnimator = new CharacterAnimator(rig, 'idle');

    if (assign.role === 'penyusup') {
      const bulge = createPocketBulgeVisual();
      rig.torso.add(bulge);
      this.localPocketBulgeMesh = bulge;
    }
  }

  private initStatsFromAssignments(): void {
    this.statsMap.clear();
    for (const [id, assign] of Object.entries(this.assignments)) {
      this.statsMap.set(id, {
        id,
        nickname: assign.nickname,
        role: assign.role,
        tasksCompleted: 0,
        packedTupperware: false,
        mimicSeconds: 0,
        catchesMade: 0,
        wrongWhistles: 0,
        rescuesMade: 0,
        timesCaught: 0,
        escaped: false,
      });
    }
  }

  private spawnRemotePlayers(localId: string): void {
    for (const [id, assign] of Object.entries(this.assignments)) {
      if (id === localId) continue;
      const rp = this.createRemotePlayerInstance(id, assign);
      this.remotePlayers.set(id, rp);
    }
  }

  private createRemotePlayerInstance(id: string, assign: MpRoleAssignment): MpRemotePlayer {
    const rig = createCharacterForSkin(assign.role, assign.skin, assign.nickname);
    const sp = this.getSpawnForAssignment(assign);
    rig.root.position.set(sp.x, 0, sp.z);
    this.scene.add(rig.root);

    // Subtle glowing diamond marker ONLY above teammates (NEVER reveal enemy Penyusup to Staff WO!)
    let allyMarker: THREE.Mesh | null = null;
    if (assign.role === this.localRole) {
      const mat = new THREE.MeshBasicMaterial({
        color: assign.role === 'wo' ? 0x52c4ff : 0x58e68f,
        transparent: true,
        opacity: 0.85,
      });
      allyMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mat);
      allyMarker.position.set(0, 1.68, 0);
      rig.root.add(allyMarker);
    }

    // Overhead ⚠️ warning indicator on enemy Staff WO (visible to Penyusup when WO is within 7m looking toward them!)
    let dangerSprite: THREE.Sprite | null = null;
    if (assign.role === 'wo' && this.localRole === 'penyusup') {
      dangerSprite = createWoDangerSprite();
      rig.root.add(dangerSprite);
    }

    // Attach crisp 3D SpotLight Flashlight + subtle visible beam cone to every remote Staff WO for CHAOS_BLACKOUT!
    let woFlashlight: THREE.SpotLight | null = null;
    let woFlashlightTarget: THREE.Object3D | null = null;
    let woFlashlightBeam: THREE.Mesh | null = null;
    if (assign.role === 'wo') {
      woFlashlight = new THREE.SpotLight(0xfff4d4, 5.2, 16, Math.PI / 6.5, 0.45, 1.5);
      woFlashlight.position.set(0.18, 1.05, 0.28);
      woFlashlight.castShadow = false;
      woFlashlightTarget = new THREE.Object3D();
      woFlashlightTarget.position.set(0.18, 0.45, 6.5);
      rig.root.add(woFlashlight, woFlashlightTarget);
      woFlashlight.target = woFlashlightTarget;
      woFlashlight.visible = false;

      const beamGeo = new THREE.CylinderGeometry(0.08, 0.85, 4.2, 12, 1, true);
      beamGeo.rotateX(Math.PI / 2);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfff5c0,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      woFlashlightBeam = new THREE.Mesh(beamGeo, beamMat);
      woFlashlightBeam.position.set(0.18, 0.98, 2.35);
      woFlashlightBeam.visible = false;
      rig.root.add(woFlashlightBeam);
    }

    // Subtle pocket bulge + steam visual for remote Penyusup when hiding loot in pocket!
    let pocketBulgeMesh: THREE.Group | null = null;
    if (assign.role === 'penyusup') {
      pocketBulgeMesh = createPocketBulgeVisual();
      rig.torso.add(pocketBulgeMesh);
    }

    return {
      id,
      nickname: assign.nickname,
      role: assign.role,
      skin: assign.skin,
      rig,
      animator: new CharacterAnimator(rig, 'idle'),
      heldItemType: 'none',
      heldMesh: null,
      allyMarker,
      dangerSprite,
      woFlashlight,
      woFlashlightTarget,
      woFlashlightBeam,
      pocketBulgeMesh,
      pocketLoot: false,
      disguiseId: 'batik_tamu',
      steamAccum: 0,
      targetX: sp.x,
      targetZ: sp.z,
      targetRotY: 0,
      animState: 'idle',
      isCaught: false,
      isMimic: false,
      escaped: false,
      initialized: false,
      catchGraceTimer: 0,
    };
  }

  private spawnFifteenAiNpcs(): void {
    this.npcDirector.reset();
    for (let i = 0; i < FIFTEEN_NPC_SPAWNS.length; i++) {
      const cfg = FIFTEEN_NPC_SPAWNS[i];
      const isKru = i >= 12;
      const rig = createCharacterForSkin(
        'penyusup',
        cfg.skin,
        isKru ? `Kru Katering #${i - 11}` : `TamuMP_${i + 1}`,
        isKru,
      );
      rig.root.position.set(cfg.x, 0, cfg.z);
      this.scene.add(rig.root);

      // Give the 3 Kru Katering NPCs a catering tray prop so walking into Dapur feels authentic!
      if (isKru) {
        const tray = this.createHeldPropMesh('food_plate');
        if (tray) {
          rig.heldItemSocket.add(tray);
        }
      }

      const id = `mp_npc_${i}`;
      const brain = this.npcDirector.createBrain(i, id);
      const animator = new CharacterAnimator(rig, 'walk', i * 0.55);
      const speedJitter = ((i % 4) - 1.5) * 0.1;
      this.mpNpcs.push({
        index: i,
        id,
        skin: cfg.skin,
        isKruKatering: isKru,
        rig,
        animator,
        navigator: new NpcNavigator(),
        brain,
        moveSpeed: isKru ? MP_NPC_MIMIC_SPEED + 0.25 + speedJitter : MP_NPC_MIMIC_SPEED + speedJitter,
        baseY: 0,
        targetX: cfg.x,
        targetZ: cfg.z,
        targetRotY: 0,
        targetAnim: 'walk',
      });
    }
  }

  private getSpawnForAssignment(assign: MpRoleAssignment): Vec3 {
    if (assign.role === 'wo') {
      return WO_SPAWNS[assign.spawnIdx % WO_SPAWNS.length];
    }
    return PENYUSUP_SPAWNS[assign.spawnIdx % PENYUSUP_SPAWNS.length];
  }

  private setRemoteHeldItem(rp: MpRemotePlayer, itemType: ItemType): void {
    if (rp.heldMesh) {
      rp.heldMesh.visible = false;
      rp.rig.heldItemSocket.remove(rp.heldMesh);
      rp.heldMesh = null;
    }
    if (itemType === 'none') {
      rp.rig.clearHeldItem();
    } else {
      const mesh = this.createHeldPropMesh(itemType);
      if (mesh) {
        rp.rig.heldItemSocket.add(mesh);
        rp.heldMesh = mesh;
      }
    }
    rp.heldItemType = itemType;
  }

  private createHeldPropMesh(itemType: ItemType): THREE.Group | null {
    if (itemType === 'food_plate') {
      const p = createProp('food_plate');
      p.scale.setScalar(0.5);
      p.position.set(0.02, -0.02, 0.08);
      return p;
    }
    if (itemType === 'sirup_glass') {
      const p = createProp('sirup_glass');
      p.scale.setScalar(0.48);
      p.position.set(0.0, -0.05, 0.05);
      return p;
    }
    if (itemType === 'zuppa_soup') {
      const p = createProp('zuppa_soup_bowl');
      p.scale.setScalar(0.52);
      p.position.set(0.02, -0.02, 0.08);
      return p;
    }
    if (itemType === 'kresek_loot') {
      const p = createProp('kresek_loot');
      p.scale.setScalar(0.5);
      p.position.set(0.0, -0.22, 0.02);
      return p;
    }
    return null;
  }

  private announceRoleStart(): void {
    if (this.localRole === 'wo') {
      this.callbacks.onToast(
        '🕶️ STAFF WO! Tekan [Q] Tanya Saksi untuk lacak jejak & [E] Peluit untuk tangkap Penyusup!',
        'twist',
      );
    } else {
      this.callbacks.onToast(
        '🥷 PENYUSUP! [C] Jalan Santai, [E] Duduk di Kursi, [F] Sembunyikan Barang, [5-8] Quick Chat!',
        'good',
      );
    }
  }

  private announceMcEvent(ev: McChaosEventId): void {
    if (ev === 'photo_session') {
      this.callbacks.onToast('📢 MC RESEPSI: Sesi Foto Bareng di Pelaminan! Semua tamu merapat!', 'default');
    } else if (ev === 'golden_spotlight') {
      this.callbacks.onToast('📢 MC RESEPSI: Lampu Sorot Tamu Beruntung! Hati-hati tersorot!', 'twist');
    } else {
      this.callbacks.onToast('📢 MC RESEPSI: Cek Katering Keliling di Prasmanan Barat!', 'default');
    }
  }

  private teardownEntities(): void {
    if (this.localRig) {
      this.scene.remove(this.localRig.root);
      this.localRig = null;
      this.localAnimator = null;
      this.localHeldMesh = null;
    }
    for (const npc of this.mpNpcs) {
      this.scene.remove(npc.rig.root);
    }
    this.mpNpcs.length = 0;

    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
    }
    this.remotePlayers.clear();

    for (const c of this.evidenceClues) {
      this.scene.remove(c.group);
    }
    this.evidenceClues.length = 0;

    for (const sr of this.scanRings) {
      this.scene.remove(sr.mesh);
      sr.mesh.geometry.dispose();
      (sr.mesh.material as THREE.Material).dispose();
    }
    this.scanRings.length = 0;

    this.npcDirector.reset();
    this.practiceBots = [];
    this.statsMap.clear();
  }
}
