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
import {
  computeRoundComedyAwards,
  type DecodedNpcSnapshot,
  type MpEmoteBroadcastPacket,
  type MpEscapeActionPacket,
  type MpMatchDurationMinutes,
  type MpMatchEndPacket,
  type MpMatchStartPacket,
  type MpObjectiveActionPacket,
  type MpPlayerRoundStats,
  type MpRescueActionPacket,
  type MpRole,
  type MpRoleAssignment,
  type MpTaskId,
  type MpWhistleActionPacket,
  type MpWinReason,
  type RemotePlayerTransform,
  type SupabaseStateSync,
} from '../network/SupabaseStateSync';

export interface MpNpcAgent {
  index: number;
  id: string;
  skin: number; // 0..2 Batik, 3 Kebaya
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWp: number;
  waitTimer: number;
  idleAnim: AnimationState;
  moveSpeed: number;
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

export interface MpHudSnapshot {
  role: MpRole;
  timeRemaining: number;
  objectives: Record<MpTaskId, boolean>;
  allTasksDone: boolean;
  whistleCharges: number;
  maxWhistleCharges: number;
  isMimicMode: boolean;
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
  isOfflinePractice: boolean;
}

export interface MpControllerCallbacks {
  onToast: (msg: string, tone?: 'default' | 'good' | 'twist') => void;
  onCameraShake: (intensity: number, duration: number) => void;
  onBlackoutStateChange: (active: boolean) => void;
  onRemixStateChange: (active: boolean) => void;
  onMatchEnded: (packet: MpMatchEndPacket, isOfflinePractice: boolean) => void;
  onLocalTeleport: (x: number, z: number, rotY: number) => void;
}

/** Exact NPC strolling speed used by both the 15 AI NPCs and Penyusup's "Jalan Santai (NPC Mimic)" mode! */
export const MP_NPC_MIMIC_SPEED = 1.65;

/** Open courtyard position for the Pos Satpam Jail Cage right beside Gapura Janur */
export const POS_SATPAM_POS = new THREE.Vector3(-5.8, 0, 14.6);

/** 15 AI Guest NPC Patrol Routes spread across Aula Utama, Buffet, Pelaminan, Dapur, VIP, & Courtyard */
const FIFTEEN_NPC_ROUTES: Array<{ skin: number; waypoints: Vec3[] }> = [
  { skin: 0, waypoints: [{ x: -1.4, y: 0, z: 5.0 }, { x: -1.4, y: 0, z: -10.8 }, { x: -8.6, y: 0, z: -10.2 }, { x: -8.6, y: 0, z: 5.2 }] },
  { skin: 1, waypoints: [{ x: 1.5, y: 0, z: -10.0 }, { x: 1.5, y: 0, z: 5.4 }, { x: 8.8, y: 0, z: 2.0 }, { x: 8.8, y: 0, z: -9.0 }] },
  { skin: 2, waypoints: [{ x: -8.8, y: 0, z: 2.0 }, { x: -8.8, y: 0, z: -5.4 }, { x: -1.2, y: 0, z: -11.4 }, { x: -8.8, y: 0, z: -2.0 }] },
  { skin: 3, waypoints: [{ x: 8.8, y: 0, z: -7.0 }, { x: 1.6, y: 0, z: -11.8 }, { x: -8.4, y: 0, z: -8.0 }, { x: 1.4, y: 0, z: 3.0 }] },
  { skin: 0, waypoints: [{ x: -9.2, y: 0, z: 6.2 }, { x: -1.8, y: 0, z: 6.4 }, { x: 4.5, y: 0, z: 6.0 }, { x: -2.0, y: 0, z: -2.0 }] },
  { skin: 1, waypoints: [{ x: 2.0, y: 0, z: 8.2 }, { x: -2.2, y: 0, z: 8.2 }, { x: -1.5, y: 0, z: -4.5 }, { x: 8.6, y: 0, z: -4.0 }] },
  { skin: 2, waypoints: [{ x: -16.5, y: 0, z: 5.5 }, { x: -16.5, y: 0, z: -11.2 }, { x: -8.8, y: 0, z: -11.2 }, { x: -9.0, y: 0, z: 5.8 }] },
  { skin: 3, waypoints: [{ x: 16.0, y: 0, z: -3.5 }, { x: 21.5, y: 0, z: -3.5 }, { x: 21.5, y: 0, z: -10.0 }, { x: 15.8, y: 0, z: -6.0 }] },
  { skin: 0, waypoints: [{ x: 16.8, y: 0, z: 4.2 }, { x: 22.0, y: 0, z: 3.8 }, { x: 15.6, y: 0, z: -3.2 }, { x: 8.8, y: 0, z: -3.2 }] },
  { skin: 1, waypoints: [{ x: -17.5, y: 0, z: -14.5 }, { x: -22.5, y: 0, z: -14.5 }, { x: -22.0, y: 0, z: -4.5 }, { x: -16.2, y: 0, z: -4.5 }] },
  { skin: 2, waypoints: [{ x: -3.5, y: 0, z: -12.6 }, { x: 3.5, y: 0, z: -12.6 }, { x: 8.5, y: 0, z: -11.5 }, { x: -8.5, y: 0, z: -11.5 }] },
  { skin: 3, waypoints: [{ x: 0.0, y: 0, z: 14.5 }, { x: 4.0, y: 0, z: 14.5 }, { x: 1.5, y: 0, z: 7.5 }, { x: -1.5, y: 0, z: 13.8 }] },
  { skin: 0, waypoints: [{ x: -8.8, y: 0, z: 13.0 }, { x: -9.2, y: 0, z: 7.2 }, { x: -8.8, y: 0, z: -1.5 }, { x: -1.6, y: 0, z: 4.5 }] },
  { skin: 1, waypoints: [{ x: 7.5, y: 0, z: 3.5 }, { x: 1.4, y: 0, z: 3.5 }, { x: 1.4, y: 0, z: -7.5 }, { x: 8.6, y: 0, z: -7.5 }] },
  { skin: 3, waypoints: [{ x: -2.0, y: 0, z: -6.5 }, { x: -9.0, y: 0, z: -6.5 }, { x: -9.0, y: 0, z: 1.5 }, { x: -1.6, y: 0, z: 1.5 }] },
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
  { x: 0, y: 0, z: -13.0 },
  { x: 14.8, y: 0, z: -3.5 },
];

const NPC_IDLE_ANIMS: AnimationState[] = ['idle', 'eat', 'phone', 'fan', 'nod', 'pose'];
const MC_EVENT_POOL: McChaosEventId[] = ['photo_session', 'golden_spotlight', 'buffet_inspection'];

function shortestAngleLerp(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function createCharacterForSkin(role: MpRole, skin: number, displayName: string): CharacterRig {
  if (role === 'wo') {
    return createCharacter('wo_staff', { displayName });
  }
  if (skin === 3) {
    return createCharacter('ibu_kepo', { displayName });
  }
  return createCharacter('guest_npc', {
    variantIndex: ((skin % 3) + 3) % 3,
    displayName,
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

  // Entities
  private readonly mpNpcs: MpNpcAgent[] = [];
  private readonly remotePlayers = new Map<string, MpRemotePlayer>();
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
    if (!this.localRig || this.localHeldItem === itemType) return;
    if (this.localHeldMesh) {
      this.localRig.heldItemSocket.remove(this.localHeldMesh);
      this.localHeldMesh = null;
    }
    const prop = this.createHeldPropMesh(itemType);
    if (prop) {
      this.localRig.heldItemSocket.add(prop);
      this.localHeldMesh = prop;
    }
    this.localHeldItem = itemType;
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
      // Remote client: smooth 60 FPS entity interpolation for all 15 AI NPCs!
      this.interpolateClientNpcs(dt);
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
      });
    }
  }

  /**
   * Penyusup completes one of the 4 heist objectives (buffet, tupperware, sabotage, zuppa).
   */
  public reportObjectiveCompleted(taskId: MpTaskId, kind?: 'fuse' | 'organ'): void {
    if (!this.active || this.matchEnded || this.localRole !== 'penyusup' || this.localIsCaught) return;

    const pkt: MpObjectiveActionPacket = {
      taskId,
      playerId: this.sync.getLocalPlayerId(),
      kind,
    };
    this.applyObjectiveAction(pkt);
    if (!this.offlinePractice) {
      this.sync.broadcastObjectiveAction(pkt);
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

    // Simulate all 15 identical AI Guest NPCs!
    const photoActive = this.mcEvent === 'photo_session';
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const npc = this.mpNpcs[i];
      const pos = npc.rig.root.position;

      if (!photoActive && npc.waitTimer > 0) {
        npc.waitTimer -= dt;
        npc.animator.setState(npc.idleAnim);
      } else {
        const wp = npc.waypoints[npc.currentWp];
        const targetX = photoActive ? -4.2 + (i % 5) * 2.1 : wp.x;
        const targetZ = photoActive ? -11.5 - Math.floor(i / 5) * 1.1 : wp.z;
        const prevX = pos.x;
        const prevZ = pos.z;

        const st = npc.navigator.computeSteering(
          this.pathfinder,
          npc.id,
          pos.x,
          pos.z,
          targetX,
          targetZ,
          npc.moveSpeed,
          dt,
          this.neighborsScratch,
          this.steerScratch,
          0.75,
        );

        if (st === 'arrived') {
          if (photoActive) {
            npc.animator.setState('pose');
          } else {
            npc.currentWp = (npc.currentWp + 1) % npc.waypoints.length;
            npc.waitTimer = 1.8 + ((i * 1.13 + elapsed) % 2.6);
            npc.idleAnim = NPC_IDLE_ANIMS[(i + npc.currentWp) % NPC_IDLE_ANIMS.length];
            npc.animator.setState(npc.idleAnim);
          }
        } else if (st === 'stuck') {
          npc.currentWp = (npc.currentWp + 1) % npc.waypoints.length;
          if (this.collision.getNearestWallNormal(pos.x, pos.z, this.wallNormScratch)) {
            const nudged = this.collision.resolveCircle(
              pos.x + this.wallNormScratch.x * 0.35,
              pos.z + this.wallNormScratch.z * 0.35,
              0.36,
              this.colScratch,
            );
            pos.x = nudged.x;
            pos.z = nudged.z;
          }
          npc.waitTimer = 0.2;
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
  private interpolateClientNpcs(dt: number): void {
    const alpha = 1 - Math.exp(-11.5 * dt);
    for (let i = 0; i < this.mpNpcs.length; i++) {
      const npc = this.mpNpcs[i];
      const pos = npc.rig.root.position;
      pos.x = THREE.MathUtils.lerp(pos.x, npc.targetX, alpha);
      pos.z = THREE.MathUtils.lerp(pos.z, npc.targetZ, alpha);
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

    if (pkt.taskId === 'sabotage') {
      if (pkt.kind === 'organ') {
        this.remixRemaining = 14.0;
        this.callbacks.onRemixStateChange(true);
        this.sound.playComicSfx('dangdut');
        this.callbacks.onToast('🔊 SABOTASE! Organ Tunggal Meledak Koplo Remix!', 'twist');
      } else {
        this.blackoutRemaining = 12.0;
        this.callbacks.onBlackoutStateChange(true);
        this.sound.playPowerDown();
        this.callbacks.onToast('⚡ SABOTASE! Panel Listrik Dimatikan (Blackout 12d)!', 'twist');
      }
    } else if (!wasDone) {
      this.sound.playBuffPositive();
      const labels: Record<MpTaskId, string> = {
        buffet: '🍢 Misi Prasmanan Selesai!',
        tupperware: '🥡 Tupperware Emak Terbungkus!',
        sabotage: '⚡ Sabotase Sukses!',
        zuppa: '🍲 Zuppa Soup Emas Dicuri!',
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
      const woStat = this.statsMap.get(pkt.woId);
      if (woStat) woStat.catchesMade += 1;
      const victimStat = this.statsMap.get(pkt.targetId);
      if (victimStat) victimStat.timesCaught += 1;

      if (pkt.targetId === localId && !this.localIsCaught) {
        // 2-second dramatic "TERTANGKAP WO!" feedback before moving into Pos Satpam cage!
        this.localIsCaught = true;
        this.localCatchGraceTimer = 2.0;
        this.localMimicMode = false;
        this.callbacks.onCameraShake(0.32, 0.5);
        if (this.localRig) {
          this.vfx.spawnComicPopup('🚨 TERTANGKAP WO!', 'alert', this.localRig.root.position);
        }
        this.callbacks.onToast(
          '🚨 TERTANGKAP WO! Digelandang ke Pos Satpam...',
          'twist',
        );
      } else {
        const rp = this.remotePlayers.get(pkt.targetId);
        if (rp) {
          rp.isCaught = true;
          rp.catchGraceTimer = 2.0;
          this.emotes.spawnBubble('🚨 TERTANGKAP WO!', 'alert', rp.rig.root, 2.5);
        }
        const victimName = this.assignments[pkt.targetId]?.nickname ?? 'Penyusup';
        this.callbacks.onToast(`🚨 TERTANGKAP WO! ${victimName} digelandang ke Pos Satpam!`, 'good');
      }

      if (isAuthority) {
        this.checkAllPenyusupJailed();
      }
    } else if (pkt.hitKind === 'npc') {
      // Innocent AI NPC got whistled -> Lose 1 charge + 3s "MAAF SALAH ORANG!" stun!
      this.sound.playBuffPenalty();
      const woStat = this.statsMap.get(pkt.woId);
      if (woStat) woStat.wrongWhistles += 1;

      if (typeof pkt.chargesLeft === 'number') {
        this.whistleCharges = Math.max(0, pkt.chargesLeft);
      } else {
        this.whistleCharges = Math.max(0, this.whistleCharges - 1);
      }

      if (typeof pkt.npcIdx === 'number' && this.mpNpcs[pkt.npcIdx]) {
        this.emotes.spawnBubble('😡 EH APAAN SIH?! SAYA TAMU!', 'alert', this.mpNpcs[pkt.npcIdx].rig.root, 3.2);
      }

      if (pkt.woId === localId) {
        this.localStunTimer = 3.0;
        this.callbacks.onCameraShake(0.24, 0.35);
        if (this.localRig) {
          this.vfx.spawnComicPopup('🎺 MAAF SALAH ORANG!', 'alert', this.localRig.root.position);
        }
        this.callbacks.onToast(
          `😱 MAAF SALAH ORANG! Itu tamu polos! Stun 3 detik (Sisa Nyawa Peluit: ${this.whistleCharges}/3)`,
          'twist',
        );
      } else {
        const woRp = this.remotePlayers.get(pkt.woId);
        if (woRp) {
          this.emotes.spawnBubble('😰 MAAF SALAH ORANG!', 'warn', woRp.rig.root, 3.0);
        }
        this.callbacks.onToast(
          `😂 Staff WO salah tangkap tamu polos! (Sisa Nyawa Peluit: ${this.whistleCharges}/3)`,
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
            this.applyObjectiveAction({ taskId: nextTask, playerId: bot.id, kind: 'fuse' });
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
    this.localStunTimer = 0;
    this.localWhistleCooldown = 0;
    this.localHeldItem = 'none';
    this.localHeldMesh = null;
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
    for (let i = 0; i < FIFTEEN_NPC_ROUTES.length; i++) {
      const cfg = FIFTEEN_NPC_ROUTES[i];
      const start = cfg.waypoints[0];
      const rig = createCharacterForSkin('penyusup', cfg.skin, `TamuMP_${i + 1}`);
      rig.root.position.set(start.x, 0, start.z);
      this.scene.add(rig.root);

      const animator = new CharacterAnimator(rig, 'walk', i * 0.55);
      this.mpNpcs.push({
        index: i,
        id: `mp_npc_${i}`,
        skin: cfg.skin,
        rig,
        animator,
        navigator: new NpcNavigator(),
        waypoints: cfg.waypoints.map((w) => ({ ...w })),
        currentWp: 1 % cfg.waypoints.length,
        waitTimer: (i % 4) * 0.6,
        idleAnim: NPC_IDLE_ANIMS[i % NPC_IDLE_ANIMS.length],
        moveSpeed: MP_NPC_MIMIC_SPEED,
        targetX: start.x,
        targetZ: start.z,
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
      rp.rig.heldItemSocket.remove(rp.heldMesh);
      rp.heldMesh = null;
    }
    const mesh = this.createHeldPropMesh(itemType);
    if (mesh) {
      rp.rig.heldItemSocket.add(mesh);
      rp.heldMesh = mesh;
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
        '🕶️ KAMU STAFF WO! Cari Penyusup di antara 15 NPC & tekan [E]/Peluit! (3 Nyawa Salah Tangkap)',
        'twist',
      );
    } else {
      this.callbacks.onToast(
        '🥷 KAMU PENYUSUP! Tekan [C] Jalan Santai untuk menyamar, selesaikan 4 misi & kabur via Janur!',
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
    this.practiceBots = [];
    this.statsMap.clear();
  }
}
