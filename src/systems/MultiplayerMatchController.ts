import * as THREE from 'three';
import type {
  AnimationState,
  EmoteType,
  ItemType,
  PrisonerStatus,
  Vec3,
} from '../types/game.types';
import {
  CharacterAnimator,
  createCharacter,
  type CharacterRig,
} from '../graphics/CharacterFactory';
import { createProp } from '../graphics/PropFactory';
import type { CollisionSystem, CollisionResolution } from '../engine/CollisionSystem';
import type { PosSatpamHandle } from '../engine/MapBuilder';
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
import { MP_PENYUSUP_SPAWN_POINTS, MP_FAKE_NOISE_LURE_POINTS } from '../maps/kondangan.config';
import {
  computeRoundComedyAwards,
  MP_COUNTED_TASKS,
  MP_TASKS_REQUIRED,
  MP_QUICK_CHAT_LINES,
  type MpBlindPacket,
  type MpFakeNoisePingPacket,
  type DecodedNpcSnapshot,
  type MpChaosEventPacket,
  type MpDetectiveScanPacket,
  type MpEmoteBroadcastPacket,
  type MpEscapeActionPacket,
  type MpJailActionPacket,
  type MpLobbyPlayer,
  type MpLockpickNoisePingPacket,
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
  prisonerStatus: PrisonerStatus;
  timesJailed: number;
  carriedById: string | null;
  carryingTargetId: string | null;
  hasStolenKey: boolean;
  strugglePct: number;
  hasJailKey: boolean;
  keyRespawnTimer: number;
  stunUntil: number;
  grabImmunityTimer: number;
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
  prisonerStatus: PrisonerStatus;
  timesJailed: number;
  strugglePct: number;
  isCarryingPrisoner: boolean;
  hasStolenKey: boolean;
  hasJailKey: boolean;
  isBuronan: boolean;
  woNoisePingActive: boolean;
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
  /** Completed objectives among the 6 stations (Staff WO sees ONLY this number) */
  completedCount: number;
  requiredCount: number;
  /** Staff WO blind overlay state */
  blindKind: 'start' | 'drop' | null;
  blindRemaining: number;
  blindTotal: number;
  /** Penyusup fake-noise lure */
  fakeNoiseCooldown: number;
  /** Staff WO fake-noise alert (Suara Piring Pecah!) */
  woFakeNoiseActive: boolean;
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

/** Physical SW Pos Satpam Holding Cell coordinates (synced with KONDANGAN_MAP_CONFIG.posSatpam) */
export const POS_SATPAM_POS = new THREE.Vector3(-18.8, 0, 13.2);
export const POS_SATPAM_DROPOFF_POS = new THREE.Vector3(-15.5, 0, 13.2);
export const POS_SATPAM_GATE_POS = new THREE.Vector3(-17.15, 0, 13.2);
export const POS_SATPAM_RELEASE_POS = new THREE.Vector3(-15.45, 0, 13.2);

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

/** Minimum distance (m) a Penyusup spawn must keep from every Staff WO */
const MIN_FAR_SPAWN_DIST = 14.0;
/** Staff WO head-start blind at match start (s) */
export const MP_START_BLIND_SECONDS = 6.0;
/** Staff WO dizzy blind after a prisoner breaks free (s) */
export const MP_DROP_BLIND_SECONDS = 3.0;

/** World positions of the 6 objective stations (clues spawn beside these, never under the player's feet) */
const STATION_POS: Record<string, { x: number; z: number }> = {
  buffet: { x: -10.2, z: 0.7 },
  rendang: { x: -10.2, z: -4.1 },
  sirup: { x: 10.4, z: -6.1 },
  tupperware: { x: -23.4, z: -4.5 },
  souvenir: { x: 2.0, z: 11.0 },
  zuppa: { x: 21.0, z: -10.8 },
};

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
  if (taskId === 'buffet' || taskId === 'rendang') {
    // Spilled satay/rendang sauce puddle + messy dropped paper plates
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 14),
      new THREE.MeshStandardMaterial({
        color: taskId === 'rendang' ? 0x4f240e : 0x6e3a16,
        roughness: 0.35,
      }),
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
  } else if (taskId === 'sirup') {
    // Spilled pink cocopandan syrup puddle + tipped plastic cup
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 14),
      new THREE.MeshStandardMaterial({ color: 0xe64878, roughness: 0.22 }),
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.018;
    group.add(puddle);

    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.06, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe4ec, roughness: 0.3 }),
    );
    cup.rotation.z = Math.PI / 2.2;
    cup.position.set(0.2, 0.07, 0.12);
    group.add(cup);
  } else if (taskId === 'souvenir') {
    // Dropped golden ribbon & torn souvenir wrapping
    const wrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf0c24b, roughness: 0.45 }),
    );
    wrap.position.set(0.08, 0.025, 0.05);
    wrap.rotation.y = 0.6;
    group.add(wrap);

    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.02, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xd93848, roughness: 0.4 }),
    );
    ribbon.position.set(-0.1, 0.02, -0.08);
    ribbon.rotation.y = -0.5;
    group.add(ribbon);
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
      : taskId === 'rendang'
        ? '🔍 SISA RENDANG'
        : taskId === 'sirup'
          ? '🔍 TUMPAHAN SIRUP'
          : taskId === 'souvenir'
            ? '🔍 PITA SOUVENIR'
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
  key: MpTaskId | 'escape' | 'escape2';
  group: THREE.Group;
  diamond: THREE.Mesh;
  ring: THREE.Mesh;
  sprite: THREE.Sprite;
}

function buildObjectiveBeacons(): MpObjectiveBeacon[] {
  const specs: Array<{
    key: MpTaskId | 'escape' | 'escape2';
    x: number;
    z: number;
    label: string;
    colorHex: number;
    bgHex: string;
  }> = [
    { key: 'buffet', x: -10.8, z: 0.7, label: '⭐ SATE AYAM', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'rendang', x: -10.8, z: -4.1, label: '⭐ RENDANG', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'sirup', x: 11.3, z: -6.1, label: '⭐ ES SIRUP / BAKSO', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'tupperware', x: -24.2, z: -4.5, label: '⭐ TUPPERWARE', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'souvenir', x: 2.5, z: 11.4, label: '⭐ SOUVENIR VIP', colorHex: 0xffd24c, bgHex: 'rgba(61, 33, 16, 0.88)' },
    { key: 'zuppa', x: 21.8, z: -11.5, label: '⭐ ZUPPA EMAS', colorHex: 0xffdf4d, bgHex: 'rgba(122, 24, 38, 0.92)' },
    { key: 'escape', x: 0, z: 12.8, label: '🚪 GAPURA JANUR!', colorHex: 0x4be383, bgHex: 'rgba(20, 96, 52, 0.92)' },
    { key: 'escape2', x: 24.0, z: -16.5, label: '🚪 PINTU DARURAT!', colorHex: 0x4be383, bgHex: 'rgba(20, 96, 52, 0.92)' },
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

/**
 * Manages a complete Asymmetric Social-Stealth Multiplayer Round ("WO vs Penyusup"):
 * - 15 identical Batik/Kebaya AI Guest NPCs simulated by the Host & interpolated at 60 FPS on clients
 * - Physical SW Pos Satpam Holding Cell with animated Swing Gate, Padlock, Drop-Off Beacon & Cell Walkability
 * - Stage 1: Carry-to-Jail (75% WO speed) + MERONTA! wiggle struggle + Teammate Splash Rescue Assist
 * - Stage 2 (2+ Penyusup): Silent rear-belt key pickpocketing (ZERO alert to WO!) + 1.5s Key Jailbreak Unlock
 * - Stage 3 (1v1 / Solo Practice): 1st capture Tusuk Sate 3-Stage Lockpick Escape + KLANG! noise ping; 2nd capture = WO win
 * - Disconnect Safety: auto-releases carried prisoner if carrying WO disconnects!
 */
export class MultiplayerMatchController {
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionSystem;
  private readonly pathfinder: GridPathfinder;
  private readonly emotes: EmoteSystem;
  private readonly vfx: VFXManager;
  private readonly sound: SoundEngine;
  private readonly sync: SupabaseStateSync;
  private readonly posSatpam: PosSatpamHandle | null;
  private readonly callbacks: MpControllerCallbacks;

  private active = false;
  private offlinePractice = false;
  private matchEnded = false;
  private elapsedSeconds = 0;
  private timeRemaining = 240;

  // Local player MP identity & Carry/Jail/Key state
  private localRole: MpRole = 'penyusup';
  private localSkin = 0;
  private localNickname = 'Tamu';
  private localIsCaught = false;
  private localPrisonerStatus: PrisonerStatus = 'FREE';
  private localTimesJailed = 0;
  private localCarriedById: string | null = null;
  private localCarryingTargetId: string | null = null;
  private localStrugglePct = 0;
  private localHasStolenKey = false;
  private localHasJailKey = true;
  private localKeyRespawnTimer = 0;
  private localSpeedBoostTimer = 0;
  private localGrabImmunityTimer = 0;
  private woNoisePingTimer = 0;
  private gateBangCooldown = 0;
  private posSatpamGateOpen = false;
  private posSatpamGateAutoCloseTimer = 0;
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
  // DBD-style Staff WO blind phases (6s match-start headstart / 3s post-struggle dizzy)
  private blindTimer = 0;
  private blindTotal = 0;
  private blindKind: 'start' | 'drop' | null = null;
  // Penyusup "Lempar Piring" noise lure (25s cooldown) + WO-side alert
  private fakeNoiseCooldown = 0;
  private woFakeNoiseTimer = 0;
  private woFakeNoisePos: { x: number; z: number } | null = null;
  // Evidence clues are scheduled 5s AFTER a task completes (never under the player's feet)
  private readonly pendingClues: Array<{
    delay: number;
    taskId: MpTaskId;
    playerId: string;
    x: number;
    z: number;
    dirX: number;
    dirZ: number;
  }> = [];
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
    rendang: false,
    sirup: false,
    souvenir: false,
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
  private readonly objectiveBeacons: MpObjectiveBeacon[];

  // Scratch objects (zero per-frame allocs)
  private readonly neighborsScratch: SeparationNeighbor[] = [];
  private readonly steerScratch: Vec2Point = { x: 0, z: 0 };
  private readonly wallNormScratch: Vec2Point = { x: 0, z: 0 };
  private readonly colScratch: CollisionResolution = { x: 0, z: 0, collided: false };
  private readonly carrierSocketScratch = new THREE.Vector3();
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
    alertState: 'patrol' | 'windup' | 'chase' | 'carrying' | 'stunned';
    windupTimer: number;
    loseSightTimer: number;
    stunTimer: number;
    investigateJailTimer: number;
    lureTarget: { x: number; z: number } | null;
    lureTimer: number;
  }> = [];

  constructor(
    scene: THREE.Scene,
    collision: CollisionSystem,
    pathfinder: GridPathfinder,
    emotes: EmoteSystem,
    vfx: VFXManager,
    sound: SoundEngine,
    sync: SupabaseStateSync,
    posSatpam: PosSatpamHandle | null,
    callbacks: MpControllerCallbacks,
  ) {
    this.scene = scene;
    this.collision = collision;
    this.pathfinder = pathfinder;
    this.emotes = emotes;
    this.vfx = vfx;
    this.sound = sound;
    this.sync = sync;
    this.posSatpam = posSatpam;
    this.callbacks = callbacks;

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
      prisonerStatus: 'FREE',
      timesJailed: 0,
      strugglePct: 0,
      isCarryingPrisoner: false,
      hasStolenKey: false,
      hasJailKey: true,
      isBuronan: false,
      woNoisePingActive: false,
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
      completedCount: 0,
      requiredCount: MP_TASKS_REQUIRED,
      blindKind: null,
      blindRemaining: 0,
      blindTotal: 0,
      fakeNoiseCooldown: 0,
      woFakeNoiseActive: false,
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
    return this.localPrisonerStatus !== 'FREE';
  }

  public getLocalPrisonerStatus(): PrisonerStatus {
    return this.localPrisonerStatus;
  }

  public getLocalTimesJailed(): number {
    return this.localTimesJailed;
  }

  public getLocalStrugglePct(): number {
    return this.localStrugglePct;
  }

  public isLocalCarryingPrisoner(): boolean {
    return this.localRole === 'wo' && this.localCarryingTargetId !== null;
  }

  public getLocalHasStolenKey(): boolean {
    return this.localHasStolenKey;
  }

  public getLocalHasJailKey(): boolean {
    return this.localHasJailKey;
  }

  public getLocalSpeedMultiplier(): number {
    if (this.localRole === 'wo' && this.localCarryingTargetId !== null) {
      return 0.85; // 85% WO movement speed while carrying a prisoner!
    }
    if (this.localSpeedBoostTimer > 0.05) {
      return 1.35; // 2.0s speed boost after breaking free or escaping Pos Satpam!
    }
    return 1.0;
  }

  public getTotalPenyusupCount(): number {
    let total = this.localRole === 'penyusup' ? 1 : 0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup') total++;
    }
    return total;
  }

  public isSinglePenyusupMatch(): boolean {
    return this.getTotalPenyusupCount() <= 1;
  }

  public getPosSatpamHandle(): PosSatpamHandle | null {
    return this.posSatpam;
  }

  /**
   * Returns world-space carry socket coordinates & yaw when local player is being carried by a WO!
   */
  public getLocalCarrierTransform(): { pos: THREE.Vector3; yaw: number } | null {
    if (this.localPrisonerStatus !== 'CARRIED' || !this.localCarriedById) return null;
    const carrier = this.remotePlayers.get(this.localCarriedById);
    if (!carrier) return null;
    carrier.rig.root.updateMatrixWorld(true);
    carrier.rig.carrySocket.getWorldPosition(this.carrierSocketScratch);
    return { pos: this.carrierSocketScratch, yaw: carrier.rig.root.rotation.y };
  }

  /**
   * Stage 1: Penyusup rapid-tap MERONTA! wiggle struggle while CARRIED (~14 fast taps to hit 100%).
   */
  public tapLocalStruggle(): boolean {
    if (!this.active || this.matchEnded || this.localPrisonerStatus !== 'CARRIED') return false;
    // ~28 fast taps (~3.6% each) => ~9.5s of mashing to break free
    this.localStrugglePct = Math.min(100, this.localStrugglePct + 3.6);
    this.sound.playWiggleTick(this.localStrugglePct / 100);
    this.callbacks.onCameraShake(0.05, 0.09);

    if (this.localStrugglePct >= 100) {
      const woId = this.localCarriedById ?? '';
      const pkt: MpJailActionPacket = {
        kind: 'break_free',
        actorId: this.sync.getLocalPlayerId(),
        targetId: this.sync.getLocalPlayerId(),
        woId,
      };
      this.applyJailAction(pkt);
      if (!this.offlinePractice) {
        this.sync.broadcastJailAction(pkt);
        this.sync.broadcastBlind({ type: 'WO_DROP_BLIND', durationSec: MP_DROP_BLIND_SECONDS, woId });
      }
    }
    return true;
  }

  /**
   * Stage 1 Teammate Rescue Assist: Check if holding Es Sirup or Food Plate within <= 2.8m of a carrying WO!
   */
  public findSplashRescueTarget(localPos: THREE.Vector3): MpRemotePlayer | null {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localPrisonerStatus !== 'FREE') {
      return null;
    }
    if (this.localCarriedLoot !== 'sirup_glass' && this.localCarriedLoot !== 'food_plate') {
      return null;
    }
    let best: MpRemotePlayer | null = null;
    let bestDist = 2.8;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'wo' || !rp.carryingTargetId) continue;
      const d = Math.hypot(rp.rig.root.position.x - localPos.x, rp.rig.root.position.z - localPos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = rp;
      }
    }
    return best;
  }

  public triggerSplashRescue(localPos: THREE.Vector3): boolean {
    const targetWo = this.findSplashRescueTarget(localPos);
    if (!targetWo || !targetWo.carryingTargetId) return false;

    // Consume Es Sirup / Food Plate
    this.localCarriedLoot = 'none';
    this.localLootPocketed = false;
    this.syncLocalVisibleHeldProp();

    const pkt: MpJailActionPacket = {
      kind: 'splash_rescue',
      actorId: this.sync.getLocalPlayerId(),
      targetId: targetWo.carryingTargetId,
      woId: targetWo.id,
      x: targetWo.rig.root.position.x,
      z: targetWo.rig.root.position.z,
    };
    this.applyJailAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastJailAction(pkt);
      this.sync.broadcastBlind({
        type: 'WO_DROP_BLIND',
        durationSec: MP_DROP_BLIND_SECONDS,
        woId: targetWo.id,
      });
    }
    return true;
  }

  /**
   * Stage 2 (Multiplayer >= 2 Penyusup): Find a Staff WO with rear-belt key within <= 2.2m
   * while local Penyusup is positioned strictly inside the WO's 120-degree rear arc!
   */
  public findPickpocketTargetWo(localPos: THREE.Vector3): MpRemotePlayer | null {
    if (
      !this.active ||
      this.matchEnded ||
      this.localRole !== 'penyusup' ||
      this.localPrisonerStatus !== 'FREE' ||
      this.localHasStolenKey
    ) {
      return null;
    }
    const now = performance.now();
    let best: MpRemotePlayer | null = null;
    let bestDist = 2.2;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'wo' || !rp.hasJailKey || now < rp.stunUntil) continue;
      const wx = rp.rig.root.position.x;
      const wz = rp.rig.root.position.z;
      const dx = localPos.x - wx;
      const dz = localPos.z - wz;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist || dist < 0.15) continue;

      // 120-degree rear arc check: dot(dirFromWoToPlayer, woForward) <= -cos(60deg) = -0.5!
      const woFwdX = Math.sin(rp.rig.root.rotation.y);
      const woFwdZ = Math.cos(rp.rig.root.rotation.y);
      const dot = (dx * woFwdX + dz * woFwdZ) / dist;
      if (dot <= -0.5) {
        bestDist = dist;
        best = rp;
      }
    }
    return best;
  }

  /**
   * CRITICAL "ACT NORMAL" TWIST: Silently steals the WO's rear-belt key!
   * Plays soft cheeky jingle ONLY for the pickpocket player — ZERO alert/popup/sound to the WO!
   */
  public completeSilentKeyPickpocket(woId: string): boolean {
    const wo = this.remotePlayers.get(woId);
    if (!wo || !wo.hasJailKey || this.localHasStolenKey) return false;

    this.localHasStolenKey = true;
    wo.hasJailKey = false;
    wo.rig.setJailKeyVisible(false);
    this.sound.playKeyJingle();
    if (this.localRig) {
      this.vfx.spawnComicPopup('🔑 KUNCI DICOPET!', 'gold', this.localRig.root.position);
    }
    this.callbacks.onToast(
      '🔑 Ssst! Kunci Pos Satpam berhasil dicopet diam-diam! Staff WO tidak sadar!',
      'good',
    );

    const pkt: MpJailActionPacket = {
      kind: 'pickpocket_silent',
      actorId: this.sync.getLocalPlayerId(),
      woId,
    };
    if (!this.offlinePractice) {
      this.sync.broadcastJailAction(pkt);
    }
    return true;
  }

  /**
   * Stage 2: Penyusup holding the stolen key unlocks Pos Satpam gate (1.5s hold) -> releases ALL jailed teammates!
   */
  public triggerKeyJailbreakUnlock(): boolean {
    if (
      !this.active ||
      this.matchEnded ||
      this.localRole !== 'penyusup' ||
      this.localPrisonerStatus !== 'FREE' ||
      !this.localHasStolenKey
    ) {
      return false;
    }
    const jailedIds: string[] = [];
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup' && rp.prisonerStatus === 'JAILED') {
        jailedIds.push(rp.id);
      }
    }
    if (jailedIds.length === 0) return false;

    this.localHasStolenKey = false;
    const pkt: MpJailActionPacket = {
      kind: 'gate_unlock',
      actorId: this.sync.getLocalPlayerId(),
      rescuedIds: jailedIds,
    };
    this.applyJailAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastJailAction(pkt);
    }
    return true;
  }

  /**
   * Stage 3 (1v1 Online or Offline Practice): Lone Penyusup jailed for the 1st time can pick the lock with Tusuk Sate!
   */
  public canUseSoloLockpick(localPos: THREE.Vector3): boolean {
    if (
      !this.active ||
      this.matchEnded ||
      this.localRole !== 'penyusup' ||
      this.localPrisonerStatus !== 'JAILED' ||
      !this.isSinglePenyusupMatch() ||
      this.localTimesJailed !== 1
    ) {
      return false;
    }
    const gate = this.posSatpam?.config.gatePosition ?? POS_SATPAM_GATE_POS;
    return Math.hypot(localPos.x - gate.x, localPos.z - gate.z) <= 2.3;
  }

  /**
   * Stage 3: Missed Tusuk Sate skill-check -> loud KLANG! + LOCKPICK_NOISE_PING to Staff WO!
   */
  public reportLockpickNoiseMiss(localPos: THREE.Vector3): void {
    this.sound.playLockpickClang();
    this.posSatpam?.triggerGateBang();
    this.callbacks.onCameraShake(0.18, 0.25);

    const pkt: MpLockpickNoisePingPacket = {
      type: 'LOCKPICK_NOISE_PING',
      playerId: this.sync.getLocalPlayerId(),
      x: localPos.x,
      z: localPos.z,
    };
    if (!this.offlinePractice) {
      this.sync.broadcastLockpickNoisePing(pkt);
    } else {
      // Alert offline Practice WO bot to walk back toward Pos Satpam!
      for (const bot of this.practiceBots) {
        if (bot.role === 'wo' && bot.alertState !== 'carrying' && bot.alertState !== 'stunned') {
          bot.investigateJailTimer = 9.0;
          const rp = this.remotePlayers.get(bot.id);
          if (rp) {
            this.emotes.spawnBubble('🔊 Suara KLANG dari Pos Satpam?!', 'alert', rp.rig.root, 3.0);
          }
        }
      }
    }
  }

  /**
   * Stage 3: 3 successful Tusuk Sate skill-check hits -> pops Pos Satpam open & escapes as BURONAN!
   */
  public completeSoloLockpickEscape(): void {
    if (!this.active || this.matchEnded || this.localPrisonerStatus !== 'JAILED') return;
    const pkt: MpJailActionPacket = {
      kind: 'lockpick_escape',
      actorId: this.sync.getLocalPlayerId(),
      targetId: this.sync.getLocalPlayerId(),
    };
    this.applyJailAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastJailAction(pkt);
    }
  }

  /**
   * Allows jailed players walking inside Pos Satpam to bang loudly on the gate for comedic flair!
   */
  public triggerLocalGateBang(): void {
    if (!this.active || this.localPrisonerStatus !== 'JAILED' || this.gateBangCooldown > 0.05) return;
    this.gateBangCooldown = 1.6;
    this.sound.playGateBang();
    this.posSatpam?.triggerGateBang();
    if (this.localRig) {
      this.emotes.spawnBubble('💥 WOY BUKAIN DONG!!', 'warn', this.localRig.root, 2.2);
    }
    if (!this.offlinePractice) {
      this.sync.broadcastJailAction({
        kind: 'gate_bang',
        actorId: this.sync.getLocalPlayerId(),
      });
    }
  }

  /**
   * Disconnect Safety: If a carrying WO disconnects from Supabase Presence mid-carry,
   * immediately release the carried player back to FREE!
   */
  public handlePresenceRosterUpdate(players: readonly MpLobbyPlayer[]): void {
    if (!this.active || this.offlinePractice || this.matchEnded) return;
    const liveIds = new Set(players.map((p) => p.id));

    // Check if MY carrier disconnected!
    if (
      this.localPrisonerStatus === 'CARRIED' &&
      this.localCarriedById &&
      !liveIds.has(this.localCarriedById)
    ) {
      this.localPrisonerStatus = 'FREE';
      this.localIsCaught = false;
      this.localCarriedById = null;
      this.localStrugglePct = 0;
      this.localGrabImmunityTimer = 2.5;
      this.callbacks.onToast('⚡ Staff WO terputus — kamu langsung terlepas bebas!', 'good');
    }

    // Check if any remote carrier disconnected while carrying a remote player!
    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!liveIds.has(id) && rp.carryingTargetId) {
        const victim = this.remotePlayers.get(rp.carryingTargetId);
        if (victim && victim.prisonerStatus === 'CARRIED') {
          victim.prisonerStatus = 'FREE';
          victim.isCaught = false;
          victim.carriedById = null;
          victim.strugglePct = 0;
        }
        rp.carryingTargetId = null;
      }
    }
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

  // ---- Staff WO blind phases (DBD-style) ----
  private startBlind(kind: 'start' | 'drop', seconds: number): void {
    if (this.localRole !== 'wo') return;
    // Idempotent: never shorten an ongoing blind, never stack beyond the requested duration
    if (this.blindTimer >= seconds - 0.05 && this.blindKind === kind) return;
    this.blindKind = kind;
    this.blindTimer = Math.max(this.blindTimer, seconds);
    this.blindTotal = Math.max(this.blindTimer, seconds);
  }

  /** True while the local Staff WO is blinded (movement + camera locked at match start, movement locked after a drop). */
  public isLocalBlindLocked(): boolean {
    return this.localRole === 'wo' && this.blindTimer > 0.02;
  }

  /** Camera is only frozen during the match-start headstart blind. */
  public isLocalCameraLocked(): boolean {
    return this.localRole === 'wo' && this.blindKind === 'start' && this.blindTimer > 0.02;
  }

  /** Remaining seconds of the match-start headstart (host-side practice bots also respect it). */
  public isHeadstartActive(): boolean {
    return this.elapsedSeconds < MP_START_BLIND_SECONDS;
  }

  public handleIncomingBlind(pkt: MpBlindPacket): void {
    if (!this.active || this.matchEnded || this.localRole !== 'wo') return;
    if (pkt.type === 'START_BLIND') {
      // Late joiners / clock skew: only apply during the very start of the round
      if (this.elapsedSeconds <= MP_START_BLIND_SECONDS) {
        const remaining = Math.max(0, pkt.durationSec - this.elapsedSeconds);
        if (remaining > this.blindTimer) this.startBlind('start', remaining);
      }
    } else if (pkt.type === 'WO_DROP_BLIND') {
      if (!pkt.woId || pkt.woId === this.sync.getLocalPlayerId()) {
        this.startBlind('drop', pkt.durationSec || MP_DROP_BLIND_SECONDS);
      }
    }
  }

  /**
   * Penyusup "🔊 Lempar Piring / Umpan Suara" (G, 25s CD): throws a fake noise ping at a nearby opposite aisle/prop.
   */
  public triggerFakeNoiseLure(localPos: THREE.Vector3): boolean {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) return false;
    if (this.fakeNoiseCooldown > 0.05) {
      this.sound.playUiClick();
      this.callbacks.onToast(`⏳ Lempar Piring cooldown ${Math.ceil(this.fakeNoiseCooldown)}d lagi!`);
      return false;
    }
    // Choose a lure point 6..16m away, preferring the one pointing most away from the nearest WO
    const wos = this.collectWoPositions();
    let best: { x: number; z: number } | null = null;
    let bestScore = -Infinity;
    for (const p of MP_FAKE_NOISE_LURE_POINTS) {
      const d = Math.hypot(p.x - localPos.x, p.z - localPos.z);
      if (d < 6 || d > 16) continue;
      let nearestWo = Infinity;
      for (const w of wos) nearestWo = Math.min(nearestWo, Math.hypot(p.x - w.x, p.z - w.z));
      const score = (Number.isFinite(nearestWo) ? -nearestWo : 0) * 0.3 + Math.random() * 6 + d * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) {
      const a = Math.random() * Math.PI * 2;
      best = { x: localPos.x + Math.cos(a) * 9, z: localPos.z + Math.sin(a) * 9 };
    }
    const safe = this.collision.resolveCircle(best.x, best.z, 0.38, this.colScratch);
    this.fakeNoiseCooldown = 25.0;
    this.sound.playLockpickClang();
    this.callbacks.onToast('🔊 Piring dilempar! Staff WO bakal ngecek ke sana — kabur ke arah lain!', 'good');
    const pkt: MpFakeNoisePingPacket = {
      type: 'FAKE_NOISE_PING',
      playerId: this.sync.getLocalPlayerId(),
      x: Math.round(safe.x * 100) / 100,
      z: Math.round(safe.z * 100) / 100,
    };
    if (!this.offlinePractice) {
      this.sync.broadcastFakeNoisePing(pkt);
    } else {
      this.handleIncomingFakeNoisePing(pkt, true);
    }
    return true;
  }

  public handleIncomingFakeNoisePing(pkt: MpFakeNoisePingPacket, force = false): void {
    if (!this.active || this.matchEnded) return;
    if (this.localRole !== 'wo' && !force) return;
    if (this.localRole === 'wo') {
      this.woFakeNoiseTimer = 5.0;
      this.woFakeNoisePos = { x: pkt.x, z: pkt.z };
      this.sound.playLockpickClang();
      this.emotes.spawnBubble('🔊 Suara Piring Pecah!', 'alert', new THREE.Vector3(pkt.x, 0, pkt.z), 3.0);
      this.callbacks.onToast('🔊 Suara Piring Pecah! Cek arah sana!', 'twist');
    }
    // Offline practice: lure the bot WO toward the noise
    if (this.offlinePractice) {
      for (const bot of this.practiceBots) {
        if (bot.role === 'wo' && bot.alertState === 'patrol') {
          bot.lureTarget = { x: pkt.x, z: pkt.z };
          bot.lureTimer = 7.0;
        }
      }
    }
  }

  /** Fake-noise target for the WO HUD arrow (null when inactive). */
  public getWoFakeNoiseTarget(): { x: number; z: number } | null {
    return this.woFakeNoiseTimer > 0.05 ? this.woFakeNoisePos : null;
  }

  public getFakeNoiseCooldown(): number {
    return this.fakeNoiseCooldown;
  }

  public getLocalCarryDropTarget(): THREE.Vector3 {
    const d = this.posSatpam?.config.dropOffPosition ?? POS_SATPAM_DROPOFF_POS;
    return new THREE.Vector3(d.x, 0, d.z);
  }

  public isLocalMimicMode(): boolean {
    return this.localMimicMode && this.localRole === 'penyusup';
  }

  public isLocalSeated(): boolean {
    return this.localSeatedChair !== null;
  }

  public getLocalSeatedFaceRotY(): number | null {
    return this.localSeatedChair ? this.localSeatedChair.faceRotY : null;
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
        witnessText = `Meja Sate Ayam diacak-acak! Tadi dia lari ke arah ${escapeZone}!`;
      } else if (nearestClue.taskId === 'rendang') {
        witnessText = `Rendang ludes diserbu! Tadi dia lari ke arah ${escapeZone}!`;
      } else if (nearestClue.taskId === 'sirup') {
        witnessText = `Es Sirup / Bakso tumpah di timur! Pelakunya ke arah ${escapeZone}!`;
      } else if (nearestClue.taskId === 'souvenir') {
        witnessText = `Kotak Souvenir VIP diembat! Tadi dia kabur ke arah ${escapeZone}!`;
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

  /** Number of completed objectives among the 6 stations (sabotage does NOT count). */
  public getCompletedCount(): number {
    let n = 0;
    for (const t of MP_COUNTED_TASKS) if (this.objectives[t]) n++;
    return n;
  }

  /** Any 4 out of 6 stations unlock BOTH escape exits. */
  public areAllTasksCompleted(): boolean {
    return this.getCompletedCount() >= MP_TASKS_REQUIRED;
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
      if (rp.role === 'penyusup' && rp.prisonerStatus === 'JAILED') count++;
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
    let jailed = this.localRole === 'penyusup' && this.localPrisonerStatus === 'JAILED' ? 1 : 0;
    let totalPenyusup = this.localRole === 'penyusup' ? 1 : 0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup') {
        totalPenyusup++;
        if (rp.prisonerStatus === 'JAILED') jailed++;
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
    this.hudScratch.isCaught = this.localPrisonerStatus !== 'FREE';
    this.hudScratch.prisonerStatus = this.localPrisonerStatus;
    this.hudScratch.timesJailed = this.localTimesJailed;
    this.hudScratch.strugglePct = this.localStrugglePct;
    this.hudScratch.isCarryingPrisoner = this.localCarryingTargetId !== null;
    this.hudScratch.hasStolenKey = this.localHasStolenKey;
    this.hudScratch.hasJailKey = this.localHasJailKey;
    this.hudScratch.isBuronan =
      this.localRole === 'penyusup' && totalPenyusup <= 1 && this.localTimesJailed === 1 && this.localPrisonerStatus === 'FREE';
    this.hudScratch.woNoisePingActive = this.woNoisePingTimer > 0.05;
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
    this.hudScratch.completedCount = this.getCompletedCount();
    this.hudScratch.requiredCount = MP_TASKS_REQUIRED;
    this.hudScratch.blindKind = this.blindTimer > 0.02 ? this.blindKind : null;
    this.hudScratch.blindRemaining = this.blindTimer;
    this.hudScratch.blindTotal = this.blindTotal;
    this.hudScratch.fakeNoiseCooldown = this.fakeNoiseCooldown;
    this.hudScratch.woFakeNoiseActive = this.woFakeNoiseTimer > 0.05;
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
    this.posSatpam?.setGateOpen(false);
    this.posSatpam?.setDropOffVisible(false);
    this.posSatpam?.setRescueHighlight(false);

    const sp = this.getSpawnForAssignment(myAssign, true);
    this.callbacks.onLocalTeleport(sp.x, sp.z, myAssign.role === 'wo' ? Math.PI : 0);

    // DBD-style headstart: Staff WO is blind & frozen while Penyusup disperse
    if (myAssign.role === 'wo') {
      this.startBlind('start', MP_START_BLIND_SECONDS);
    }
    if (this.sync.isHost()) {
      this.sync.broadcastBlind({ type: 'START_BLIND', durationSec: MP_START_BLIND_SECONDS });
    }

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
    this.posSatpam?.setGateOpen(false);
    this.posSatpam?.setDropOffVisible(false);
    this.posSatpam?.setRescueHighlight(false);

    const sp = this.getSpawnForAssignment(assignments[localId], true);
    this.callbacks.onLocalTeleport(sp.x, sp.z, role === 'wo' ? Math.PI : 0);
    if (role === 'wo') {
      this.startBlind('start', MP_START_BLIND_SECONDS);
    }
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
    this.localPrisonerStatus = 'FREE';
    this.localTimesJailed = 0;
    this.localCarriedById = null;
    this.localCarryingTargetId = null;
    this.localStrugglePct = 0;
    this.localHasStolenKey = false;
    this.localHasJailKey = true;
    this.localKeyRespawnTimer = 0;
    this.localSpeedBoostTimer = 0;
    this.localGrabImmunityTimer = 0;
    this.woNoisePingTimer = 0;
    this.localCatchGraceTimer = 0;
    this.pendingAllJailedTimer = 0;
    this.woDangerIntensity = 0;
    this.localEscaped = false;
    this.localMimicMode = false;
    this.localStunTimer = 0;
    this.blindTimer = 0;
    this.blindKind = null;
    this.woFakeNoiseTimer = 0;
    this.pendingClues.length = 0;
    this.blackoutRemaining = 0;
    this.remixRemaining = 0;
    this.mcEvent = null;
    this.posSatpam?.setGateOpen(false);
    this.posSatpam?.setDropOffVisible(false);
    this.posSatpam?.setRescueHighlight(false);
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
    if (this.localSpeedBoostTimer > 0) {
      this.localSpeedBoostTimer = Math.max(0, this.localSpeedBoostTimer - dt);
    }
    if (this.localGrabImmunityTimer > 0) {
      this.localGrabImmunityTimer = Math.max(0, this.localGrabImmunityTimer - dt);
    }
    if (this.woNoisePingTimer > 0) {
      this.woNoisePingTimer = Math.max(0, this.woNoisePingTimer - dt);
    }
    if (this.woFakeNoiseTimer > 0) {
      this.woFakeNoiseTimer = Math.max(0, this.woFakeNoiseTimer - dt);
      if (this.woFakeNoiseTimer === 0) this.woFakeNoisePos = null;
    }
    if (this.fakeNoiseCooldown > 0) {
      this.fakeNoiseCooldown = Math.max(0, this.fakeNoiseCooldown - dt);
    }
    if (this.blindTimer > 0) {
      this.blindTimer = Math.max(0, this.blindTimer - dt);
      if (this.blindTimer === 0) this.blindKind = null;
    }
    // Delayed Evidence Clues (spawn 5s AFTER task completion, beside the station)
    for (let ci = this.pendingClues.length - 1; ci >= 0; ci--) {
      const pc = this.pendingClues[ci];
      pc.delay -= dt;
      if (pc.delay <= 0) {
        this.pendingClues.splice(ci, 1);
        this.spawnEvidenceClue(pc.taskId, pc.playerId, pc.x, pc.z, pc.dirX, pc.dirZ);
      }
    }
    if (this.gateBangCooldown > 0) {
      this.gateBangCooldown = Math.max(0, this.gateBangCooldown - dt);
    }
    if (this.posSatpamGateAutoCloseTimer > 0) {
      this.posSatpamGateAutoCloseTimer = Math.max(0, this.posSatpamGateAutoCloseTimer - dt);
      if (this.posSatpamGateAutoCloseTimer === 0 && this.posSatpamGateOpen) {
        this.posSatpamGateOpen = false;
        this.posSatpam?.setGateOpen(false);
      }
    }
    // 10s WO belt key respawn timer after Pos Satpam unlock!
    if (this.localKeyRespawnTimer > 0) {
      this.localKeyRespawnTimer = Math.max(0, this.localKeyRespawnTimer - dt);
      if (this.localKeyRespawnTimer === 0 && this.localRole === 'wo' && !this.localHasJailKey) {
        this.localHasJailKey = true;
        this.localRig?.setJailKeyVisible(true);
        if (!this.offlinePractice) {
          this.sync.broadcastJailAction({
            kind: 'key_respawn',
            actorId: this.sync.getLocalPlayerId(),
            woId: this.sync.getLocalPlayerId(),
          });
        }
      }
    }
    // Slight struggle bar decay (~4.5%/s) while carried so rapid mashing (~14 fast taps / ~5.5s) feels tense!
    if (this.localPrisonerStatus === 'CARRIED' && this.localStrugglePct > 0) {
      this.localStrugglePct = Math.max(0, this.localStrugglePct - dt * 1.5);
    }

    // Check if local Staff WO carrying a prisoner reached Pos Satpam drop-off zone!
    if (this.localRole === 'wo' && this.localCarryingTargetId) {
      const dropPos = this.posSatpam?.config.dropOffPosition ?? POS_SATPAM_DROPOFF_POS;
      const dropRad = this.posSatpam?.config.dropOffRadius ?? 1.8;
      if (Math.hypot(localPos.x - dropPos.x, localPos.z - dropPos.z) <= dropRad) {
        const victimId = this.localCarryingTargetId;
        const victim = this.remotePlayers.get(victimId);
        const nextTimes = (victim?.timesJailed ?? 0) + 1;
        const pkt: MpJailActionPacket = {
          kind: 'lock_in',
          actorId: this.sync.getLocalPlayerId(),
          targetId: victimId,
          woId: this.sync.getLocalPlayerId(),
          timesJailed: nextTimes,
        };
        this.applyJailAction(pkt);
        if (!this.offlinePractice) {
          this.sync.broadcastJailAction(pkt);
        }
      }
    }

    // Tick Evidence Clue Props (25s lifetime, 1.5s escape direction sampling, WO scan highlight!) & Scan Rings
    this.updateEvidenceCluesAndRings(dt, elapsed, localPos);
    // Animate subtle pocket steam if local player has hidden loot in pocket
    if (this.localPocketBulgeMesh && this.localPocketBulgeMesh.visible) {
      this.animatePocketSteam(this.localPocketBulgeMesh, elapsed);
    }
    // Delayed all-jailed end check so players always get dramatic lock-in feedback!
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
    if (this.localRole === 'penyusup' && this.localPrisonerStatus === 'FREE' && this.localMimicMode) {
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
      this.localRig.contactShadow.visible =
        this.localPrisonerStatus !== 'CARRIED' && this.localRig.bodyPivot.visible;
      this.localRig.setJailKeyVisible(this.localRole === 'wo' && this.localHasJailKey);
      this.localAnimator.setState(localAnim);
      this.localAnimator.update(dt);
    }

    // Drive physical Pos Satpam Drop-Off Beacon (for carrying WO) & Rescue Highlight (when prisoners jailed)
    const someoneJailed = this.localPrisonerStatus === 'JAILED' || this.getJailedTeammatesCount() > 0;
    this.posSatpam?.setDropOffVisible(this.localRole === 'wo' && this.localCarryingTargetId !== null);
    this.posSatpam?.setRescueHighlight(
      someoneJailed && this.localRole === 'penyusup' && this.localPrisonerStatus === 'FREE',
    );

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
        isCaught: this.localPrisonerStatus === 'JAILED',
        isMimic: this.localMimicMode,
        escaped: this.localEscaped,
        skin: this.localSkin,
        pocketLoot: this.isLocalLootPocketed(),
        disguiseId: this.localDisguise,
        prisonerStatus: this.localPrisonerStatus,
        timesJailed: this.localTimesJailed,
        carriedById: this.localCarriedById,
        hasStolenKey: this.localHasStolenKey,
        strugglePct: this.localStrugglePct,
        hasJailKey: this.localHasJailKey,
        stunRemaining: this.localStunTimer,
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

    if (taskId !== 'sabotage' && this.objectives[taskId]) {
      this.callbacks.onToast('✅ Stasiun ini sudah selesai — cari stasiun lain!');
      return;
    }

    if (taskId === 'sabotage') {
      if (kind === 'organ') {
        if (this.organSabotageCooldown > 0.1) {
          this.sound.playUiClick();
          this.callbacks.onToast(
            `🔊 Organ Tunggal cooldown ${Math.ceil(this.organSabotageCooldown)} detik!`,
          );
          return;
        }
        this.organSabotageCooldown = 35.0;
      } else {
        if (this.fuseSabotageCooldown > 0.1) {
          this.sound.playUiClick();
          this.callbacks.onToast(
            `⚡ Panel Listrik cooldown ${Math.ceil(this.fuseSabotageCooldown)} detik!`,
          );
          return;
        }
        this.fuseSabotageCooldown = 35.0;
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
    if (this.isLocalBlindLocked()) return;
    if (this.localCarryingTargetId !== null) {
      this.callbacks.onToast('🏃 Bawa tahanan dulu ke Pos Satpam (arah Barat Daya)!', 'default');
      return;
    }
    if (this.localStunTimer > 0.05) {
      this.callbacks.onToast(`😵 Masih pusing (${Math.ceil(this.localStunTimer)}d)!`);
      return;
    }
    if (this.localWhistleCooldown > 0.05) return;
    if (this.whistleCharges <= 0) return;

    this.localWhistleCooldown = 1.1;
    const fwdX = Math.sin(lookYaw);
    const fwdZ = Math.cos(lookYaw);
    const playerMaxRange = 1.8;
    const npcMaxRange = 2.1;

    // 1. Check real FREE & non-immune Penyusup players first (1.8m catch range!)
    let bestPlayer: MpRemotePlayer | null = null;
    let bestPlayerScore = Infinity;
    for (const rp of this.remotePlayers.values()) {
      if (
        rp.role !== 'penyusup' ||
        rp.prisonerStatus !== 'FREE' ||
        rp.escaped ||
        rp.grabImmunityTimer > 0.05
      ) {
        continue;
      }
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
    rp.prisonerStatus = pkt.prisonerStatus;
    rp.timesJailed = pkt.timesJailed;
    rp.carriedById = pkt.carriedById;
    rp.hasStolenKey = pkt.hasStolenKey;
    rp.strugglePct = pkt.strugglePct;
    rp.hasJailKey = pkt.hasJailKey;
    rp.rig.setJailKeyVisible(rp.role === 'wo' && rp.hasJailKey);
    rp.stunUntil = pkt.stunUntil;
    rp.isCaught = pkt.prisonerStatus === 'JAILED';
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
    if (typeof snap.posSatpamGateOpen === 'boolean' && snap.posSatpamGateOpen !== this.posSatpamGateOpen) {
      this.posSatpamGateOpen = snap.posSatpamGateOpen;
      this.posSatpam?.setGateOpen(snap.posSatpamGateOpen);
    }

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

  public handleIncomingJailAction(pkt: MpJailActionPacket): void {
    if (!this.active || this.matchEnded) return;
    this.applyJailAction(pkt);
  }

  public handleIncomingLockpickNoisePing(_pkt: MpLockpickNoisePingPacket): void {
    if (!this.active || this.matchEnded) return;
    // Play metallic KLANG! & flash directional alert ONLY to Staff WO!
    if (this.localRole === 'wo') {
      this.sound.playLockpickClang();
      this.woNoisePingTimer = 4.5;
      this.callbacks.onToast('🔊 Suara logam KLANG! dari Pos Satpam! Cepat cek tahanan!', 'twist');
    }
  }

  public handleIncomingMatchEnd(pkt: MpMatchEndPacket): void {
    if (!this.active || this.matchEnded) return;
    this.matchEnded = true;
    this.sound.playWinFanfare(pkt.winner === this.localRole);
    this.callbacks.onMatchEnded(pkt, false);
  }

  public dispose(): void {
    this.teardownEntities();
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

    // Build separation neighbors pool (skip carried/jailed players so carrying WOs never repel off their own shoulder!)
    this.neighborsScratch.length = 0;
    if (this.localPrisonerStatus === 'FREE') {
      this.neighborsScratch.push({ id: this.sync.getLocalPlayerId(), x: localPos.x, z: localPos.z });
    }
    for (const rp of this.remotePlayers.values()) {
      if (rp.prisonerStatus !== 'FREE') continue;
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
        posSatpamGateOpen: this.posSatpamGateOpen,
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
    const localId = this.sync.getLocalPlayerId();
    const now = performance.now();

    for (const rp of this.remotePlayers.values()) {
      if (rp.grabImmunityTimer > 0) {
        rp.grabImmunityTimer = Math.max(0, rp.grabImmunityTimer - dt);
      }
      if (rp.keyRespawnTimer > 0) {
        rp.keyRespawnTimer = Math.max(0, rp.keyRespawnTimer - dt);
        if (rp.keyRespawnTimer === 0 && rp.role === 'wo') {
          rp.hasJailKey = true;
          rp.rig.setJailKeyVisible(true);
        }
      }

      // If this remote Penyusup is currently CARRIED by local WO or another remote WO, snap onto their carrySocket!
      if (rp.prisonerStatus === 'CARRIED' && rp.carriedById) {
        const carrierRig =
          rp.carriedById === localId
            ? this.localRig
            : this.remotePlayers.get(rp.carriedById)?.rig ?? null;
        if (carrierRig) {
          carrierRig.root.updateMatrixWorld(true);
          carrierRig.carrySocket.getWorldPosition(this.carrierSocketScratch);
          rp.rig.root.position.copy(this.carrierSocketScratch);
          rp.rig.root.rotation.y = carrierRig.root.rotation.y;
          rp.rig.contactShadow.visible = false;
          rp.animator.setState('carried');
          rp.animator.update(dt);
          if (rp.allyMarker) {
            rp.allyMarker.position.y = 1.15 + Math.sin(elapsed * 5.0) * 0.06;
            rp.allyMarker.rotation.y = elapsed * 2.5;
          }
          continue;
        }
      }

      rp.rig.contactShadow.visible = rp.rig.bodyPivot.visible;
      const pos = rp.rig.root.position;
      pos.x = THREE.MathUtils.lerp(pos.x, rp.targetX, alpha);
      pos.y = 0;
      pos.z = THREE.MathUtils.lerp(pos.z, rp.targetZ, alpha);
      rp.rig.root.rotation.y = shortestAngleLerp(rp.rig.root.rotation.y, rp.targetRotY, alpha);

      let resolvedAnim: AnimationState = rp.animState;
      if (rp.role === 'wo' && now < rp.stunUntil) {
        resolvedAnim = 'stunned';
      } else if (rp.role === 'wo' && rp.carryingTargetId) {
        resolvedAnim = 'carrying';
      }
      rp.animator.setState(resolvedAnim);
      rp.animator.update(dt);
      rp.rig.setJailKeyVisible(rp.role === 'wo' && rp.hasJailKey);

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

    // Evidence Clue is scheduled 5.0s AFTER completion and placed BESIDE the station (never under the player's feet)
    const stationBase =
      pkt.taskId === 'sabotage'
        ? pkt.kind === 'organ'
          ? { x: 9.2, z: 6.2 }
          : { x: -14.2, z: -1.8 }
        : STATION_POS[pkt.taskId];
    // Offset 1.1m toward the room centre so the mess sits next to the table, not on the player
    const toCx = -stationBase.x;
    const toCz = -stationBase.z;
    const toLen = Math.hypot(toCx, toCz) || 1;
    const cx = stationBase.x + (toCx / toLen) * 1.1;
    const cz = stationBase.z + (toCz / toLen) * 1.1;
    this.pendingClues.push({
      delay: 5.0,
      taskId: pkt.taskId,
      playerId: pkt.playerId,
      x: cx,
      z: cz,
      dirX: pkt.dirX ?? 0,
      dirZ: pkt.dirZ ?? 1,
    });

    // STRICT ROLE ISOLATION: Staff WO never receives Penyusup action toasts / VFX / chimes!
    const isPenyusupViewer = this.localRole === 'penyusup';

    if (!wasDone && isPenyusupViewer) {
      this.vfx.spawnConfettiBurst(new THREE.Vector3(stationBase.x, 0, stationBase.z), 18);
      this.sound.playTaskCompleteChime();
    }

    if (pkt.taskId !== 'sabotage' && !wasDone && isPenyusupViewer) {
      const labels: Record<MpTaskId, string> = {
        buffet: '🍢 Sate Ayam Beres!',
        rendang: '🍛 Rendang Beres!',
        sirup: '🍧 Es Sirup / Bakso Beres!',
        tupperware: '🥡 Tupperware Emak Terbungkus! Tekan [F] untuk sembunyikan di saku!',
        souvenir: '🎁 Kotak Souvenir VIP Diembat!',
        zuppa: '🍲 Zuppa Soup Emas Dicuri! Tekan [F] untuk sembunyikan di saku!',
        sabotage: '⚡ Sabotase Sukses!',
      };
      this.callbacks.onToast(
        `${labels[pkt.taskId]} (${this.getCompletedCount()}/${MP_TASKS_REQUIRED} — jejak muncul 5d lagi, cepat menjauh!)`,
        'good',
      );
    }

    if (!wasDone && this.areAllTasksCompleted() && this.getCompletedCount() === MP_TASKS_REQUIRED && isPenyusupViewer) {
      this.sound.playLockdownAlarm();
      this.callbacks.onToast(
        `🚪 ${MP_TASKS_REQUIRED}/6 MISI SELESAI! 2 PINTU KABUR TERBUKA: Gapura Janur (Selatan) & Pintu Darurat Samping (Timur Laut)!`,
        'twist',
      );
    }
  }

  private applyWhistleAction(pkt: MpWhistleActionPacket): void {
    const localId = this.sync.getLocalPlayerId();
    const isAuthority = this.offlinePractice || this.sync.isHost();

    if (pkt.hitKind === 'player') {
      // Stage 1: Replace instant-jail with physical GRAB & CARRY-TO-POS-SATPAM!
      const woStat = this.statsMap.get(pkt.woId);
      if (woStat) woStat.catchesMade += 1;
      const victimStat = this.statsMap.get(pkt.targetId);
      if (victimStat) victimStat.timesCaught += 1;

      this.applyJailAction({
        kind: 'grab',
        actorId: pkt.woId,
        targetId: pkt.targetId,
        woId: pkt.woId,
      });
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

  private applyJailAction(pkt: MpJailActionPacket): void {
    const localId = this.sync.getLocalPlayerId();
    const isAuthority = this.offlinePractice || this.sync.isHost();

    if (pkt.kind === 'grab') {
      const woId = pkt.woId ?? pkt.actorId;
      const targetId = pkt.targetId ?? '';
      if (!targetId) return;

      this.sound.playWhistleBlast();
      this.sound.playCrowdGasp();
      if (woId === localId || targetId === localId) {
        this.callbacks.onCatchImpact(0.28);
      }

      if (woId === localId) {
        this.localCarryingTargetId = targetId;
        this.callbacks.onToast(
          '🚨 TERTANGKAP! Bawa ke zona kuning POS SATPAM (Barat Daya) sebelum dia meronta!',
          'good',
        );
      } else {
        const woRp = this.remotePlayers.get(woId);
        if (woRp) woRp.carryingTargetId = targetId;
      }

      if (targetId === localId) {
        if (this.localSeatedChair) this.standUpFromChair(false);
        this.localPrisonerStatus = 'CARRIED';
        this.localIsCaught = true;
        this.localCarriedById = woId;
        this.localStrugglePct = 0;
        this.localMimicMode = false;
        this.syncLocalVisibleHeldProp();
        this.callbacks.onCameraShake(0.28, 0.42);
        if (this.localRig) {
          this.vfx.spawnComicPopup('🚨 DIGENDONG WO!', 'alert', this.localRig.root.position);
        }
        this.callbacks.onToast(
          '🚨 DIGENDONG WO! Tap cepat MERONTA! / Space sebelum sampai Pos Satpam!',
          'twist',
        );
      } else {
        const victim = this.remotePlayers.get(targetId);
        if (victim) {
          victim.prisonerStatus = 'CARRIED';
          victim.isCaught = true;
          victim.carriedById = woId;
          victim.strugglePct = 0;
          this.vfx.spawnComicPopup('🚨 DIGENDONG!', 'alert', victim.rig.root.position);
          this.emotes.spawnBubble('😱 LEPASIN WOI!!', 'alert', victim.rig.root, 2.5);
        }
        if (woId !== localId) {
          const victimName = this.assignments[targetId]?.nickname ?? 'Penyusup';
          if (this.localRole === 'penyusup') {
            this.callbacks.onToast(
              `🚨 ${victimName} sedang digendong WO! Siram pakai Es Sirup / Piring untuk menolong!`,
              'twist',
            );
          } else {
            this.callbacks.onToast(
              `🚨 Rekan WO sedang menggendong ${victimName} ke Pos Satpam!`,
              'good',
            );
          }
        }
      }
      return;
    }

    if (pkt.kind === 'break_free' || pkt.kind === 'splash_rescue') {
      const woId = pkt.woId ?? '';
      const targetId = pkt.targetId ?? pkt.actorId;
      const isSplash = pkt.kind === 'splash_rescue';

      if (isSplash) {
        this.sound.playSplashThrow();
      } else {
        this.sound.playBreakFree();
      }

      // Stun the carrying WO for 2.5s + knockback!
      const stunLabel = isSplash ? '😵 AW! LENGKET BANGET!' : '😵 AW! LICIN BANGET!';
      if (woId === localId) {
        this.localCarryingTargetId = null;
        this.localStunTimer = MP_DROP_BLIND_SECONDS;
        // DBD-style dizzy blind (3.0s): WO cannot see where the escaped Penyusup ran!
        this.startBlind('drop', MP_DROP_BLIND_SECONDS);
        this.callbacks.onCameraShake(0.3, 0.36);
        this.callbacks.onLocalKnockback(
          -Math.sin(this.localRig?.root.rotation.y ?? 0),
          -Math.cos(this.localRig?.root.rotation.y ?? 0),
          1.2,
        );
        if (this.localRig) {
          this.vfx.spawnComicPopup(stunLabel, 'alert', this.localRig.root.position);
        }
        this.callbacks.onToast(
          isSplash
            ? '🍧 DISIRAM REKANNYA! Tahanan lolos & kamu kena pusing 3d!'
            : '💥 AW! LICIN BANGET! Tahanan berhasil meronta lepas (Pusing 3d)!',
          'twist',
        );
      } else {
        const woRp = this.remotePlayers.get(woId);
        if (woRp) {
          woRp.carryingTargetId = null;
          woRp.stunUntil = performance.now() + 3000;
          this.emotes.spawnBubble(stunLabel, 'alert', woRp.rig.root, 2.8);
          this.vfx.spawnComicPopup(isSplash ? '🍧 SPLASH!' : '💥 LOLOS!', 'gold', woRp.rig.root.position);
        }
        // If offline practice AI WO bot, switch it to stunned state!
        const pBot = this.practiceBots.find((b) => b.id === woId);
        if (pBot) {
          pBot.alertState = 'stunned';
          pBot.stunTimer = 3.0;
          pBot.whistleCd = 4.0;
          pBot.navigator.reset();
        }
      }

      // Free the carried Penyusup with 2.0s speed boost + 3.0s grab immunity!
      const carrierPos =
        woId === localId
          ? this.localRig?.root.position
          : this.remotePlayers.get(woId)?.rig.root.position;
      const dropBaseX = carrierPos ? carrierPos.x : pkt.x ?? 0;
      const dropBaseZ = carrierPos ? carrierPos.z : pkt.z ?? 0;
      const safeDrop = this.collision.resolveCircle(dropBaseX + 1.05, dropBaseZ + 0.65, 0.38, this.colScratch);

      if (targetId === localId) {
        this.localPrisonerStatus = 'FREE';
        this.localIsCaught = false;
        this.localCarriedById = null;
        this.localStrugglePct = 0;
        this.localSpeedBoostTimer = 2.0;
        this.localGrabImmunityTimer = 3.0;
        this.syncLocalVisibleHeldProp();
        this.callbacks.onLocalTeleport(safeDrop.x, safeDrop.z, this.localRig?.root.rotation.y ?? 0);
        this.callbacks.onToast(
          isSplash
            ? '🍧 REKANMU MENYIRAM WO! Kamu bebas + Speed Boost 2d!'
            : '⚡ BERHASIL MERONTA! WO Stun 2.5d — KABUR! (Speed Boost 2d!)',
          'good',
        );
      } else {
        const victim = this.remotePlayers.get(targetId);
        if (victim) {
          victim.prisonerStatus = 'FREE';
          victim.isCaught = false;
          victim.carriedById = null;
          victim.strugglePct = 0;
          victim.grabImmunityTimer = 3.0;
          victim.targetX = safeDrop.x;
          victim.targetZ = safeDrop.z;
          victim.rig.root.position.set(safeDrop.x, 0, safeDrop.z);
          this.emotes.spawnBubble('💨 KABUUUR!!', 'good', victim.rig.root, 2.4);
        }
        if (pkt.actorId === localId && isSplash) {
          const st = this.statsMap.get(localId);
          if (st) st.rescuesMade += 1;
          this.callbacks.onToast('🍧 SPLASH TEPAT SASARAN! WO Stun 2.5d & rekanmu bebas!', 'good');
        }
      }
      return;
    }

    if (pkt.kind === 'lock_in') {
      const woId = pkt.woId ?? pkt.actorId;
      const targetId = pkt.targetId ?? '';
      if (!targetId) return;

      this.sound.playPadlockSlam();
      this.posSatpamGateOpen = false;
      this.posSatpam?.setGateOpen(false);
      this.posSatpam?.triggerGateBang();

      if (woId === localId) {
        this.localCarryingTargetId = null;
      } else {
        const woRp = this.remotePlayers.get(woId);
        if (woRp) woRp.carryingTargetId = null;
      }

      const cellSpawn = this.posSatpam?.config.cellSpawn ?? POS_SATPAM_POS;
      const jitterX = (Math.random() - 0.5) * 0.7;
      const jitterZ = (Math.random() - 0.5) * 0.7;

      if (targetId === localId) {
        this.localPrisonerStatus = 'JAILED';
        this.localIsCaught = true;
        this.localCarriedById = null;
        this.localStrugglePct = 0;
        this.localTimesJailed = typeof pkt.timesJailed === 'number' ? pkt.timesJailed : this.localTimesJailed + 1;
        this.syncLocalVisibleHeldProp();
        this.callbacks.onLocalTeleport(cellSpawn.x + jitterX, cellSpawn.z + jitterZ, Math.PI / 2);
        this.callbacks.onCameraShake(0.24, 0.32);

        if (this.isSinglePenyusupMatch() && this.localTimesJailed === 1) {
          this.callbacks.onToast(
            '🔒 DIKUNCI DI POS SATPAM! Dekati gerbang & pakai Tusuk Sate (CONGKEL GEMBOK) untuk kabur!',
            'twist',
          );
        } else if (this.isSinglePenyusupMatch() && this.localTimesJailed >= 2) {
          this.callbacks.onToast('🔒 TERTANGKAP KEDUA KALINYA! Masuk Lambe Kondangan!', 'twist');
        } else {
          this.callbacks.onToast(
            '🔒 DIKUNCI DI POS SATPAM! Tunggu rekanmu mencopet kunci sabuk WO!',
            'twist',
          );
        }
      } else {
        const victim = this.remotePlayers.get(targetId);
        if (victim) {
          victim.prisonerStatus = 'JAILED';
          victim.isCaught = true;
          victim.carriedById = null;
          victim.strugglePct = 0;
          victim.timesJailed = typeof pkt.timesJailed === 'number' ? pkt.timesJailed : victim.timesJailed + 1;
          victim.targetX = cellSpawn.x + jitterX;
          victim.targetZ = cellSpawn.z + jitterZ;
          victim.rig.root.position.set(victim.targetX, 0, victim.targetZ);
          this.emotes.spawnBubble('🔒 TOLONG COPET KUNCI WO!!', 'alert', victim.rig.root, 3.0);
        }
        const victimName = this.assignments[targetId]?.nickname ?? 'Penyusup';
        this.callbacks.onToast(
          woId === localId
            ? `🔒 ${victimName} berhasil dikunci di Pos Satpam!`
            : this.localRole === 'wo'
              ? `🔒 ${victimName} dikunci di Pos Satpam!`
              : `🔒 ${victimName} dikunci di Pos Satpam! Copet kunci di sabuk belakang WO untuk membebaskan!`,
          woId === localId || this.localRole === 'wo' ? 'good' : 'twist',
        );
      }

      if (isAuthority) {
        this.checkAllPenyusupJailed();
      }
      return;
    }

    if (pkt.kind === 'pickpocket_silent') {
      // CRITICAL "ACT NORMAL" TWIST: Silently sync stolen key — ZERO popup, ZERO SFX, ZERO alarm to the WO!
      const woId = pkt.woId ?? '';
      if (woId === localId) {
        this.localHasJailKey = false;
        this.localRig?.setJailKeyVisible(false);
        // INTENTIONALLY SILENT! WO receives ZERO toast, ZERO popup, ZERO sound!
      } else {
        const woRp = this.remotePlayers.get(woId);
        if (woRp) {
          woRp.hasJailKey = false;
          woRp.rig.setJailKeyVisible(false);
        }
      }
      const thief = this.remotePlayers.get(pkt.actorId);
      if (thief) thief.hasStolenKey = true;
      return;
    }

    if (pkt.kind === 'key_respawn') {
      const woId = pkt.woId ?? pkt.actorId;
      if (woId === localId) {
        this.localHasJailKey = true;
        this.localRig?.setJailKeyVisible(true);
      } else {
        const woRp = this.remotePlayers.get(woId);
        if (woRp) {
          woRp.hasJailKey = true;
          woRp.rig.setJailKeyVisible(true);
        }
      }
      return;
    }

    if (pkt.kind === 'gate_unlock') {
      this.sound.playPadlockOpen();
      this.posSatpamGateOpen = true;
      this.posSatpamGateAutoCloseTimer = 4.5;
      this.posSatpam?.setGateOpen(true);

      const rescuerStat = this.statsMap.get(pkt.actorId);
      if (rescuerStat) rescuerStat.rescuesMade += 1;
      const thief = this.remotePlayers.get(pkt.actorId);
      if (thief) thief.hasStolenKey = false;

      // Schedule 10-second belt key respawn on any WO whose key was stolen!
      if (this.localRole === 'wo' && !this.localHasJailKey) {
        this.localKeyRespawnTimer = 10.0;
      }
      for (const rp of this.remotePlayers.values()) {
        if (rp.role === 'wo' && !rp.hasJailKey) {
          rp.keyRespawnTimer = 10.0;
        }
      }

      const rel = this.posSatpam?.config.releasePosition ?? POS_SATPAM_RELEASE_POS;
      const ids = pkt.rescuedIds ?? [];
      for (const rid of ids) {
        if (rid === localId && this.localPrisonerStatus === 'JAILED') {
          this.localPrisonerStatus = 'FREE';
          this.localIsCaught = false;
          this.localGrabImmunityTimer = 2.5;
          this.localSpeedBoostTimer = 1.5;
          this.syncLocalVisibleHeldProp();
          this.callbacks.onLocalTeleport(rel.x, rel.z, Math.PI / 2);
          this.callbacks.onToast('🔓 BEBAS! Rekanmu membuka gembok Pos Satpam dengan kunci curian!', 'good');
        } else {
          const rp = this.remotePlayers.get(rid);
          if (rp && rp.prisonerStatus === 'JAILED') {
            rp.prisonerStatus = 'FREE';
            rp.isCaught = false;
            rp.grabImmunityTimer = 2.5;
            rp.targetX = rel.x;
            rp.targetZ = rel.z;
            rp.rig.root.position.set(rel.x, 0, rel.z);
            this.emotes.spawnBubble('🔓 BEBAS!!', 'good', rp.rig.root, 2.5);
          }
        }
      }
      this.pendingAllJailedTimer = 0;

      if (pkt.actorId === localId) {
        this.callbacks.onToast('🔓 Gembok Pos Satpam terbuka! Semua rekan bebas!', 'good');
      } else if (!ids.includes(localId)) {
        this.callbacks.onToast('🚨 POS SATPAM DIBUKA! Tahanan kabur!', 'twist');
      }
      return;
    }

    if (pkt.kind === 'lockpick_escape') {
      const targetId = pkt.targetId ?? pkt.actorId;
      this.sound.playPadlockOpen();
      this.posSatpamGateOpen = true;
      this.posSatpamGateAutoCloseTimer = 4.5;
      this.posSatpam?.setGateOpen(true);

      const rel = this.posSatpam?.config.releasePosition ?? POS_SATPAM_RELEASE_POS;
      if (targetId === localId) {
        this.localPrisonerStatus = 'FREE';
        this.localIsCaught = false;
        this.localGrabImmunityTimer = 2.5;
        this.localSpeedBoostTimer = 2.0;
        this.syncLocalVisibleHeldProp();
        this.callbacks.onLocalTeleport(rel.x, rel.z, Math.PI / 2);
        if (this.localRig) {
          this.vfx.spawnComicPopup('🍢 BURONAN!', 'gold', this.localRig.root.position);
        }
        this.callbacks.onToast(
          '🍢 GEMBOK JEBOL! Status: BURONAN (Kesempatan Terakhir!) — Lanjutkan misi!',
          'good',
        );
      } else {
        const rp = this.remotePlayers.get(targetId);
        if (rp) {
          rp.prisonerStatus = 'FREE';
          rp.isCaught = false;
          rp.grabImmunityTimer = 2.5;
          rp.targetX = rel.x;
          rp.targetZ = rel.z;
          rp.rig.root.position.set(rel.x, 0, rel.z);
          this.emotes.spawnBubble('🍢 KABUR PAKAI TUSUK SATE!', 'good', rp.rig.root, 2.8);
        }
        this.callbacks.onToast('🚨 Tahanan membobol gembok Pos Satpam pakai Tusuk Sate!', 'twist');
      }
      this.pendingAllJailedTimer = 0;
      return;
    }

    if (pkt.kind === 'gate_bang') {
      this.posSatpam?.triggerGateBang();
      const rp = this.remotePlayers.get(pkt.actorId);
      if (rp) {
        this.emotes.spawnBubble('💥 WOY BUKAIN DONG!!', 'warn', rp.rig.root, 2.2);
      }
    }
  }

  private applyRescueAction(pkt: MpRescueActionPacket): void {
    this.applyJailAction({
      kind: 'gate_unlock',
      actorId: pkt.rescuerId,
      rescuedIds: pkt.rescuedIds,
    });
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
    let loneTimesJailed = 0;

    if (this.localRole === 'penyusup') {
      totalPenyusup++;
      if (this.localPrisonerStatus === 'JAILED') {
        jailedPenyusup++;
        loneTimesJailed = this.localTimesJailed;
      }
    }
    for (const rp of this.remotePlayers.values()) {
      if (rp.role === 'penyusup') {
        totalPenyusup++;
        if (rp.prisonerStatus === 'JAILED') {
          jailedPenyusup++;
          loneTimesJailed = rp.timesJailed;
        }
      }
    }
    if (totalPenyusup === 0) return false;
    // Stage 3 rule: In 1v1 / Solo Practice (only 1 Penyusup), NEVER end on 1st capture — require 2nd lock-in!
    if (totalPenyusup === 1) {
      return jailedPenyusup >= 1 && loneTimesJailed >= 2;
    }
    // Stage 2 rule: In 2+ Penyusup multiplayer, WO wins ONLY when ALL active Penyusup are simultaneously JAILED!
    return jailedPenyusup >= totalPenyusup;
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
        if (b.key === 'escape' || b.key === 'escape2') {
          shouldShow = allDone;
        } else if (b.key === 'sabotage') {
          shouldShow = false;
        } else {
          // Hide a station beacon once that station is done
          shouldShow = !this.objectives[b.key] && !allDone;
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
        stunTimer: 0,
        investigateJailTimer: 0,
        lureTarget: null,
        lureTimer: 0,
      });
    }
  }

  private updatePracticeBots(dt: number, localPos: THREE.Vector3): void {
    const dropPos = this.posSatpam?.config.dropOffPosition ?? POS_SATPAM_DROPOFF_POS;

    for (const bot of this.practiceBots) {
      const rp = this.remotePlayers.get(bot.id);
      if (!rp || rp.prisonerStatus !== 'FREE' || rp.escaped) continue;

      if (bot.whistleCd > 0) bot.whistleCd = Math.max(0, bot.whistleCd - dt);
      if (bot.investigateJailTimer > 0) bot.investigateJailTimer = Math.max(0, bot.investigateJailTimer - dt);

      const pos = rp.rig.root.position;

      // 6s match-start headstart: practice WO bot stands still while Penyusup disperse
      if (bot.role === 'wo' && this.elapsedSeconds < MP_START_BLIND_SECONDS) {
        rp.targetX = pos.x;
        rp.targetZ = pos.z;
        rp.animState = 'idle';
        continue;
      }
      if (bot.lureTimer > 0) {
        bot.lureTimer = Math.max(0, bot.lureTimer - dt);
        if (bot.lureTimer === 0) bot.lureTarget = null;
      }
      const wp = bot.waypoints[bot.wpIdx];
      let targetX = wp.x;
      let targetZ = wp.z;
      let speed = bot.role === 'wo' ? 2.45 : MP_NPC_MIMIC_SPEED + 0.35;

      // Practice WO Stunned after player breaks free via MERONTA!
      if (bot.role === 'wo' && bot.alertState === 'stunned') {
        bot.stunTimer = Math.max(0, bot.stunTimer - dt);
        rp.targetX = pos.x;
        rp.targetZ = pos.z;
        rp.animState = 'stunned';
        if (bot.stunTimer <= 0) {
          bot.alertState = 'patrol';
          rp.stunUntil = 0;
        }
        continue;
      }

      // Practice WO Carrying player via A* at 75% speed (2.25 m/s) straight to Pos Satpam drop-off!
      if (bot.role === 'wo' && bot.alertState === 'carrying') {
        if (this.localPrisonerStatus !== 'CARRIED' || this.localCarriedById !== bot.id) {
          bot.alertState = 'patrol';
          continue;
        }
        const distToDrop = Math.hypot(pos.x - dropPos.x, pos.z - dropPos.z);
        if (distToDrop <= 1.7) {
          // Arrived at Pos Satpam! Lock player inside and resume patrolling away!
          bot.alertState = 'patrol';
          bot.wpIdx = 0;
          bot.waitTimer = 0.25;
          bot.whistleCd = 4.0;
          bot.navigator.reset();
          this.applyJailAction({
            kind: 'lock_in',
            actorId: bot.id,
            targetId: this.sync.getLocalPlayerId(),
            woId: bot.id,
            timesJailed: this.localTimesJailed + 1,
          });
          continue;
        }
        const curX = rp.targetX;
        const curZ = rp.targetZ;
        const st = bot.navigator.computeSteering(
          this.pathfinder,
          bot.id,
          curX,
          curZ,
          dropPos.x,
          dropPos.z,
          2.6, // 85% carry speed!
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.75,
        );
        if (st === 'stuck') {
          if (this.collision.getNearestWallNormal(curX, curZ, this.wallNormScratch)) {
            const nudged = this.collision.resolveCircle(
              curX + this.wallNormScratch.x * 0.42,
              curZ + this.wallNormScratch.z * 0.42,
              0.38,
              this.colScratch,
            );
            rp.targetX = nudged.x;
            rp.targetZ = nudged.z;
          }
          bot.navigator.reset();
        } else {
          const res = this.collision.resolveCircle(
            curX + this.steerScratch.x * dt,
            curZ + this.steerScratch.z * dt,
            0.38,
            this.colScratch,
          );
          clampOutsidePelaminan(res);
          rp.targetX = res.x;
          rp.targetZ = res.z;
          rp.targetRotY = rotateNpcWithDeadzone(
            rp.rig.root.rotation.y,
            res.x - curX,
            res.z - curZ,
            dt,
            8.0,
          );
        }
        rp.animState = 'carrying';
        continue;
      }

      // Practice WO: Fair Alert -> 1.2s Wind-up -> Chase -> 1.8m Grab & Carry!
      if (
        bot.role === 'wo' &&
        this.localRole === 'penyusup' &&
        this.localPrisonerStatus === 'FREE' &&
        this.localGrabImmunityTimer <= 0.05
      ) {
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
          } else if (bot.lureTarget && bot.lureTimer > 0) {
            targetX = bot.lureTarget.x;
            targetZ = bot.lureTarget.z;
            speed = 2.75;
          } else if (bot.investigateJailTimer > 0) {
            targetX = dropPos.x;
            targetZ = dropPos.z;
            speed = 2.75;
          }
        } else if (bot.alertState === 'windup') {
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
            speed = 3.35;

            if (distToPlayer <= 1.8 && bot.whistleCd <= 0) {
              bot.whistleCd = 5.5;
              bot.alertState = 'carrying';
              bot.navigator.reset();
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
      } else if (bot.role === 'wo' && bot.lureTarget && bot.lureTimer > 0) {
        // Fake noise lure: bot WO walks toward the noise
        targetX = bot.lureTarget.x;
        targetZ = bot.lureTarget.z;
        speed = 2.75;
      } else if (bot.role === 'wo' && bot.investigateJailTimer > 0) {
        // Player missed Tusuk Sate lockpick inside jail -> WO rushes back to Pos Satpam!
        targetX = dropPos.x;
        targetZ = dropPos.z;
        speed = 2.75;
      }

      // Practice Penyusup bots complete tasks slowly when local player is Staff WO
      if (bot.role === 'penyusup' && this.localRole === 'wo') {
        bot.taskTimer -= dt;
        if (bot.taskTimer <= 0) {
          bot.taskTimer = 28 + Math.random() * 14;
          const nextTask = (['buffet', 'tupperware', 'zuppa', 'rendang', 'sirup', 'souvenir'] as MpTaskId[]).find(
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
      rendang: false,
      sirup: false,
      souvenir: false,
    };
    this.pendingClues.length = 0;
    this.blindTimer = 0;
    this.blindTotal = 0;
    this.blindKind = null;
    this.fakeNoiseCooldown = 0;
    this.woFakeNoiseTimer = 0;
    this.woFakeNoisePos = null;
    this.whistleCharges = this.maxWhistleCharges;
    this.blackoutRemaining = 0;
    this.remixRemaining = 0;
    this.mcEvent = null;
    this.mcEventRemaining = 0;
    this.nextMcCooldown = 32;
    this.localIsCaught = false;
    this.localPrisonerStatus = 'FREE';
    this.localTimesJailed = 0;
    this.localCarriedById = null;
    this.localCarryingTargetId = null;
    this.localStrugglePct = 0;
    this.localHasStolenKey = false;
    this.localHasJailKey = true;
    this.localKeyRespawnTimer = 0;
    this.localSpeedBoostTimer = 0;
    this.localGrabImmunityTimer = 0;
    this.woNoisePingTimer = 0;
    this.gateBangCooldown = 0;
    this.posSatpamGateOpen = false;
    this.posSatpamGateAutoCloseTimer = 0;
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
      prisonerStatus: 'FREE',
      timesJailed: 0,
      carriedById: null,
      carryingTargetId: null,
      hasStolenKey: false,
      strugglePct: 0,
      hasJailKey: assign.role === 'wo',
      keyRespawnTimer: 0,
      stunUntil: 0,
      grabImmunityTimer: 0,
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

  private getSpawnForAssignment(assign: MpRoleAssignment, isLocal = false): Vec3 {
    if (assign.role === 'wo') {
      return WO_SPAWNS[assign.spawnIdx % WO_SPAWNS.length];
    }
    if (isLocal) {
      return this.pickFarPenyusupSpawn();
    }
    // Remote Penyusup rigs are re-positioned by their own first transform packet anyway.
    return MP_PENYUSUP_SPAWN_POINTS[assign.spawnIdx % MP_PENYUSUP_SPAWN_POINTS.length].position;
  }

  /** Current Staff WO positions (live remote rigs, else assigned spawns / local WO). */
  private collectWoPositions(): Array<{ x: number; z: number }> {
    const out: Array<{ x: number; z: number }> = [];
    if (this.localRole === 'wo' && this.localRig) {
      out.push({ x: this.localRig.root.position.x, z: this.localRig.root.position.z });
    }
    for (const rp of this.remotePlayers.values()) {
      if (rp.role !== 'wo') continue;
      out.push({ x: rp.rig.root.position.x, z: rp.rig.root.position.z });
    }
    if (out.length === 0) {
      for (const a of Object.values(this.assignments)) {
        if (a.role === 'wo') {
          const sp = WO_SPAWNS[a.spawnIdx % WO_SPAWNS.length];
          out.push({ x: sp.x, z: sp.z });
        }
      }
    }
    return out;
  }

  /**
   * Randomized FAR spawn / respawn: among the distributed spawn points pick randomly among those
   * >= 14m from EVERY Staff WO (fallback: the single farthest point when the map is tight).
   */
  public pickFarPenyusupSpawn(): Vec3 {
    const wos = this.collectWoPositions();
    const minDist = (p: { x: number; z: number }): number => {
      let m = Infinity;
      for (const w of wos) m = Math.min(m, Math.hypot(p.x - w.x, p.z - w.z));
      return m;
    };
    const valid: Vec3[] = [];
    let farthest: Vec3 = MP_PENYUSUP_SPAWN_POINTS[0].position;
    let farthestD = -1;
    for (const sp of MP_PENYUSUP_SPAWN_POINTS) {
      const d = wos.length === 0 ? Infinity : minDist(sp.position);
      if (d >= MIN_FAR_SPAWN_DIST) valid.push(sp.position);
      if (d > farthestD) {
        farthestD = d;
        farthest = sp.position;
      }
    }
    const picked = valid.length > 0 ? valid[Math.floor(Math.random() * valid.length)] : farthest;
    const safe = this.collision.resolveCircle(picked.x, picked.z, 0.38, this.colScratch);
    return { x: safe.x, y: 0, z: safe.z };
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
    this.pendingClues.length = 0;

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
