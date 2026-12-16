import * as THREE from 'three';
import type { AnimationState, PrisonerStatus, Vec3 } from '../types/game.types';
import { i18nStore } from '../i18n/translations';
import {
  CharacterAnimator,
  createCharacter,
  type CharacterRig,
} from '../graphics/CharacterFactory';
import type { CollisionSystem, CollisionResolution } from '../engine/CollisionSystem';
import {
  GridPathfinder,
  NpcNavigator,
  rotateNpcWithDeadzone,
  type SeparationNeighbor,
  type SteeringStatus,
  type Vec2Point,
} from '../engine/Pathfinding';
import type { EmoteSystem } from './EmoteSystem';
import type { DisguiseId } from './DisguiseSystem';

function createEnforcerEyeSprite(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Warm golden halo
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 54);
    grad.addColorStop(0, 'rgba(255, 224, 102, 0.92)');
    grad.addColorStop(0.65, 'rgba(255, 196, 56, 0.35)');
    grad.addColorStop(1, 'rgba(255, 196, 56, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.fill();

    // Crisp golden-white Enforcer Eye icon (Hitman-style!)
    ctx.beginPath();
    ctx.moveTo(20, 64);
    ctx.quadraticCurveTo(64, 24, 108, 64);
    ctx.quadraticCurveTo(64, 104, 20, 64);
    ctx.closePath();
    ctx.fillStyle = '#fffdf5';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#3b2314';
    ctx.stroke();

    // Golden iris + dark pupil + catchlight
    ctx.beginPath();
    ctx.arc(64, 64, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#f2a218';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3b2314';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(64, 64, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#24140a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(69, 59, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.46, 0.46, 1);
  sprite.position.set(0, 1.88, 0);
  sprite.renderOrder = 62;
  return sprite;
}

/**
 * Strict Pelaminan Stage Exclusion Zone (covers entire raised dais, front steps & floral urn flanks)
 * so NO roaming NPC ever climbs onto the Bride & Groom stage!
 */
export const PELAMINAN_EXCLUSION_BOUNDS = {
  minX: -3.45,
  maxX: 3.45,
  minZ: -19.6,
  maxZ: -14.25,
} as const;

export function clampOutsidePelaminan(pos: { x: number; z: number }): void {
  const b = PELAMINAN_EXCLUSION_BOUNDS;
  if (pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ) {
    const penLeft = Math.abs(pos.x - b.minX);
    const penRight = Math.abs(b.maxX - pos.x);
    const penFront = Math.abs(b.maxZ - pos.z);
    if (penFront <= penLeft && penFront <= penRight) {
      pos.z = b.maxZ + 0.08;
    } else if (penLeft <= penRight) {
      pos.x = b.minX - 0.08;
    } else {
      pos.x = b.maxX + 0.08;
    }
  }
}

export interface WeddingChairSpot {
  id: number;
  seatX: number;
  seatZ: number;
  approachX: number;
  approachZ: number;
  faceRotY: number;
}

/**
 * All 30 Aula Utama wedding guest chairs + 4 VIP Lounge chairs with safe aisle approach points.
 */
export const WEDDING_CHAIR_SPOTS: readonly WeddingChairSpot[] = (() => {
  const spots: WeddingChairSpot[] = [];
  const rowZs = [-9.2, -6.4, -3.6, -0.8, 2.0];
  const xs = [-6.8, -5.3, -3.8, 3.8, 5.3, 6.8];
  let id = 0;
  for (const z of rowZs) {
    for (const x of xs) {
      spots.push({
        id: id++,
        seatX: x,
        seatZ: z - 0.08,
        approachX: x,
        approachZ: z + 0.96,
        faceRotY: Math.PI, // Cleanly facing the Pelaminan stage!
      });
    }
  }
  // 4 VIP Lounge chairs around the VIP Lounge tables!
  const vipChairs: Array<{ sx: number; sz: number; ax: number; az: number; rot: number }> = [
    { sx: 20.5, sz: 4.8, ax: 19.4, az: 4.8, rot: Math.PI / 2 },
    { sx: 23.9, sz: 4.8, ax: 24.9, az: 4.8, rot: -Math.PI / 2 },
    { sx: 17.2, sz: -3.2, ax: 16.2, az: -3.2, rot: Math.PI / 2 },
    { sx: 23.4, sz: -3.2, ax: 24.4, az: -3.2, rot: -Math.PI / 2 },
  ];
  for (const vc of vipChairs) {
    spots.push({
      id: id++,
      seatX: vc.sx,
      seatZ: vc.sz,
      approachX: vc.ax,
      approachZ: vc.az,
      faceRotY: vc.rot,
    });
  }
  return spots;
})();

export type WeddingNpcActivity =
  | 'QUEUE_BUFFET'
  | 'SIT_CHAIR'
  | 'MINGLING'
  | 'PHOTO_POSE'
  | 'KRU_KATERING';

export interface LivingNpcBrain {
  id: string;
  index: number;
  isKruKatering: boolean;
  activity: WeddingNpcActivity;
  phase: 'walking' | 'acting';
  targetX: number;
  targetZ: number;
  faceRotY: number;
  actionTimer: number;
  actionAnim: AnimationState;
  chairId: number | null;
  minglePairIdx: number | null;
  kruStopIdx: number;
  discoTargetX: number;
  discoTargetZ: number;
  angryTimer: number;
  laughTimer: number;
  reactLookX: number;
  reactLookZ: number;
}

const BUFFET_QUEUE_SLOTS: ReadonlyArray<{ x: number; z: number; faceRotY: number }> = [
  { x: -9.65, z: 0.4, faceRotY: -Math.PI / 2 },
  { x: -9.65, z: -0.5, faceRotY: -Math.PI / 2 },
  { x: -9.65, z: -2.2, faceRotY: -Math.PI / 2 },
  { x: -9.65, z: -4.1, faceRotY: -Math.PI / 2 },
  { x: -9.65, z: -5.2, faceRotY: -Math.PI / 2 },
];

const MINGLE_PAIR_SLOTS: ReadonlyArray<{
  a: { x: number; z: number };
  b: { x: number; z: number };
}> = [
  // Zone 2: Aula Utama open aisles
  { a: { x: -1.75, z: 4.8 }, b: { x: -0.55, z: 4.8 } },
  { a: { x: 0.85, z: 3.4 }, b: { x: 2.05, z: 3.4 } },
  { a: { x: -1.75, z: -2.2 }, b: { x: -0.55, z: -2.2 } },
  { a: { x: 0.85, z: -5.8 }, b: { x: 2.05, z: -5.8 } },
  { a: { x: -1.5, z: -8.6 }, b: { x: -0.25, z: -8.6 } },
  { a: { x: 8.6, z: -4.6 }, b: { x: 8.6, z: -3.4 } },
  // Zone 1: Parkiran & Gerbang entrance chatter
  { a: { x: -2.8, z: 15.2 }, b: { x: -1.5, z: 15.2 } },
  { a: { x: 1.8, z: 14.8 }, b: { x: 3.1, z: 14.8 } },
  // Zone 4: VIP Lounge mingling near VIP tables
  { a: { x: 18.2, z: 4.2 }, b: { x: 19.6, z: 4.2 } },
  { a: { x: 17.8, z: -4.4 }, b: { x: 19.2, z: -4.4 } },
];

/** Strictly in front of (NEVER on!) the Pelaminan stage (z >= -13.35) */
const PHOTO_POSE_SLOTS: ReadonlyArray<{ x: number; z: number; faceRotY: number }> = [
  { x: -2.3, z: -12.6, faceRotY: Math.PI },
  { x: -1.1, z: -12.85, faceRotY: Math.PI },
  { x: 0.0, z: -12.95, faceRotY: Math.PI },
  { x: 1.15, z: -12.85, faceRotY: Math.PI },
  { x: 2.35, z: -12.6, faceRotY: Math.PI },
  { x: -1.65, z: -11.9, faceRotY: 0 },
  { x: 1.65, z: -11.9, faceRotY: 0 },
];

/** Kru Katering service stops cycling between West Buffet and Zone 3 Dapur Katering */
const KRU_KATERING_STOPS: ReadonlyArray<{ x: number; z: number; faceRotY: number; anim: AnimationState }> = [
  { x: -9.55, z: 0.2, faceRotY: -Math.PI / 2, anim: 'nod' }, // Buffet Sate restock
  { x: -16.4, z: 5.5, faceRotY: -Math.PI / 2, anim: 'idle' }, // Kitchen South doorway
  { x: -22.0, z: -4.5, faceRotY: -Math.PI / 2, anim: 'eat' }, // Kitchen Prep Counter
  { x: -19.4, z: -2.0, faceRotY: Math.PI / 2, anim: 'nod' }, // Kitchen Center Prep
  { x: -16.4, z: -11.2, faceRotY: Math.PI / 2, anim: 'idle' }, // Kitchen North doorway
  { x: -9.55, z: -4.6, faceRotY: -Math.PI / 2, anim: 'nod' }, // Buffet Rendang restock
];

/**
 * State Machine Director for the 15 Living Wedding Guest NPCs (including 2 Kru Katering).
 * Driven by the Host in Mabar and synced at 8 Hz to all clients!
 */
export class LivingWeddingNpcDirector {
  private readonly occupiedChairs = new Map<number, string>();
  private readonly mingleSlotUsers = new Map<number, string>();

  public reset(): void {
    this.occupiedChairs.clear();
    this.mingleSlotUsers.clear();
  }

  public isChairOccupied(chairId: number, ignoreOccupantId?: string): boolean {
    const occ = this.occupiedChairs.get(chairId);
    if (!occ) return false;
    return occ !== ignoreOccupantId;
  }

  public occupyChair(chairId: number, occupantId: string): boolean {
    if (this.isChairOccupied(chairId, occupantId)) return false;
    this.occupiedChairs.set(chairId, occupantId);
    return true;
  }

  public releaseChairByOccupant(occupantId: string): void {
    for (const [cid, occ] of this.occupiedChairs.entries()) {
      if (occ === occupantId) {
        this.occupiedChairs.delete(cid);
      }
    }
  }

  public findNearestEmptyChair(
    x: number,
    z: number,
    maxDist = 1.65,
    ignoreOccupantId?: string,
  ): WeddingChairSpot | null {
    let best: WeddingChairSpot | null = null;
    let bestDistSq = maxDist * maxDist;
    for (let i = 0; i < WEDDING_CHAIR_SPOTS.length; i++) {
      const ch = WEDDING_CHAIR_SPOTS[i];
      if (this.isChairOccupied(ch.id, ignoreOccupantId)) continue;
      const dxSeat = ch.seatX - x;
      const dzSeat = ch.seatZ - z;
      const dSeatSq = dxSeat * dxSeat + dzSeat * dzSeat;
      const dxApp = ch.approachX - x;
      const dzApp = ch.approachZ - z;
      const dAppSq = dxApp * dxApp + dzApp * dzApp;
      const dSq = Math.min(dSeatSq, dAppSq);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = ch;
      }
    }
    return best;
  }

  public createBrain(index: number, id: string): LivingNpcBrain {
    const isKru = index >= 12; // NPCs 12, 13 & 14 are 3 active Kru Katering!
    const discoAngle = (index / 15) * Math.PI * 2;
    const brain: LivingNpcBrain = {
      id,
      index,
      isKruKatering: isKru,
      activity: isKru ? 'KRU_KATERING' : 'MINGLING',
      phase: 'walking',
      targetX: 0,
      targetZ: 0,
      faceRotY: Math.PI,
      actionTimer: 0,
      actionAnim: 'idle',
      chairId: null,
      minglePairIdx: null,
      kruStopIdx: isKru ? ((index - 12) * 2) % KRU_KATERING_STOPS.length : 0,
      discoTargetX: Math.cos(discoAngle) * 1.85,
      discoTargetZ: -7.5 + (index % 8) * 1.95,
      angryTimer: 0,
      laughTimer: 0,
      reactLookX: 0,
      reactLookZ: 0,
    };

    // Seed initial diverse multi-zone wedding activities so all 4 zones feel alive from second 0!
    if (isKru) {
      this.assignKruNextStop(brain);
    } else if (index < 4) {
      this.assignSitChair(brain);
    } else if (index < 6) {
      this.assignQueueBuffet(brain);
    } else if (index < 10) {
      this.assignMingling(brain);
    } else {
      this.assignPhotoPose(brain);
    }
    return brain;
  }

  public releaseNpcSlots(brain: LivingNpcBrain): void {
    if (brain.chairId !== null) {
      if (this.occupiedChairs.get(brain.chairId) === brain.id) {
        this.occupiedChairs.delete(brain.chairId);
      }
      brain.chairId = null;
    }
    if (brain.minglePairIdx !== null) {
      if (this.mingleSlotUsers.get(brain.minglePairIdx) === brain.id) {
        this.mingleSlotUsers.delete(brain.minglePairIdx);
      }
      brain.minglePairIdx = null;
    }
  }

  public pickNextActivity(brain: LivingNpcBrain): void {
    this.releaseNpcSlots(brain);

    if (brain.isKruKatering) {
      this.assignKruNextStop(brain);
      return;
    }

    const r = Math.random();
    if (r < 0.28) {
      if (!this.assignSitChair(brain)) {
        this.assignMingling(brain);
      }
    } else if (r < 0.54) {
      this.assignQueueBuffet(brain);
    } else if (r < 0.80) {
      this.assignMingling(brain);
    } else {
      this.assignPhotoPose(brain);
    }
  }

  private assignQueueBuffet(brain: LivingNpcBrain): void {
    const slot = BUFFET_QUEUE_SLOTS[Math.floor(Math.random() * BUFFET_QUEUE_SLOTS.length)];
    brain.activity = 'QUEUE_BUFFET';
    brain.phase = 'walking';
    brain.targetX = slot.x + (Math.random() - 0.5) * 0.35;
    brain.targetZ = slot.z + (Math.random() - 0.5) * 0.35;
    brain.faceRotY = slot.faceRotY;
    brain.actionTimer = 4.0 + Math.random() * 2.2; // 4-6s eating!
    brain.actionAnim = 'eat';
  }

  private assignSitChair(brain: LivingNpcBrain): boolean {
    const available = WEDDING_CHAIR_SPOTS.filter((c) => !this.isChairOccupied(c.id));
    if (available.length === 0) return false;
    const chair = available[Math.floor(Math.random() * available.length)];
    this.occupiedChairs.set(chair.id, brain.id);
    brain.activity = 'SIT_CHAIR';
    brain.phase = 'walking';
    brain.chairId = chair.id;
    brain.targetX = chair.approachX;
    brain.targetZ = chair.approachZ;
    brain.faceRotY = chair.faceRotY;
    brain.actionTimer = 6.0 + Math.random() * 4.0; // 6-10s seated!
    brain.actionAnim = 'sit';
    return true;
  }

  private assignMingling(brain: LivingNpcBrain): void {
    // Prefer joining a pair that already has 1 person standing there!
    let chosenSlotKey = -1;
    let targetPt = MINGLE_PAIR_SLOTS[0].a;
    let partnerPt = MINGLE_PAIR_SLOTS[0].b;

    for (let p = 0; p < MINGLE_PAIR_SLOTS.length; p++) {
      const aKey = p * 2;
      const bKey = p * 2 + 1;
      const aTaken = this.mingleSlotUsers.has(aKey);
      const bTaken = this.mingleSlotUsers.has(bKey);
      if (aTaken && !bTaken) {
        chosenSlotKey = bKey;
        targetPt = MINGLE_PAIR_SLOTS[p].b;
        partnerPt = MINGLE_PAIR_SLOTS[p].a;
        break;
      }
      if (!aTaken && bTaken) {
        chosenSlotKey = aKey;
        targetPt = MINGLE_PAIR_SLOTS[p].a;
        partnerPt = MINGLE_PAIR_SLOTS[p].b;
        break;
      }
    }

    if (chosenSlotKey < 0) {
      const p = Math.floor(Math.random() * MINGLE_PAIR_SLOTS.length);
      const side = Math.random() < 0.5 ? 0 : 1;
      chosenSlotKey = p * 2 + side;
      targetPt = side === 0 ? MINGLE_PAIR_SLOTS[p].a : MINGLE_PAIR_SLOTS[p].b;
      partnerPt = side === 0 ? MINGLE_PAIR_SLOTS[p].b : MINGLE_PAIR_SLOTS[p].a;
    }

    this.mingleSlotUsers.set(chosenSlotKey, brain.id);
    brain.activity = 'MINGLING';
    brain.phase = 'walking';
    brain.minglePairIdx = chosenSlotKey;
    brain.targetX = targetPt.x;
    brain.targetZ = targetPt.z;
    brain.faceRotY = Math.atan2(partnerPt.x - targetPt.x, partnerPt.z - targetPt.z);
    brain.actionTimer = 5.0 + Math.random() * 3.5;
    const chatAnims: AnimationState[] = ['nod', 'nod', 'fan', 'phone'];
    brain.actionAnim = chatAnims[Math.floor(Math.random() * chatAnims.length)];
  }

  private assignPhotoPose(brain: LivingNpcBrain): void {
    const slot = PHOTO_POSE_SLOTS[Math.floor(Math.random() * PHOTO_POSE_SLOTS.length)];
    brain.activity = 'PHOTO_POSE';
    brain.phase = 'walking';
    brain.targetX = slot.x;
    brain.targetZ = slot.z;
    brain.faceRotY = slot.faceRotY;
    brain.actionTimer = 4.2 + Math.random() * 2.4;
    brain.actionAnim = 'pose';
  }

  private assignKruNextStop(brain: LivingNpcBrain): void {
    brain.kruStopIdx = (brain.kruStopIdx + 1) % KRU_KATERING_STOPS.length;
    const stop = KRU_KATERING_STOPS[brain.kruStopIdx];
    brain.activity = 'KRU_KATERING';
    brain.phase = 'walking';
    brain.targetX = stop.x;
    brain.targetZ = stop.z;
    brain.faceRotY = stop.faceRotY;
    brain.actionTimer = 3.8 + Math.random() * 2.2;
    brain.actionAnim = stop.anim;
  }
}

export interface QteChoice {
  text: string;
  suspicionDelta: number;
  ibuReply: string;
  outcome: 'smooth' | 'neutral' | 'blunder';
}

export interface QteQuestion {
  prompt: string;
  choices: [QteChoice, QteChoice, QteChoice];
}

export interface QteResolution {
  suspicionDelta: number;
  ibuReply: string;
  timedOut: boolean;
  outcome: 'smooth' | 'neutral' | 'blunder';
}

export interface AiFrameInput {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerRotY?: number;
  playerEyeHeight: number;
  playerAlertBoost: boolean;
  woHighAlert: boolean;
  suspicion: number;
  hasNameTag: boolean;
  disguiseId?: DisguiseId;
  playerFakeCalling: boolean;
  playerActivelyEating: boolean;
  playerSeated?: boolean;
  playerSitCaughtMidChase?: boolean;
  playerCrowdBlending?: boolean;
  playerHidden: boolean;
  hideCaught: boolean;
  isBlackoutActive: boolean;
  organRemixActive: boolean;
  mcBuffetInspection: boolean;
  noisePos: THREE.Vector3 | null;
  isQteActive: boolean;
  isMatchEnded: boolean;
  playerStatus?: PrisonerStatus;
  playerGrabImmune?: boolean;
  posSatpamDropOff?: Vec3;
  neighbors: readonly SeparationNeighbor[];
}

export interface AiFrameOutput {
  playerInWoVisionCone: boolean;
  enforcerSpottedBluff: boolean;
  starePenaltyTriggered: boolean;
  dikaSpottedPlayer: boolean;
  detectingWoPos: THREE.Vector3 | null;
  allAgentPositions: Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }>;
  triggeredQte: boolean;
  grabTriggeredByWoId: string | null;
  carrierSocketWorldPos: THREE.Vector3 | null;
  carrierYaw: number;
  carrierArrivedAtJail: boolean;
}

interface WoGuardAgent {
  id: string;
  isEnforcer: boolean;
  enforcerEyeSprite: THREE.Sprite | null;
  enforcerBarkCooldown: number;
  stareTimer: number;
  stareBarkCooldown: number;
  carryState: 'none' | 'carrying' | 'stunned';
  stunTimer: number;
  investigateJailTimer: number;
  postLockAwayTimer: number;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWp: number;
  waitTimer: number;
  coneMesh: THREE.Mesh;
  coneRim: THREE.Mesh;
  coneMat: THREE.MeshBasicMaterial;
  rimMat: THREE.MeshBasicMaterial;
  flashlightBeam: THREE.Mesh;
  detecting: boolean;
  baseConeRange: number;
  halfAngle: number;
}

interface DikaAgent {
  id: string;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWp: number;
  waitTimer: number;
  active: boolean;
  barkCooldown: number;
}

interface IbuKepoAgent {
  id: string;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWp: number;
  waitTimer: number;
  state: 'roam' | 'rush' | 'talking' | 'cooldown';
  cooldownTimer: number;
  rushTimer: number;
}

interface KangParkirAgent {
  id: string;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWp: number;
  waitTimer: number;
  distractedTimer: number;
  distractTarget: Vec3;
  barkCooldown: number;
}

/**
 * Manages Phase 6A 4-Zone Stealth AI:
 * - 3x Staff WO (VIP Lounge rotating patrol, Aula Utama patrol, Dapur Katering patrol)
 * - 2x Ibu-Ibu Kepo triggering the 5-second Indonesian Comedy QTE Dialog Popup
 * - 1x Kang Parkir NPC outside in Zone 1 Parkiran (can distract or sneak past!)
 * - Permanent Anti-Spin / Anti-Stuck navigation: 0.75m threshold, LOS waypoint skip,
 *   >0.2m/s Rotation Deadzone, 35% Boids separation cap + right-hand bias, 1.5s Stuck Watchdog!
 */
export class AISystem {
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionSystem;
  private readonly pathfinder: GridPathfinder;
  private readonly emotes: EmoteSystem;

  private readonly woGuards: WoGuardAgent[] = [];
  private readonly ibuAgents: IbuKepoAgent[] = [];
  private kangParkir: KangParkirAgent | null = null;
  private dika: DikaAgent | null = null;

  // Reusable scratch objects (zero per-frame allocations!)
  private readonly agentPosList: Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }> = [];
  private readonly detectingWoPosScratch = new THREE.Vector3();
  private readonly carrierSocketPosScratch = new THREE.Vector3();
  private readonly steerVelScratch: Vec2Point = { x: 0, z: 0 };
  private readonly wallNormalScratch: Vec2Point = { x: 0, z: 0 };
  private readonly colScratch: CollisionResolution = { x: 0, z: 0, collided: false };
  private readonly frameOut: AiFrameOutput = {
    playerInWoVisionCone: false,
    enforcerSpottedBluff: false,
    starePenaltyTriggered: false,
    dikaSpottedPlayer: false,
    detectingWoPos: null,
    allAgentPositions: [],
    triggeredQte: false,
    grabTriggeredByWoId: null,
    carrierSocketWorldPos: null,
    carrierYaw: 0,
    carrierArrivedAtJail: false,
  };

  // Active 5-second Comedy QTE state
  private qteActive = false;
  private qteTimeRemaining = 0;
  private readonly qteDuration = 5.0;
  private activeQteIbu: IbuKepoAgent | null = null;
  private activeQuestion: QteQuestion | null = null;
  private shuffledChoices: QteChoice[] = [];
  private onQteResolvedCallback: ((res: QteResolution) => void) | null = null;
  private lastQuestionIdx = -1;

  // Warm Cream & Gold QTE Modal DOM
  private qteOverlayEl: HTMLDivElement | null = null;
  private qtePromptEl: HTMLDivElement | null = null;
  private qteTimerFillEl: HTMLDivElement | null = null;
  private qteTimerTextEl: HTMLSpanElement | null = null;
  private qteChoiceBtns: HTMLButtonElement[] = [];

  constructor(
    scene: THREE.Scene,
    collision: CollisionSystem,
    pathfinder: GridPathfinder,
    emotes: EmoteSystem,
    onQteResolved: (res: QteResolution) => void,
  ) {
    this.scene = scene;
    this.collision = collision;
    this.pathfinder = pathfinder;
    this.emotes = emotes;
    this.onQteResolvedCallback = onQteResolved;

    this.spawnWoGuards();
    this.spawnIbuKepo();
    this.spawnKangParkir();
    this.spawnDikaAgent();
    this.rebuildAgentPosList();
    this.frameOut.allAgentPositions = this.agentPosList;

    this.mountQteModal();
    window.addEventListener('keydown', this.handleQteKeyDown);
  }

  public isQteActive(): boolean {
    return this.qteActive;
  }

  public getAgentPositions(): Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }> {
    return this.agentPosList;
  }

  public getKangParkirPosition(): THREE.Vector3 | null {
    return this.kangParkir ? this.kangParkir.rig.root.position : null;
  }

  public isKangParkirDistracted(): boolean {
    return this.kangParkir !== null && this.kangParkir.distractedTimer > 0;
  }

  /**
   * Distracts Kang Parkir in Zone 1 Parkiran so he runs off to check the East motorbikes!
   */
  public distractKangParkir(): boolean {
    if (!this.kangParkir || this.kangParkir.distractedTimer > 0) return false;
    this.kangParkir.distractedTimer = 14.0;
    this.kangParkir.waitTimer = 0;
    this.kangParkir.navigator.reset();
    this.emotes.spawnBubble(
      i18nStore.t().bubbleParkirDistract,
      'warn',
      this.kangParkir.rig.root,
      3.0,
    );
    return true;
  }

  /**
   * Activates Teman Kampus Kepo ("Dika") upon discovering the Act 3 Ex-Girlfriend Twist!
   */
  public activateDikaWildcard(): void {
    if (!this.dika || this.dika.active) return;
    this.dika.active = true;
    const start = this.dika.waypoints[0];
    this.dika.rig.root.position.set(start.x, 0, start.z);
    this.dika.rig.root.visible = true;
    this.dika.currentWp = 1;
    this.dika.waitTimer = 0.2;
    this.dika.barkCooldown = 0.5;
    this.dika.navigator.reset();
    this.emotes.spawnBubble(i18nStore.t().bubbleDikaSpot, 'alert', this.dika.rig.root, 3.2);
  }

  /**
   * Pops flashlight/kitchen-rush bubbles on all Staff WO when Budi sabotages the Fuse Box!
   */
  public triggerBlackoutReaction(): void {
    const text = i18nStore.t().bubbleWoFixFuse;
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      wo.navigator.reset();
      wo.waitTimer = 0.4;
      this.emotes.spawnBubble(text, 'warn', wo.rig.root, 3.2);
    }
  }

  /**
   * Pops comic bubbles on all Staff WO when Budi blasts Koplo Remix at the Organ Tunggal Stage!
   */
  public triggerOrganRemixReaction(): void {
    const text = i18nStore.t().bubbleWoRemix;
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      wo.navigator.reset();
      wo.waitTimer = 0.2;
      this.emotes.spawnBubble(text, 'warn', wo.rig.root, 3.4);
    }
  }

  /**
   * Bark when a Staff WO sees Budi slipping into a hiding spot!
   */
  public notifyHideCaught(): void {
    const text = i18nStore.t().bubbleHideCaught;
    for (let i = 0; i < this.woGuards.length; i++) {
      if (this.woGuards[i].detecting) {
        this.emotes.spawnBubble(text, 'alert', this.woGuards[i].rig.root, 3.0);
        break;
      }
    }
  }

  public reset(): void {
    this.closeQteOverlay();

    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      const start = wo.waypoints[0];
      wo.rig.root.position.set(start.x, 0, start.z);
      wo.currentWp = 1;
      wo.waitTimer = 0.4;
      wo.detecting = false;
      wo.carryState = 'none';
      wo.stunTimer = 0;
      wo.investigateJailTimer = 0;
      wo.postLockAwayTimer = 0;
      wo.coneMesh.visible = true;
      wo.coneRim.visible = true;
      wo.navigator.reset();
      wo.animator.setHeadLookTarget(0, 0, 0);
      wo.animator.setState('walk');
    }

    for (let i = 0; i < this.ibuAgents.length; i++) {
      const ibu = this.ibuAgents[i];
      const start = ibu.waypoints[0];
      ibu.rig.root.position.set(start.x, 0, start.z);
      ibu.currentWp = 1;
      ibu.waitTimer = 0.6;
      ibu.state = 'roam';
      ibu.cooldownTimer = 0;
      ibu.rushTimer = 0;
      ibu.navigator.reset();
      ibu.animator.setHeadLookTarget(0, 0, 0);
      ibu.animator.setState('walk');
    }

    if (this.kangParkir) {
      const kp = this.kangParkir;
      const start = kp.waypoints[0];
      kp.rig.root.position.set(start.x, 0, start.z);
      kp.currentWp = 1;
      kp.waitTimer = 0.5;
      kp.distractedTimer = 0;
      kp.barkCooldown = 2.0;
      kp.navigator.reset();
      kp.animator.setHeadLookTarget(0, 0, 0);
      kp.animator.setState('idle');
    }

    if (this.dika) {
      this.dika.active = false;
      this.dika.rig.root.visible = false;
      this.dika.rig.root.position.set(0, 0, -10.5);
      this.dika.currentWp = 1;
      this.dika.waitTimer = 0.5;
      this.dika.barkCooldown = 0;
      this.dika.navigator.reset();
    }
  }

  public pushEnemiesBackFromPlayer(playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      if (wo.rig.root.position.distanceTo(playerPos) < 6.5) {
        const safeWp = wo.waypoints[0];
        wo.rig.root.position.set(safeWp.x, 0, safeWp.z);
        wo.navigator.reset();
        wo.waitTimer = 2.0;
      }
    }
    for (let i = 0; i < this.ibuAgents.length; i++) {
      const ibu = this.ibuAgents[i];
      ibu.state = 'cooldown';
      ibu.cooldownTimer = 10.0;
      ibu.navigator.reset();
    }
  }

  /**
   * Starts the physical Carry-to-Pos-Satpam sequence in Solo Story!
   * Picks the nearest non-stunned WO (or preferredWoId) and switches them to A* carry mode (75% speed).
   */
  public startCarryPlayer(playerPos: THREE.Vector3, preferredWoId?: string): string | null {
    this.closeQteOverlay();

    let chosen: WoGuardAgent | null = null;
    if (preferredWoId) {
      const found = this.woGuards.find((w) => w.id === preferredWoId && w.carryState === 'none');
      if (found) chosen = found;
    }
    if (!chosen) {
      let minD = Infinity;
      for (let i = 0; i < this.woGuards.length; i++) {
        const wo = this.woGuards[i];
        if (wo.carryState !== 'none') continue;
        const d = wo.rig.root.position.distanceTo(playerPos);
        if (d < minD) {
          minD = d;
          chosen = wo;
        }
      }
    }
    if (!chosen) return null;

    // Move WO cleanly right up to Budi if triggered by 100% suspicion at mid-range
    const dist = chosen.rig.root.position.distanceTo(playerPos);
    if (dist > 1.85) {
      const dx = chosen.rig.root.position.x - playerPos.x;
      const dz = chosen.rig.root.position.z - playerPos.z;
      const len = Math.hypot(dx, dz) || 1;
      const res = this.collision.resolveCircle(
        playerPos.x + (dx / len) * 0.75,
        playerPos.z + (dz / len) * 0.75,
        0.38,
        this.colScratch,
      );
      chosen.rig.root.position.set(res.x, 0, res.z);
    }

    chosen.carryState = 'carrying';
    chosen.stunTimer = 0;
    chosen.investigateJailTimer = 0;
    chosen.postLockAwayTimer = 0;
    chosen.navigator.reset();
    chosen.coneMesh.visible = false;
    chosen.coneRim.visible = false;
    chosen.animator.setState('carrying');
    this.emotes.spawnBubble('🚨 SINI KAMU! KE POS SATPAM!', 'alert', chosen.rig.root, 3.0);
    return chosen.id;
  }

  /**
   * Called when Budi hits 100% on MERONTA! Knocks back & stuns the carrying WO for 2.5s!
   */
  public stunCarryingWo(playerPos: THREE.Vector3): THREE.Vector3 | null {
    const carrier = this.woGuards.find((w) => w.carryState === 'carrying');
    if (!carrier) return null;

    carrier.carryState = 'stunned';
    carrier.stunTimer = 2.5;
    carrier.navigator.reset();
    carrier.coneMesh.visible = false;
    carrier.coneRim.visible = false;
    carrier.animator.setState('stunned');

    // Knockback slightly backward away from Budi
    const dx = carrier.rig.root.position.x - playerPos.x;
    const dz = carrier.rig.root.position.z - playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const pushed = this.collision.resolveCircle(
      carrier.rig.root.position.x + (dx / len) * 1.15,
      carrier.rig.root.position.z + (dz / len) * 1.15,
      0.38,
      this.colScratch,
    );
    carrier.rig.root.position.set(pushed.x, 0, pushed.z);
    this.emotes.spawnBubble('😵 AW! LICIN BANGET!', 'alert', carrier.rig.root, 2.8);
    return carrier.rig.root.position.clone();
  }

  /**
   * Called when carrying AI WO reaches Pos Satpam drop-off zone: locks prisoner inside
   * and immediately sends the WO back to patrol inside the venue so Budi gets a real lockpick window!
   */
  public finishCarryLockIn(woId: string): void {
    const wo = this.woGuards.find((w) => w.id === woId);
    if (!wo) return;
    wo.carryState = 'none';
    wo.stunTimer = 0;
    wo.investigateJailTimer = 0;
    wo.postLockAwayTimer = 14.0;
    wo.currentWp = 0;
    wo.waitTimer = 0.25;
    wo.navigator.reset();
    wo.coneMesh.visible = true;
    wo.coneRim.visible = true;
    wo.animator.setState('walk');
    this.emotes.spawnBubble('🔒 DUDUK MANIS DI POS SATPAM!', 'warn', wo.rig.root, 2.8);
  }

  /**
   * Called when Budi misses a Tusuk Sate lockpick skill-check (loud KLANG!):
   * draws the nearest non-stunned WO back toward Pos Satpam to check!
   */
  public alertNearestWoToPosSatpam(dropOffPos: Vec3): void {
    let best: WoGuardAgent | null = null;
    let bestD = Infinity;
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      if (wo.carryState !== 'none') continue;
      const d = Math.hypot(
        wo.rig.root.position.x - dropOffPos.x,
        wo.rig.root.position.z - dropOffPos.z,
      );
      if (d < bestD) {
        bestD = d;
        best = wo;
      }
    }
    if (!best) return;
    best.investigateJailTimer = 9.0;
    best.postLockAwayTimer = 0;
    best.navigator.reset();
    this.emotes.spawnBubble('🔊 Suara apa tuh di Pos Satpam?!', 'alert', best.rig.root, 3.0);
  }

  public getActiveCarrierId(): string | null {
    const c = this.woGuards.find((w) => w.carryState === 'carrying');
    return c ? c.id : null;
  }

  public triggerWhistleCatch(playerPos: THREE.Vector3): THREE.Vector3 {
    this.closeQteOverlay();

    let nearest = this.woGuards[0];
    let minD = Infinity;
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      const d = wo.rig.root.position.distanceTo(playerPos);
      if (d < minD) {
        minD = d;
        nearest = wo;
      }
    }

    if (nearest) {
      const dx = playerPos.x - nearest.rig.root.position.x;
      const dz = playerPos.z - nearest.rig.root.position.z;
      nearest.rig.root.rotation.y = Math.atan2(dx, dz);
      nearest.animator.setState('whistle');
      nearest.coneMat.color.setHex(0xe83a3a);
      nearest.coneMat.opacity = 0.48;
      nearest.rimMat.color.setHex(0xff4242);
      this.emotes.spawnBubble(i18nStore.t().bubbleWhistle, 'alert', nearest.rig.root, 4.0);
      return nearest.rig.root.position.clone();
    }

    return playerPos.clone();
  }

  public update(input: AiFrameInput): AiFrameOutput {
    if (this.qteActive) {
      this.qteTimeRemaining -= input.dt;
      this.updateQteTimerUi();
      if (this.qteTimeRemaining <= 0) {
        this.resolveQte(null);
      }
    }

    const worldDt = this.qteActive ? input.dt * 0.1 : input.dt;
    const playerStatus: PrisonerStatus = input.playerStatus ?? 'FREE';
    const isPlayerIncapacitated = playerStatus === 'CARRIED' || playerStatus === 'JAILED';
    const isSafelyHidden = (input.playerHidden && !input.hideCaught) || isPlayerIncapacitated;

    let playerInCone = false;
    let enforcerSpottedBluff = false;
    let starePenaltyTriggered = false;
    let hasDetectingWo = false;
    let grabTriggeredByWoId: string | null = null;
    let hasActiveCarrier = false;
    let carrierYaw = 0;
    let carrierArrivedAtJail = false;
    const disguise = input.disguiseId ?? 'batik_tamu';
    const isSeatedSafe = Boolean(input.playerSeated && !input.playerSitCaughtMidChase);

    // 1. Update 3x Staff WO Patrol, A* Chase, Carry-to-Jail, Stun, Vision Cones & Blackout Chaos
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      const pos = wo.rig.root.position;
      if (wo.enforcerBarkCooldown > 0) wo.enforcerBarkCooldown = Math.max(0, wo.enforcerBarkCooldown - worldDt);
      if (wo.stareBarkCooldown > 0) wo.stareBarkCooldown = Math.max(0, wo.stareBarkCooldown - worldDt);
      if (wo.postLockAwayTimer > 0) wo.postLockAwayTimer = Math.max(0, wo.postLockAwayTimer - worldDt);
      if (wo.investigateJailTimer > 0) wo.investigateJailTimer = Math.max(0, wo.investigateJailTimer - worldDt);
      if (wo.enforcerEyeSprite) {
        wo.enforcerEyeSprite.position.y = 1.88 + Math.sin(input.elapsed * 3.8) * 0.05;
      }

      // 1a. Stunned WO (after Budi breaks free via MERONTA!)
      if (wo.carryState === 'stunned') {
        wo.stunTimer = Math.max(0, wo.stunTimer - worldDt);
        wo.detecting = false;
        wo.coneMesh.visible = false;
        wo.coneRim.visible = false;
        wo.animator.setHeadLookTarget(0, 0, 0);
        wo.animator.setState('stunned');
        wo.animator.update(worldDt);
        if (wo.stunTimer <= 0) {
          wo.carryState = 'none';
          wo.coneMesh.visible = true;
          wo.coneRim.visible = true;
          wo.animator.setState('walk');
        }
        continue;
      }

      // 1b. Carrying WO: A* pathfind at 75% speed (2.25 m/s) straight to Pos Satpam drop-off!
      if (wo.carryState === 'carrying') {
        wo.detecting = false;
        wo.coneMesh.visible = false;
        wo.coneRim.visible = false;
        wo.flashlightBeam.visible = input.isBlackoutActive;
        const dropOff = input.posSatpamDropOff ?? { x: -15.5, y: 0, z: 13.2 };
        const distToDrop = Math.hypot(pos.x - dropOff.x, pos.z - dropOff.z);
        if (!input.isMatchEnded) {
          if (distToDrop <= 1.65) {
            carrierArrivedAtJail = true;
          } else {
            const st = this.steerAndMove(
              wo.id,
              wo.rig.root,
              wo.navigator,
              dropOff.x,
              dropOff.z,
              2.25, // 75% carry speed so Budi has a fair window to mash MERONTA!
              worldDt,
              input.neighbors,
              0.38,
            );
            if (st === 'arrived' || Math.hypot(pos.x - dropOff.x, pos.z - dropOff.z) <= 1.65) {
              carrierArrivedAtJail = true;
            } else if (st === 'stuck') {
              // Pull smoothly onto nearest walkable grid cell & force clean repath around walls!
              const snapped = { x: pos.x, z: pos.z };
              if (this.pathfinder.snapToWalkable(pos.x, pos.z, snapped)) {
                const sdx = snapped.x - pos.x;
                const sdz = snapped.z - pos.z;
                const sl = Math.hypot(sdx, sdz);
                if (sl > 0.05) {
                  const pull = Math.min(0.45, sl);
                  const r = this.collision.resolveCircle(
                    pos.x + (sdx / sl) * pull,
                    pos.z + (sdz / sl) * pull,
                    0.38,
                    this.colScratch,
                  );
                  pos.x = r.x;
                  pos.z = r.z;
                }
              }
              wo.navigator.reset();
            }
          }
        }
        wo.animator.setHeadLookTarget(0, 0, 0);
        wo.animator.setState('carrying');
        wo.animator.update(worldDt);
        wo.rig.root.updateMatrixWorld(true);
        wo.rig.carrySocket.getWorldPosition(this.carrierSocketPosScratch);
        hasActiveCarrier = true;
        carrierYaw = wo.rig.root.rotation.y;
        continue;
      }

      wo.coneMesh.visible = true;
      wo.coneRim.visible = true;

      const baseRange = input.woHighAlert ? wo.baseConeRange + 0.8 : wo.baseConeRange;
      const coneRange = input.isBlackoutActive ? baseRange * 0.44 : baseRange;
      wo.coneMesh.scale.setScalar(coneRange / wo.baseConeRange);
      wo.coneRim.scale.setScalar(coneRange / wo.baseConeRange);
      wo.flashlightBeam.visible = input.isBlackoutActive;

      const dx = input.playerPos.x - pos.x;
      const dz = input.playerPos.z - pos.z;
      const dist = Math.hypot(dx, dz);

      let seesPlayer = false;
      if (!input.isMatchEnded && !isSafelyHidden && dist <= coneRange) {
        const angleToPlayer = Math.atan2(dx, dz);
        let angleDiff = angleToPlayer - wo.rig.root.rotation.y;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

        if (Math.abs(angleDiff) <= wo.halfAngle) {
          if (this.collision.hasLineOfSight(pos.x, pos.z, input.playerPos.x, input.playerPos.z)) {
            seesPlayer = true;
          }
        }
      }

      // Act Normal Trigger: Standing uncomfortably close (<1.25m) staring directly at a WO for >2.5s!
      if (
        !input.isMatchEnded &&
        !isSafelyHidden &&
        !isSeatedSafe &&
        !input.playerActivelyEating &&
        !input.playerFakeCalling &&
        !input.playerCrowdBlending &&
        disguise !== 'staff_wo' &&
        dist < 1.25
      ) {
        const pYaw = input.playerRotY ?? 0;
        const angPlayerToWo = Math.atan2(pos.x - input.playerPos.x, pos.z - input.playerPos.z);
        let faceDiff = angPlayerToWo - pYaw;
        while (faceDiff > Math.PI) faceDiff -= Math.PI * 2;
        while (faceDiff < -Math.PI) faceDiff += Math.PI * 2;
        if (Math.abs(faceDiff) < 0.72) {
          wo.stareTimer += worldDt;
          if (wo.stareTimer >= 2.5 && wo.stareBarkCooldown <= 0) {
            wo.stareTimer = 0;
            wo.stareBarkCooldown = 7.0;
            starePenaltyTriggered = true;
            this.emotes.spawnBubble('Ngapain ngeliatin saya terus?!', 'alert', wo.rig.root, 2.8);
          }
        } else {
          wo.stareTimer = Math.max(0, wo.stareTimer - worldDt * 1.5);
        }
      } else {
        wo.stareTimer = Math.max(0, wo.stareTimer - worldDt * 2.0);
      }

      wo.detecting = seesPlayer;
      if (seesPlayer) {
        playerInCone = true;
        hasDetectingWo = true;
        this.detectingWoPosScratch.copy(pos);

        // THE ENFORCER TWIST (Kepala WO): Spots fake staff_wo uniform fast!
        if (wo.isEnforcer && disguise === 'staff_wo') {
          enforcerSpottedBluff = true;
          if (wo.enforcerBarkCooldown <= 0) {
            wo.enforcerBarkCooldown = 5.5;
            this.emotes.spawnBubble('Heh! Anak baru dari vendor mana?!', 'alert', wo.rig.root, 3.0);
          }
        }
      }

      // Color-code the ground Vision Cone
      const pulse = 0.5 + 0.5 * Math.sin(input.elapsed * 9.0);
      if (input.isBlackoutActive) {
        wo.coneMat.color.setHex(0x6fa4ff);
        wo.coneMat.opacity = 0.22 + pulse * 0.1;
        wo.rimMat.color.setHex(0xa8cbff);
      } else if (seesPlayer && input.suspicion >= 65) {
        wo.coneMat.color.setHex(0xe83a3a);
        wo.coneMat.opacity = 0.36 + pulse * 0.14;
        wo.rimMat.color.setHex(0xff3b3b);
      } else if (seesPlayer || input.woHighAlert) {
        wo.coneMat.color.setHex(0xf58a2c);
        wo.coneMat.opacity = 0.26 + pulse * 0.14;
        wo.rimMat.color.setHex(0xf7791e);
      } else {
        wo.coneMat.color.setHex(0xf2cf5b);
        wo.coneMat.opacity = 0.22;
        wo.rimMat.color.setHex(0xdcb13a);
      }

      if (!input.isMatchEnded) {
        if (!isSafelyHidden) {
          wo.animator.updateEyeContact(
            input.playerPos,
            input.playerEyeHeight,
            6.0,
            seesPlayer || input.playerAlertBoost || input.woHighAlert,
          );
        } else {
          wo.animator.setHeadLookTarget(0, 0, 0);
        }

        if (input.isBlackoutActive) {
          // Blackout: WOs pull out flashlights and rush to the Kitchen Fuse Box to fix the breaker!
          const fixTargetX = -15.6 - (i % 2) * 1.4;
          const fixTargetZ = -1.8 + (i - 1) * 1.3;
          const st = this.steerAndMove(
            wo.id,
            wo.rig.root,
            wo.navigator,
            fixTargetX,
            fixTargetZ,
            2.95,
            worldDt,
            input.neighbors,
            0.38,
          );
          wo.animator.setState(st === 'moving' ? 'walk' : 'panic');
        } else if (input.organRemixActive) {
          // Organ Tunggal Koplo Remix: ALL WOs rush to the SE Music Stage to turn off the DJ remix!
          const stageX = 7.4 + (i - 1) * 1.2;
          const stageZ = 4.2 + (i % 2) * 1.1;
          const st = this.steerAndMove(
            wo.id,
            wo.rig.root,
            wo.navigator,
            stageX,
            stageZ,
            3.25,
            worldDt,
            input.neighbors,
            0.38,
          );
          wo.animator.setState(st === 'moving' ? 'walk' : 'panic');
        } else if (seesPlayer && input.suspicion >= 65 && !input.playerActivelyEating && !input.playerGrabImmune) {
          const chaseSpeed = input.woHighAlert ? 3.45 : 3.0;
          if (dist <= 1.8 && input.suspicion >= 85 && !grabTriggeredByWoId) {
            grabTriggeredByWoId = wo.id;
          }
          if (dist > 1.05) {
            const st = this.steerAndMove(
              wo.id,
              wo.rig.root,
              wo.navigator,
              input.playerPos.x,
              input.playerPos.z,
              chaseSpeed,
              worldDt,
              input.neighbors,
              0.38,
            );
            wo.animator.setState(st === 'moving' ? 'walk' : 'idle');
          } else {
            this.turnSmoothly(wo.rig.root, Math.atan2(dx, dz), worldDt, 10);
            wo.animator.setState('idle');
          }
        } else if (wo.investigateJailTimer > 0 && input.posSatpamDropOff) {
          // Heard loud KLANG! from Tusuk Sate lockpick miss -> walk back toward Pos Satpam!
          const st = this.steerAndMove(
            wo.id,
            wo.rig.root,
            wo.navigator,
            input.posSatpamDropOff.x,
            input.posSatpamDropOff.z,
            2.65,
            worldDt,
            input.neighbors,
            0.38,
          );
          wo.animator.setState(st === 'moving' ? 'walk' : 'idle');
        } else if (seesPlayer && !input.playerActivelyEating) {
          this.turnSmoothly(wo.rig.root, Math.atan2(dx, dz), worldDt, 7);
          wo.animator.setState('idle');
        } else if (
          input.noisePos &&
          pos.distanceTo(input.noisePos) <= 8.5
        ) {
          // Tactile Hold-to-Pack/Scoop rustling sound draws nearby WO curiosity!
          const ndx = input.noisePos.x - pos.x;
          const ndz = input.noisePos.z - pos.z;
          this.turnSmoothly(wo.rig.root, Math.atan2(ndx, ndz), worldDt, 4.5);
          wo.animator.setState('idle');
        } else if (input.mcBuffetInspection && wo.id === 'wo_hall_patrol') {
          // MC Event C: Head WO rapidly sweeps to inspect the West Buffet!
          const st = this.steerAndMove(
            wo.id,
            wo.rig.root,
            wo.navigator,
            -9.4,
            -2.0,
            3.1,
            worldDt,
            input.neighbors,
            0.38,
          );
          wo.animator.setState(st === 'moving' ? 'walk' : 'idle');
        } else {
          const patrolSpeed = input.woHighAlert ? 2.55 : 2.0;
          this.stepWaypointPatrol(wo, patrolSpeed, worldDt, input.neighbors);
        }
      }

      wo.animator.update(worldDt);
    }

    // 2. Update 2x Ibu-Ibu Kepo Roam, A* Rush & QTE Trigger
    let triggeredQte = false;

    for (let i = 0; i < this.ibuAgents.length; i++) {
      const ibu = this.ibuAgents[i];
      const pos = ibu.rig.root.position;

      if (ibu.cooldownTimer > 0) {
        ibu.cooldownTimer = Math.max(0, ibu.cooldownTimer - worldDt);
        if (ibu.cooldownTimer === 0 && ibu.state === 'cooldown') {
          ibu.state = 'roam';
        }
      }

      const dx = input.playerPos.x - pos.x;
      const dz = input.playerPos.z - pos.z;
      const dist = Math.hypot(dx, dz);

      const playerImmune =
        input.playerFakeCalling ||
        input.playerActivelyEating ||
        isSeatedSafe ||
        Boolean(input.playerCrowdBlending) ||
        disguise === 'staff_wo' ||
        isSafelyHidden ||
        input.isBlackoutActive ||
        input.isMatchEnded ||
        this.qteActive;

      // Wearing staff_wo uniform makes Ibu Kepo politely back off!
      if (
        disguise === 'staff_wo' &&
        ibu.state === 'roam' &&
        ibu.cooldownTimer <= 0 &&
        dist <= 3.1 &&
        !input.isMatchEnded &&
        !isSafelyHidden
      ) {
        ibu.state = 'cooldown';
        ibu.cooldownTimer = 7.0;
        this.emotes.spawnBubble('Eh maaf Mas Panitia!', 'cream', ibu.rig.root, 2.4);
      }

      if (!input.isMatchEnded && !isSafelyHidden) {
        ibu.animator.updateEyeContact(
          input.playerPos,
          input.playerEyeHeight,
          6.0,
          ibu.state === 'rush' || ibu.state === 'talking' || input.playerAlertBoost,
        );
      } else {
        ibu.animator.setHeadLookTarget(0, 0, 0);
      }

      if (input.isBlackoutActive) {
        ibu.animator.setState('panic');
      } else if (ibu.state === 'roam') {
        if (
          !playerImmune &&
          dist <= 3.5 &&
          this.collision.hasLineOfSight(pos.x, pos.z, input.playerPos.x, input.playerPos.z)
        ) {
          ibu.state = 'rush';
          ibu.rushTimer = 0;
          ibu.navigator.reset();
          this.emotes.spawnBubble(i18nStore.t().bubbleIbuRush, 'alert', ibu.rig.root, 2.2);
        } else {
          this.stepWaypointPatrol(ibu, 1.75, worldDt, input.neighbors);
        }
      } else if (ibu.state === 'rush') {
        if (playerImmune || dist > 6.2) {
          ibu.state = 'cooldown';
          ibu.cooldownTimer = 4.0;
          ibu.navigator.reset();
          if (input.playerFakeCalling) {
            this.emotes.spawnBubble(i18nStore.t().bubbleIbuPhoneSkip, 'cream', ibu.rig.root, 2.0);
          }
        } else {
          ibu.rushTimer += worldDt;
          const rushSpeed = 4.2;
          if (dist > 1.35) {
            this.steerAndMove(
              ibu.id,
              ibu.rig.root,
              ibu.navigator,
              input.playerPos.x,
              input.playerPos.z,
              rushSpeed,
              worldDt,
              input.neighbors,
              0.36,
            );
          } else {
            this.turnSmoothly(ibu.rig.root, Math.atan2(dx, dz), worldDt, 12);
          }
          ibu.animator.setState('panic');

          if (dist <= 1.85 || ibu.rushTimer >= 1.45) {
            ibu.state = 'talking';
            ibu.animator.setState('nod');
            this.startQteDialog(ibu);
            triggeredQte = true;
          }
        }
      } else if (ibu.state === 'talking') {
        this.turnSmoothly(ibu.rig.root, Math.atan2(dx, dz), worldDt, 10);
        ibu.animator.setState('nod');
      } else {
        this.stepWaypointPatrol(ibu, 1.65, worldDt, input.neighbors);
      }

      ibu.animator.update(worldDt);
    }

    // 3. Update Funny Kang Parkir NPC in Zone 1 Outdoor Parkiran!
    if (this.kangParkir) {
      const kp = this.kangParkir;
      if (kp.barkCooldown > 0) {
        kp.barkCooldown = Math.max(0, kp.barkCooldown - worldDt);
      }

      if (kp.distractedTimer > 0) {
        kp.distractedTimer = Math.max(0, kp.distractedTimer - worldDt);
        const st = this.steerAndMove(
          kp.id,
          kp.rig.root,
          kp.navigator,
          kp.distractTarget.x,
          kp.distractTarget.z,
          3.4,
          worldDt,
          input.neighbors,
          0.36,
        );
        kp.animator.setState(st === 'moving' ? 'walk' : 'fan');
      } else {
        this.stepWaypointPatrol(kp, 1.55, worldDt, input.neighbors);

        // Occasional hilarious parking callout when Budi is nearby outdoors!
        if (!input.isMatchEnded && kp.barkCooldown <= 0) {
          const d = kp.rig.root.position.distanceTo(input.playerPos);
          if (d < 6.5) {
            kp.barkCooldown = 9.0;
            this.emotes.spawnBubble(i18nStore.t().bubbleParkirIdle, 'cream', kp.rig.root, 2.6);
          }
        }
      }
      kp.animator.update(worldDt);
    }

    // 4. Update Teman Kampus Kepo ("Dika") wild-card threat in Acts 3-4!
    let dikaSpottedPlayer = false;
    if (this.dika && this.dika.active) {
      const dk = this.dika;
      const pos = dk.rig.root.position;
      if (dk.barkCooldown > 0) {
        dk.barkCooldown = Math.max(0, dk.barkCooldown - worldDt);
      }

      const dx = input.playerPos.x - pos.x;
      const dz = input.playerPos.z - pos.z;
      const dist = Math.hypot(dx, dz);

      const dikaRange = input.isBlackoutActive ? 3.2 : 7.2;
      const dikaSeesBudi =
        !input.isMatchEnded &&
        !isSafelyHidden &&
        dist <= dikaRange &&
        this.collision.hasLineOfSight(pos.x, pos.z, input.playerPos.x, input.playerPos.z);

      if (dikaSeesBudi) {
        dk.animator.updateEyeContact(input.playerPos, input.playerEyeHeight, dikaRange, true);
        if (!input.hasNameTag) {
          dikaSpottedPlayer = true;
          hasDetectingWo = true;
          this.detectingWoPosScratch.copy(pos);
          if (dk.barkCooldown <= 0) {
            dk.barkCooldown = 5.5;
            this.emotes.spawnBubble(i18nStore.t().bubbleDikaSpot, 'alert', dk.rig.root, 3.0);
          }
          // Dika briskly chases Budi shouting!
          if (dist > 1.35) {
            this.steerAndMove(
              dk.id,
              dk.rig.root,
              dk.navigator,
              input.playerPos.x,
              input.playerPos.z,
              3.2,
              worldDt,
              input.neighbors,
              0.36,
            );
            dk.animator.setState('panic');
          } else {
            this.turnSmoothly(dk.rig.root, Math.atan2(dx, dz), worldDt, 10);
            dk.animator.setState('pose');
          }
        } else {
          // Wearing Name Tag Panitia fools Dika!
          if (dk.barkCooldown <= 0 && dist < 4.5) {
            dk.barkCooldown = 9.0;
            this.emotes.spawnBubble(i18nStore.t().bubbleDikaDisguise, 'cream', dk.rig.root, 2.6);
          }
          this.stepWaypointPatrol(dk, 2.0, worldDt, input.neighbors);
        }
      } else {
        dk.animator.setHeadLookTarget(0, 0, 0);
        this.stepWaypointPatrol(dk, 2.15, worldDt, input.neighbors);
      }

      dk.animator.update(worldDt);
    }

    this.frameOut.playerInWoVisionCone = playerInCone;
    this.frameOut.enforcerSpottedBluff = enforcerSpottedBluff;
    this.frameOut.starePenaltyTriggered = starePenaltyTriggered;
    this.frameOut.dikaSpottedPlayer = dikaSpottedPlayer;
    this.frameOut.detectingWoPos = hasDetectingWo ? this.detectingWoPosScratch : null;
    this.frameOut.triggeredQte = triggeredQte;
    this.frameOut.grabTriggeredByWoId = grabTriggeredByWoId;
    this.frameOut.carrierSocketWorldPos = hasActiveCarrier ? this.carrierSocketPosScratch : null;
    this.frameOut.carrierYaw = carrierYaw;
    this.frameOut.carrierArrivedAtJail = carrierArrivedAtJail;
    return this.frameOut;
  }

  public setVisible(visible: boolean): void {
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      wo.rig.root.visible = visible;
    }
    for (let i = 0; i < this.ibuAgents.length; i++) {
      this.ibuAgents[i].rig.root.visible = visible;
    }
    if (this.kangParkir) {
      this.kangParkir.rig.root.visible = visible;
    }
    if (this.dika) {
      this.dika.rig.root.visible = visible && this.dika.active;
    }
    if (!visible) {
      this.closeQteOverlay();
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleQteKeyDown);
    if (this.qteOverlayEl && this.qteOverlayEl.parentElement) {
      this.qteOverlayEl.parentElement.removeChild(this.qteOverlayEl);
    }
    this.qteOverlayEl = null;
  }

  private rebuildAgentPosList(): void {
    this.agentPosList.length = 0;
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      this.agentPosList.push({ id: wo.id, pos: wo.rig.root.position, isGuard: true });
    }
    for (let i = 0; i < this.ibuAgents.length; i++) {
      const ibu = this.ibuAgents[i];
      this.agentPosList.push({ id: ibu.id, pos: ibu.rig.root.position, isGuard: false });
    }
    if (this.kangParkir) {
      this.agentPosList.push({
        id: this.kangParkir.id,
        pos: this.kangParkir.rig.root.position,
        isGuard: false,
      });
    }
    if (this.dika) {
      this.agentPosList.push({
        id: this.dika.id,
        pos: this.dika.rig.root.position,
        isGuard: true,
      });
    }
  }

  private spawnWoGuards(): void {
    const configs: Array<{ id: string; waypoints: Vec3[] }> = [
      // Zone 4: Rotating VIP Lounge patrol guarding Zuppa Soup Emas & gated doorway!
      {
        id: 'wo_vip_guard',
        waypoints: [
          { x: 15.6, y: 0, z: -3.6 },
          { x: 15.6, y: 0, z: -14.2 },
          { x: 24.4, y: 0, z: -14.2 },
          { x: 24.4, y: 0, z: -3.4 },
          { x: 17.6, y: 0, z: 2.2 },
        ],
      },
      // Zone 2: Aula Utama & Buffet patrol!
      {
        id: 'wo_hall_patrol',
        waypoints: [
          { x: -9.0, y: 0, z: 6.2 },
          { x: -9.0, y: 0, z: -11.2 },
          { x: 9.0, y: 0, z: -11.2 },
          { x: 9.0, y: 0, z: 1.8 },
          { x: 0.0, y: 0, z: 6.8 },
        ],
      },
      // Zone 3: Dapur Katering & WO Locker corridor patrol!
      {
        id: 'wo_kitchen_patrol',
        waypoints: [
          { x: -16.2, y: 0, z: 2.2 },
          { x: -16.2, y: 0, z: -12.6 },
          { x: -22.4, y: 0, z: -12.6 },
          { x: -22.4, y: 0, z: 1.2 },
        ],
      },
    ];

    configs.forEach((cfg, idx) => {
      const isEnforcer = cfg.id === 'wo_vip_guard';
      const rig = createCharacter('wo_staff', {
        displayName: isEnforcer ? 'Kepala WO' : `WO #${idx + 1}`,
      });
      const start = cfg.waypoints[0];
      rig.root.position.set(start.x, 0, start.z);
      this.scene.add(rig.root);

      let enforcerEyeSprite: THREE.Sprite | null = null;
      if (isEnforcer) {
        enforcerEyeSprite = createEnforcerEyeSprite();
        rig.root.add(enforcerEyeSprite);
      }

      const baseConeRange = 6.0;
      const halfAngle = 0.56;

      const coneGeo = new THREE.CircleGeometry(
        baseConeRange,
        20,
        -Math.PI / 2 - halfAngle,
        halfAngle * 2,
      );
      coneGeo.rotateX(-Math.PI / 2);

      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xf2cf5b,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      coneMesh.position.y = 0.032;
      rig.root.add(coneMesh);

      const rimGeo = new THREE.RingGeometry(
        baseConeRange - 0.13,
        baseConeRange,
        20,
        1,
        -Math.PI / 2 - halfAngle,
        halfAngle * 2,
      );
      rimGeo.rotateX(-Math.PI / 2);
      const rimMat = new THREE.MeshBasicMaterial({
        color: 0xdcb13a,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const coneRim = new THREE.Mesh(rimGeo, rimMat);
      coneRim.position.y = 0.036;
      rig.root.add(coneRim);

      // 3D Flashlight Beam cone (visible when WOs pull out flashlights during Fuse Box Blackout!)
      const flGeo = new THREE.CylinderGeometry(0.08, 0.72, 3.2, 12, 1, true);
      flGeo.rotateX(Math.PI / 2);
      const flMat = new THREE.MeshBasicMaterial({
        color: 0xfff2a8,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const flashlightBeam = new THREE.Mesh(flGeo, flMat);
      flashlightBeam.position.set(0.22, 0.92, 1.75);
      flashlightBeam.visible = false;
      rig.root.add(flashlightBeam);

      this.woGuards.push({
        id: cfg.id,
        isEnforcer,
        enforcerEyeSprite,
        enforcerBarkCooldown: 0,
        stareTimer: 0,
        stareBarkCooldown: 0,
        carryState: 'none',
        stunTimer: 0,
        investigateJailTimer: 0,
        postLockAwayTimer: 0,
        rig,
        animator: new CharacterAnimator(rig, 'walk', idx * 1.1),
        navigator: new NpcNavigator(),
        waypoints: cfg.waypoints,
        currentWp: 1,
        waitTimer: 0.5,
        coneMesh,
        coneRim,
        coneMat,
        rimMat,
        flashlightBeam,
        detecting: false,
        baseConeRange,
        halfAngle,
      });
    });
  }

  private spawnIbuKepo(): void {
    const configs: Array<{ id: string; waypoints: Vec3[] }> = [
      {
        id: 'ibu_kepo_hall',
        waypoints: [
          { x: 1.8, y: 0, z: 5.5 },
          { x: 1.8, y: 0, z: -11.5 },
          { x: -1.8, y: 0, z: -11.5 },
          { x: -1.8, y: 0, z: 5.5 },
        ],
      },
      {
        id: 'ibu_kepo_buffet',
        waypoints: [
          { x: -9.0, y: 0, z: 4.5 },
          { x: -9.0, y: 0, z: -7.5 },
          { x: -1.5, y: 0, z: -12.4 },
          { x: 8.6, y: 0, z: -6.2 },
        ],
      },
    ];

    configs.forEach((cfg, idx) => {
      const rig = createCharacter('ibu_kepo', { displayName: `Ibu Kepo #${idx + 1}` });
      const start = cfg.waypoints[0];
      rig.root.position.set(start.x, 0, start.z);
      this.scene.add(rig.root);

      this.ibuAgents.push({
        id: cfg.id,
        rig,
        animator: new CharacterAnimator(rig, 'walk', idx * 1.5),
        navigator: new NpcNavigator(),
        waypoints: cfg.waypoints,
        currentWp: 1,
        waitTimer: 0.8,
        state: 'roam',
        cooldownTimer: 0,
        rushTimer: 0,
      });
    });
  }

  private spawnKangParkir(): void {
    const rig = createCharacter('guest_npc', {
      variantIndex: 0,
      displayName: 'Kang Parkir',
    });
    const waypoints: Vec3[] = [
      { x: -4.2, y: 0, z: 16.5 },
      { x: 3.6, y: 0, z: 17.6 },
      { x: -2.2, y: 0, z: 19.6 },
    ];
    rig.root.position.set(waypoints[0].x, 0, waypoints[0].z);
    this.scene.add(rig.root);

    this.kangParkir = {
      id: 'npc_kang_parkir',
      rig,
      animator: new CharacterAnimator(rig, 'walk', 0.4),
      navigator: new NpcNavigator(),
      waypoints,
      currentWp: 1,
      waitTimer: 0.6,
      distractedTimer: 0,
      distractTarget: { x: 15.0, y: 0, z: 19.6 },
      barkCooldown: 2.0,
    };
  }

  private spawnDikaAgent(): void {
    const rig = createCharacter('guest_npc', {
      variantIndex: 2,
      displayName: 'Dika (Teman Kampus)',
    });
    const waypoints: Vec3[] = [
      { x: 1.2, y: 0, z: -11.5 },
      { x: 9.2, y: 0, z: -4.2 },
      { x: 0.0, y: 0, z: 5.5 },
      { x: -8.8, y: 0, z: -4.2 },
    ];
    rig.root.position.set(waypoints[0].x, 0, waypoints[0].z);
    rig.root.visible = false;
    this.scene.add(rig.root);

    this.dika = {
      id: 'npc_dika_kampus',
      rig,
      animator: new CharacterAnimator(rig, 'walk', 0.9),
      navigator: new NpcNavigator(),
      waypoints,
      currentWp: 1,
      waitTimer: 0.5,
      active: false,
      barkCooldown: 0,
    };
  }

  /**
   * Steers and moves an NPC with:
   * - 0.75m arrival threshold + LOS waypoint skipping
   * - 1.5s Stuck Watchdog wall-normal nudge
   * - Rotation Deadzone (>0.2m/s actual horizontal speed) so NPCs NEVER twitch or spin!
   */
  private steerAndMove(
    id: string,
    root: THREE.Object3D,
    navigator: NpcNavigator,
    goalX: number,
    goalZ: number,
    speed: number,
    dt: number,
    neighbors: readonly SeparationNeighbor[],
    radius: number,
  ): SteeringStatus {
    const pos = root.position;
    const prevX = pos.x;
    const prevZ = pos.z;

    const status = navigator.computeSteering(
      this.pathfinder,
      id,
      pos.x,
      pos.z,
      goalX,
      goalZ,
      speed,
      dt,
      neighbors,
      this.steerVelScratch,
      0.75,
    );

    if (status === 'arrived') return 'arrived';

    if (status === 'stuck') {
      // Nudge smoothly away from the nearest wall/obstacle normal!
      if (this.collision.getNearestWallNormal(pos.x, pos.z, this.wallNormalScratch)) {
        const res = this.collision.resolveCircle(
          pos.x + this.wallNormalScratch.x * 0.4,
          pos.z + this.wallNormalScratch.z * 0.4,
          radius,
          this.colScratch,
        );
        pos.x = res.x;
        pos.z = res.z;
      }
      return 'stuck';
    }

    const res = this.collision.resolveCircle(
      pos.x + this.steerVelScratch.x * dt,
      pos.z + this.steerVelScratch.z * dt,
      radius,
      this.colScratch,
    );
    pos.x = res.x;
    pos.z = res.z;
    clampOutsidePelaminan(pos);

    // Rotation Deadzone: ONLY rotate smoothly when actual horizontal speed > 0.2m/s!
    root.rotation.y = rotateNpcWithDeadzone(
      root.rotation.y,
      pos.x - prevX,
      pos.z - prevZ,
      dt,
      8.5,
    );
    return 'moving';
  }

  private stepWaypointPatrol(
    agent: {
      id: string;
      rig: CharacterRig;
      animator: CharacterAnimator;
      navigator: NpcNavigator;
      waypoints: Vec3[];
      currentWp: number;
      waitTimer: number;
    },
    speed: number,
    dt: number,
    neighbors: readonly SeparationNeighbor[],
  ): void {
    if (agent.waitTimer > 0) {
      agent.waitTimer -= dt;
      agent.animator.setState('idle');
      return;
    }

    const wp = agent.waypoints[agent.currentWp];
    const status = this.steerAndMove(
      agent.id,
      agent.rig.root,
      agent.navigator,
      wp.x,
      wp.z,
      speed,
      dt,
      neighbors,
      0.36,
    );

    if (status === 'arrived') {
      agent.currentWp = (agent.currentWp + 1) % agent.waypoints.length;
      agent.waitTimer = 1.05;
      agent.animator.setState('idle');
    } else if (status === 'stuck') {
      // Immediately pick a different valid open waypoint!
      const len = agent.waypoints.length;
      if (len > 1) {
        const step = len > 2 ? 1 + (Math.floor(Math.random() * (len - 1))) : 1;
        agent.currentWp = (agent.currentWp + step) % len;
      }
      agent.waitTimer = 0.15;
      agent.animator.setState('idle');
    } else {
      agent.animator.setState('walk');
    }
  }

  private turnSmoothly(obj: THREE.Object3D, desiredRotY: number, dt: number, speed: number): void {
    let diff = desiredRotY - obj.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    obj.rotation.y += diff * (1 - Math.exp(-speed * dt));
  }

  private mountQteModal(): void {
    const overlay = document.createElement('div');
    overlay.className = 'qte-overlay';
    overlay.innerHTML = `
      <div class="qte-card">
        <div class="qte-comic-burst">❗ KEPO ALERT!</div>
        <div class="qte-header">
          <div class="qte-speaker">
            <span class="qte-avatar">👵</span>
            <div>
              <div class="qte-name">Ibu Kepo Nanya!</div>
              <div class="qte-sub">Jawab cepat & santai sebelum curiga!</div>
            </div>
          </div>
          <span class="qte-timer-text">5.0s</span>
        </div>
        <div class="qte-timer-track">
          <div class="qte-timer-fill"></div>
        </div>
        <div class="qte-prompt"></div>
        <div class="qte-choices">
          <button type="button" class="qte-choice-btn" data-idx="0"></button>
          <button type="button" class="qte-choice-btn" data-idx="1"></button>
          <button type="button" class="qte-choice-btn" data-idx="2"></button>
        </div>
      </div>
    `;

    this.qtePromptEl = overlay.querySelector('.qte-prompt') as HTMLDivElement;
    this.qteTimerFillEl = overlay.querySelector('.qte-timer-fill') as HTMLDivElement;
    this.qteTimerTextEl = overlay.querySelector('.qte-timer-text') as HTMLSpanElement;
    this.qteChoiceBtns = Array.from(overlay.querySelectorAll('.qte-choice-btn'));

    this.qteChoiceBtns.forEach((btn, idx) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.qteActive) {
          this.resolveQte(idx);
        }
      });
    });

    document.body.appendChild(overlay);
    this.qteOverlayEl = overlay;
  }

  private startQteDialog(ibu: IbuKepoAgent): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.qteActive = true;
    this.qteTimeRemaining = this.qteDuration;
    this.activeQteIbu = ibu;

    const tr = i18nStore.t();
    const questions = tr.qteQuestions;
    let idx = Math.floor(Math.random() * questions.length);
    if (idx === this.lastQuestionIdx) {
      idx = (idx + 1) % questions.length;
    }
    this.lastQuestionIdx = idx;

    const q = questions[idx];
    this.activeQuestion = q;

    const nameEl = this.qteOverlayEl?.querySelector('.qte-name');
    const subEl = this.qteOverlayEl?.querySelector('.qte-sub');
    if (nameEl) nameEl.textContent = tr.qteSpeakerName;
    if (subEl) subEl.textContent = tr.qteSpeakerSub;

    this.shuffledChoices = [...q.choices];
    for (let i = this.shuffledChoices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = this.shuffledChoices[i];
      this.shuffledChoices[i] = this.shuffledChoices[j];
      this.shuffledChoices[j] = tmp;
    }

    if (this.qtePromptEl) {
      this.qtePromptEl.textContent = `"${q.prompt}"`;
    }

    this.qteChoiceBtns.forEach((btn, i) => {
      const ch = this.shuffledChoices[i];
      btn.innerHTML = `<span class="qte-choice-key">${i + 1}</span><span>${ch.text}</span>`;
    });

    this.updateQteTimerUi();
    this.qteOverlayEl?.classList.add('open');
  }

  private updateQteTimerUi(): void {
    const pct = Math.max(0, Math.min(100, (this.qteTimeRemaining / this.qteDuration) * 100));
    if (this.qteTimerFillEl) {
      this.qteTimerFillEl.style.width = `${pct.toFixed(1)}%`;
    }
    if (this.qteTimerTextEl) {
      this.qteTimerTextEl.textContent = `${Math.max(0, this.qteTimeRemaining).toFixed(1)}s`;
    }
  }

  private resolveQte(choiceIndex: number | null): void {
    if (!this.qteActive || !this.activeQuestion) return;

    let res: QteResolution;
    if (choiceIndex === null || !this.shuffledChoices[choiceIndex]) {
      res = {
        suspicionDelta: 25,
        ibuReply: i18nStore.t().qteTimeoutReply,
        timedOut: true,
        outcome: 'blunder',
      };
    } else {
      const ch = this.shuffledChoices[choiceIndex];
      res = {
        suspicionDelta: ch.suspicionDelta,
        ibuReply: ch.ibuReply,
        timedOut: false,
        outcome: ch.outcome,
      };
    }

    const ibu = this.activeQteIbu;
    this.closeQteOverlay();

    if (ibu) {
      ibu.state = 'cooldown';
      ibu.cooldownTimer = 12.0;
      ibu.navigator.reset();
      const tone = res.outcome === 'smooth' ? 'good' : res.outcome === 'blunder' ? 'alert' : 'cream';
      this.emotes.spawnBubble(res.ibuReply, tone, ibu.rig.root, 3.0);
    }

    this.onQteResolvedCallback?.(res);
  }

  private closeQteOverlay(): void {
    this.qteActive = false;
    this.activeQteIbu = null;
    this.activeQuestion = null;
    this.qteOverlayEl?.classList.remove('open');
  }

  private readonly handleQteKeyDown = (e: KeyboardEvent): void => {
    if (!this.qteActive || e.repeat) return;
    if (e.code === 'Digit1') {
      e.preventDefault();
      this.resolveQte(0);
    } else if (e.code === 'Digit2') {
      e.preventDefault();
      this.resolveQte(1);
    } else if (e.code === 'Digit3') {
      e.preventDefault();
      this.resolveQte(2);
    }
  };
}
