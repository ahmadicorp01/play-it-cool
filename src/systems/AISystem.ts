import * as THREE from 'three';
import type { Vec3 } from '../types/game.types';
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
  playerEyeHeight: number;
  playerAlertBoost: boolean;
  woHighAlert: boolean;
  suspicion: number;
  hasNameTag: boolean;
  playerFakeCalling: boolean;
  playerActivelyEating: boolean;
  playerHidden: boolean;
  hideCaught: boolean;
  isBlackoutActive: boolean;
  organRemixActive: boolean;
  mcBuffetInspection: boolean;
  noisePos: THREE.Vector3 | null;
  isQteActive: boolean;
  isMatchEnded: boolean;
  neighbors: readonly SeparationNeighbor[];
}

export interface AiFrameOutput {
  playerInWoVisionCone: boolean;
  dikaSpottedPlayer: boolean;
  detectingWoPos: THREE.Vector3 | null;
  allAgentPositions: Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }>;
  triggeredQte: boolean;
}

interface WoGuardAgent {
  id: string;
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
  private readonly steerVelScratch: Vec2Point = { x: 0, z: 0 };
  private readonly wallNormalScratch: Vec2Point = { x: 0, z: 0 };
  private readonly colScratch: CollisionResolution = { x: 0, z: 0, collided: false };
  private readonly frameOut: AiFrameOutput = {
    playerInWoVisionCone: false,
    dikaSpottedPlayer: false,
    detectingWoPos: null,
    allAgentPositions: [],
    triggeredQte: false,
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
    const isSafelyHidden = input.playerHidden && !input.hideCaught;

    let playerInCone = false;
    let hasDetectingWo = false;

    // 1. Update 3x Staff WO Patrol, A* Chase, Vision Cones, Blackout Chaos & Eye-Contact
    for (let i = 0; i < this.woGuards.length; i++) {
      const wo = this.woGuards[i];
      const pos = wo.rig.root.position;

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

      wo.detecting = seesPlayer;
      if (seesPlayer) {
        playerInCone = true;
        hasDetectingWo = true;
        this.detectingWoPosScratch.copy(pos);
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
        } else if (seesPlayer && input.suspicion >= 65 && !input.playerActivelyEating) {
          const chaseSpeed = input.woHighAlert ? 3.45 : 3.0;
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
        isSafelyHidden ||
        input.isBlackoutActive ||
        input.isMatchEnded ||
        this.qteActive;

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
    this.frameOut.dikaSpottedPlayer = dikaSpottedPlayer;
    this.frameOut.detectingWoPos = hasDetectingWo ? this.detectingWoPosScratch : null;
    this.frameOut.triggeredQte = triggeredQte;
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
      const rig = createCharacter('wo_staff', { displayName: `WO #${idx + 1}` });
      const start = cfg.waypoints[0];
      rig.root.position.set(start.x, 0, start.z);
      this.scene.add(rig.root);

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
