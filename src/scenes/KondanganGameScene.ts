import * as THREE from 'three';
import type {
  AnimationState,
  HidingSpotConfig,
  ItemType,
  MapConfig,
  MapZoneConfig,
  PrisonerStatus,
  Vec3,
  WorldInteractableConfig,
} from '../types/game.types';
import type { IStateSync } from '../network/IStateSync';
import {
  CharacterAnimator,
  createCharacter,
  createWeddingCouple,
  type CharacterRig,
  type WeddingCoupleHandle,
} from '../graphics/CharacterFactory';
import { createProp } from '../graphics/PropFactory';
import { FirstPersonViewmodel } from '../graphics/FirstPersonViewmodel';
import { VFXManager } from '../graphics/VFXManager';
import { SoundEngine } from '../audio/SoundEngine';
import { i18nStore, type GraphicsQuality } from '../i18n/translations';
import { CollisionSystem, type CollisionResolution } from '../engine/CollisionSystem';
import {
  GridPathfinder,
  NpcNavigator,
  rotateNpcWithDeadzone,
  type SeparationNeighbor,
  type Vec2Point,
} from '../engine/Pathfinding';
import { CameraController } from '../engine/CameraController';
import { InputManager } from '../engine/InputManager';
import { MapBuilder, type BuiltMap, type WorldPickupHandle } from '../engine/MapBuilder';
import {
  MissionSystem,
  type CampaignAct,
  type MissionObjectiveId,
} from '../systems/MissionSystem';
import { SuspicionSystem } from '../systems/SuspicionSystem';
import { EmoteSystem, type TacticalEmoteId } from '../systems/EmoteSystem';
import {
  AISystem,
  WEDDING_CHAIR_SPOTS,
  clampOutsidePelaminan,
  type WeddingChairSpot,
} from '../systems/AISystem';
import {
  DisguiseSystem,
  applyDisguiseToRig,
  type DisguiseId,
} from '../systems/DisguiseSystem';
import { GameStateManager, formatMatchTime } from '../systems/GameStateManager';
import { WeddingEventDirector } from '../systems/WeddingEventDirector';
import { MainMenuOverlay } from '../ui/MainMenuOverlay';
import { PrologueOverlay } from '../ui/PrologueOverlay';
import { GameIcons } from '../ui/GameIcons';
import { BlindOverlay } from '../ui/BlindOverlay';
import {
  MP_QUICK_CHAT_LINES,
  SupabaseStateSync,
  sanitizeRoomCode,
  type MpMatchDurationMinutes,
  type MpMatchEndPacket,
  type MpMatchStartPacket,
  type MpRole,
} from '../network/SupabaseStateSync';
import { MultiplayerLobby } from '../ui/MultiplayerLobby';
import {
  MP_NPC_MIMIC_SPEED,
  MultiplayerMatchController,
  POS_SATPAM_DROPOFF_POS,
  POS_SATPAM_GATE_POS,
  POS_SATPAM_POS,
  POS_SATPAM_RELEASE_POS,
} from '../systems/MultiplayerMatchController';

interface AmbientNpcAgent {
  id: string;
  rig: CharacterRig;
  animator: CharacterAnimator;
  navigator: NpcNavigator;
  waypoints: Vec3[];
  currentWaypoint: number;
  waitTimer: number;
  idleAnim: AnimationState;
  moveSpeed: number;
  seated: boolean;
  baseRotY: number;
}

const AMBIENT_IDLE_POOL: AnimationState[] = ['idle', 'eat', 'phone', 'fan', 'nod', 'pose'];
const SEATED_IDLE_POOL: AnimationState[] = ['idle', 'fan', 'nod', 'phone'];

/**
 * Playable Phase 5B Map Kondangan Scene:
 * - Warm Golden-Afternoon / Evening Indonesian Wedding Tent Venue w/ Ceiling Canopy,
 *   65 Glowing String Lights, Lush Multi-Layered Planters, 3D Signboards, & Bride/Groom Couple
 * - Cinematic Eye-Level Main Menu orbiting Budi sweating nervously near the West Buffet
 * - Dual Eye-Level Camera (FPS w/ 3D Hand Viewmodel + Close Over-The-Shoulder TPS)
 * - Chunky Tactile 2-Thumb Mobile Game HUD (Expressive Budi Suspicion Bar, Priority Objective
 *   + Live Directional Compass + Expandable Checklist, Sprint/Camera/Emote Thumb Arc)
 * - Anti-Nabrak Grid A* Pathfinding + Boids Separation + "Act Normal" Eye-Contact Head-Tracking
 * - Optimized 60 FPS / <50 Draw Calls pipeline
 */
export class KondanganGameScene {
  private readonly container: HTMLElement;
  private readonly stateSync: IStateSync;
  private readonly mapConfig: MapConfig;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hallGlow: THREE.PointLight;
  private readonly stageGlow: THREE.PointLight;
  private readonly carpetBounceLight: THREE.PointLight;
  private readonly kitchenFluoroLight: THREE.PointLight;
  private readonly vipLuxuryLight: THREE.PointLight;
  private readonly vipZuppaSpot: THREE.PointLight;
  private readonly discoLights: THREE.PointLight[] = [];
  private readonly woFlashlight: THREE.SpotLight;
  private readonly woFlashlightTarget: THREE.Object3D;
  private mpHitStopTimer = 0;

  private readonly collision = new CollisionSystem();
  private readonly pathfinder = new GridPathfinder();
  private readonly cameraController: CameraController;
  private readonly viewModel: FirstPersonViewmodel;
  private readonly input: InputManager;
  private readonly builtMap: BuiltMap;
  private readonly weddingCouple: WeddingCoupleHandle;

  // Game Systems
  private readonly sound = new SoundEngine();
  private readonly vfx: VFXManager;
  private readonly missions = new MissionSystem();
  private readonly suspicion = new SuspicionSystem();
  private readonly disguise = new DisguiseSystem();
  private readonly emotes: EmoteSystem;
  private readonly ai: AISystem;
  private readonly gameState: GameStateManager;
  private readonly eventDirector: WeddingEventDirector;
  private readonly mainMenu: MainMenuOverlay;
  private readonly prologue: PrologueOverlay;
  private readonly unsubI18n: () => void;

  // Phase 7 Online Asymmetric Multiplayer ("Mode Mabar: WO vs Penyusup")
  private readonly mpSync: SupabaseStateSync;
  private readonly mpLobby: MultiplayerLobby;
  private readonly mpController: MultiplayerMatchController;
  private mpModeActive = false;
  private mpRescueProgress = 0;
  private mpPickpocketTargetId: string | null = null;
  private mpPickpocketProgress = 0;
  private mpLocalEmoteAnim: TacticalEmoteId | null = null;
  private mpLocalEmoteTimer = 0;
  private mpLastHudRenderKey = '';
  private mpHudEl: HTMLDivElement | null = null;
  private mpMimicBtnEl: HTMLButtonElement | null = null;
  private mpPocketBtnEl: HTMLButtonElement | null = null;
  private mpFakeNoiseBtnEl: HTMLButtonElement | null = null;
  private blindOverlay: BlindOverlay | null = null;
  private mpSouvenirProgress = 0;
  private readonly mpNeExitPos = new THREE.Vector3(24.0, 0, -16.5);
  private mpDetectiveBtnEl: HTMLButtonElement | null = null;
  private mpQuickChatShellEl: HTMLDivElement | null = null;
  private mpQuickChatMenuOpen = false;
  private mpStatusBannerEl: HTMLDivElement | null = null;
  private mpDangerVignetteEl: HTMLDivElement | null = null;
  private readonly seatedCamTargetScratch = new THREE.Vector3();
  private lastOfflinePracticeConfig: {
    role: MpRole;
    duration: MpMatchDurationMinutes;
    nickname: string;
  } | null = null;

  // Player Budi
  private readonly playerId = 'player_budi';
  private readonly playerRig: CharacterRig;
  private readonly playerAnimator: CharacterAnimator;
  private readonly playerPos = new THREE.Vector3();
  private readonly spawnPoint = new THREE.Vector3();
  private readonly spawnRotY: number;
  private playerRotY = Math.PI;
  private playerVelX = 0;
  private playerVelZ = 0;
  private equippedMesh: THREE.Object3D | null = null;
  private equippedItemType: ItemType = 'none';
  private caughtFocusPos: THREE.Vector3 | null = null;
  private prevDetectingWo = false;
  private recentEmoteBlunderTimer = 0;
  private lastPlayerSprinting = false;

  // Ambient Guest NPCs (9 Seated on chairs + Chatting Pair + A* Roaming)
  private readonly ambientNpcs: AmbientNpcAgent[] = [];
  private readonly receptionPos = new THREE.Vector3(4.1, 0, 10.1);
  private readonly blowerPositions: Vec3[] = [];
  private readonly objectiveCoords: Record<MissionObjectiveId, { x: number; z: number }>;

  // Pre-allocated scratch buffers (ZERO per-frame allocations!)
  private readonly neighborsPool: SeparationNeighbor[] = [];
  private readonly steerVelScratch: Vec2Point = { x: 0, z: 0 };
  private readonly wallNormalScratch: Vec2Point = { x: 0, z: 0 };
  private readonly colScratch: CollisionResolution = { x: 0, z: 0, collided: false };
  private readonly cineMidScratch = new THREE.Vector3();
  private readonly cineOffsetScratch = new THREE.Vector3();

  // Phase 6A Stealth Adventure state (Hiding Spots, Fuse Box Blackout, Clues, Guestbook Checkpoint)
  private activeHidingSpot: HidingSpotConfig | null = null;
  private hideCaught = false;
  private hidePeekYawOffset = 0;
  private nearestHidingSpot: HidingSpotConfig | null = null;
  private nearestInteractable: WorldInteractableConfig | null = null;
  private nearKangParkir = false;
  private blackoutTimer = 0;
  private fuseCooldown = 0;
  private guestbookCleared = false;
  private gateWarningTriggered = false;
  private prevPlayerZ = 20.5;
  private lastPlayerInWoCone = false;
  private readonly discoveredClues = new Set<string>();
  private hidePeekOverlayEl: HTMLDivElement | null = null;
  private clueBannerEl: HTMLDivElement | null = null;
  private clueBannerTimer = 0;

  // Phase 6B Campaign, Micro-Interactions, Lockdown, Organ Remix & Viral Ending state
  private readonly organStagePos = new THREE.Vector3(9.8, 0, 6.8);
  private readonly sideExitPos = new THREE.Vector3(-9.4, 0, 11.4);
  private readonly pelaminanPromptPos = new THREE.Vector3(0, 0, -13.4);
  private readonly kruRackPos = new THREE.Vector3(-20.8, 0, -12.6);
  private readonly woLockerSwapPos = new THREE.Vector3(-23.3, 0, -17.3);
  private readonly souvenirBoxPos = new THREE.Vector3(2.5, 0, 11.4);
  private readonly mabarSwapBoothPos = new THREE.Vector3(-15.8, 0, -17.4);
  private lockdownBarrierMesh: THREE.Group | null = null;
  private viralSpotlightMesh: THREE.Mesh | null = null;
  private souvenirBoxMesh: THREE.Group | null = null;
  private soloSeatedChair: WeddingChairSpot | null = null;
  private soloSitCaughtMidChase = false;
  private crowdBlendTimer = 0;
  private npcBumpCount = 0;
  private npcBumpCooldown = 0;
  private npcCoolBarkCooldown = 0;
  private kruVipWarnCooldown = 0;
  private woSuitHoldProgress = 0;
  private nearKruRack = false;
  private nearWoLockerSwap = false;
  private nearSouvenirBox = false;
  private nearEmptySoloChair: WeddingChairSpot | null = null;
  private nearCrowdBlend = false;
  private organRemixTimer = 0;
  private organRemixCooldown = 0;
  private nearOrganStage = false;
  private nearViralPelaminan = false;
  private guestbookModalOpen = false;
  private guestbookOverlayEl: HTMLDivElement | null = null;
  private storyBannerEl: HTMLDivElement | null = null;
  private storyBannerTimer = 0;
  private holdRingShellEl: HTMLDivElement | null = null;
  private holdRingFillEl: SVGCircleElement | null = null;
  private holdRingPctEl: HTMLSpanElement | null = null;
  private holdRingLabelEl: HTMLDivElement | null = null;
  private holdTargetPickup: WorldPickupHandle | null = null;
  private holdProgress = 0;
  private holdRustleAccum = 0;
  private activeNoisePos: THREE.Vector3 | null = null;
  private buffetInteractCooldown = 0;
  private lastLookDeltaYaw = 0;
  private lastLookDeltaPitch = 0;
  private readonly holdDuration = 3.0;
  private readonly buffetServeDuration = 1.2;

  // Carry-to-Jail, MERONTA! Struggle & 3-Stage Tusuk Sate Lockpick Escape state (Solo + MP)
  private soloPrisonerStatus: PrisonerStatus = 'FREE';
  private soloTimesJailed = 0;
  private soloStrugglePct = 0;
  private soloSpeedBoostTimer = 0;
  private soloGrabImmunityTimer = 0;
  private soloCarrierWoId: string | null = null;
  private soloGateAutoCloseTimer = 0;
  private soloGateBangCooldown = 0;
  private merontaOverlayEl: HTMLDivElement | null = null;
  private merontaFillEl: HTMLDivElement | null = null;
  private merontaPctEl: HTMLSpanElement | null = null;
  private merontaTapBtnEl: HTMLButtonElement | null = null;
  private lockpickOverlayEl: HTMLDivElement | null = null;
  private lockpickCardEl: HTMLDivElement | null = null;
  private lockpickZoneArcEl: SVGCircleElement | null = null;
  private lockpickNeedleEl: SVGGElement | null = null;
  private lockpickPinEls: HTMLSpanElement[] = [];
  private lockpickActive = false;
  private lockpickStage = 0;
  private lockpickNeedleDeg = 0;
  private lockpickZoneStartDeg = 120;
  private lockpickZoneSpanDeg = 64;
  private lockpickFlashTimer = 0;
  private woBeaconEl: HTMLDivElement | null = null;
  private woBeaconArrowEl: HTMLSpanElement | null = null;
  private woBeaconTextEl: HTMLSpanElement | null = null;

  // HUD DOM elements + dirty-check caches
  private readonly showPerfDebug: boolean;
  private hudRoot: HTMLDivElement | null = null;
  private crosshairEl: HTMLDivElement | null = null;
  private missionWidgetEl: HTMLDivElement | null = null;
  private priorityPillEl: HTMLButtonElement | null = null;
  private compassArrowEl: HTMLSpanElement | null = null;
  private priorityProgressEl: HTMLSpanElement | null = null;
  private priorityLabelEl: HTMLSpanElement | null = null;
  private missionHeaderEl: HTMLSpanElement | null = null;
  private missionListEl: HTMLUListElement | null = null;
  private missionSideListEl: HTMLUListElement | null = null;
  private missionSideCountEl: HTMLSpanElement | null = null;
  private suspicionShellEl: HTMLDivElement | null = null;
  private budiMoodFaceEl: HTMLDivElement | null = null;
  private suspicionTitleEl: HTMLSpanElement | null = null;
  private suspicionFillEl: HTMLDivElement | null = null;
  private suspicionTextEl: HTMLSpanElement | null = null;
  private zonePillEl: HTMLDivElement | null = null;
  private buffChipsEl: HTMLDivElement | null = null;
  private perfBadgeEl: HTMLSpanElement | null = null;
  private hudMuteBtn: HTMLButtonElement | null = null;
  private hudLangBtn: HTMLButtonElement | null = null;
  private hudQualBtn: HTMLButtonElement | null = null;
  private hudFullscreenBtn: HTMLButtonElement | null = null;
  private hudMenuBtn: HTMLButtonElement | null = null;
  private toastEl: HTMLDivElement | null = null;
  private toastTimer = 0;

  private currentPriorityId: MissionObjectiveId = 'sate';
  private lastZoneText = '';
  private lastSusPct = -1;
  private lastSusText = '';
  private lastMoodTier = '';
  private lastCompassDeg = -999;

  // Loop & performance tracking
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private nearestPickup: WorldPickupHandle | null = null;
  private currentZone: MapZoneConfig | null = null;

  constructor(container: HTMLElement, stateSync: IStateSync, mapConfig: MapConfig) {
    this.container = container;
    this.stateSync = stateSync;
    this.mapConfig = mapConfig;
    this.showPerfDebug = new URLSearchParams(window.location.search).get('debug') === '1';

    // Map each objective ID to its world coordinates for the live directional compass
    const findPickupCoord = (id: string, fallback: { x: number; z: number }) => {
      const p = mapConfig.pickups.find((x) => x.id === id);
      return p ? { x: p.position.x, z: p.position.z } : fallback;
    };
    const gateMarker = mapConfig.zones.find((z) => z.kind === 'entrance_gate')?.markerPosition;
    const fuseInter = mapConfig.interactables?.find((x) => x.kind === 'fuse_box');
    this.objectiveCoords = {
      infiltrate: { x: 3.6, z: 11.7 },
      sate: findPickupCoord('pickup_plate_sate', { x: -11.05, z: 0.7 }),
      rendang: findPickupCoord('pickup_plate_rendang', { x: -11.05, z: -4.1 }),
      nametag: findPickupCoord('pickup_nametag_panitia', { x: -23.2, z: -15.6 }),
      kresek: findPickupCoord('pickup_kresek_loot', { x: -24.2, z: -4.5 }),
      zuppa: findPickupCoord('pickup_zuppa_vip_1', { x: 21.8, z: -11.5 }),
      distraction: fuseInter ? { x: fuseInter.position.x, z: fuseInter.position.z } : { x: -13.5, z: -1.8 },
      escape: gateMarker ? { x: gateMarker.x, z: gateMarker.z } : { x: 0, z: 12.8 },
    };

    // Renderer tuned for bright stylized 60 FPS PBR on desktop & Android
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Rich Evening Golden-Hour Indonesian Wedding Atmosphere (high visual contrast — never flat beige!)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xebd2ad);
    this.scene.fog = new THREE.FogExp2(0xe9cfa8, 0.0145);

    // Dual Eye-Level Camera (default FPS) + 3D First-Person Hand Viewmodel
    this.camera = new THREE.PerspectiveCamera(
      68,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.06,
      145,
    );
    this.scene.add(this.camera);

    this.viewModel = new FirstPersonViewmodel();
    this.camera.add(this.viewModel.root);

    this.cameraController = new CameraController(this.camera, 'fps');
    this.cameraController.setWorldBounds(mapConfig.bounds);
    this.cameraController.setCollisionSystem(this.collision);

    // Multi-Zone Lighting Mood (STRICTLY 1 shadow caster 1024px — crisp shadows, glowing warm bulbs, distinct zones!)
    this.hemiLight = new THREE.HemisphereLight(0xffdfb0, 0x5c3e2b, 0.78);
    this.hemiLight.position.set(0, 18, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd088, 1.55);
    this.sunLight.position.set(9, 15, 10);
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 42;
    const d = 15.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight(0xffb478, 0.42);
    rim.castShadow = false;
    rim.position.set(-10, 6, -11);
    this.scene.add(rim);

    // Zone 2 (Aula Utama): Warm golden-amber festive overhead glow + subtle crimson carpet rim bounce
    this.hallGlow = new THREE.PointLight(0xffb347, 5.6, 28, 1.45);
    this.hallGlow.position.set(0, 5.2, -1.5);
    this.hallGlow.castShadow = false;
    this.scene.add(this.hallGlow);

    this.carpetBounceLight = new THREE.PointLight(0xd9483b, 1.85, 18, 1.6);
    this.carpetBounceLight.position.set(0, 1.25, 0.5);
    this.carpetBounceLight.castShadow = false;
    this.scene.add(this.carpetBounceLight);

    this.stageGlow = new THREE.PointLight(0xffc864, 5.2, 22, 1.45);
    this.stageGlow.position.set(0, 4.9, -14.2);
    this.stageGlow.castShadow = false;
    this.scene.add(this.stageGlow);

    // Zone 3 (Dapur Katering West Wing): Cool crisp white-cyan fluorescent stealth backroom lighting!
    this.kitchenFluoroLight = new THREE.PointLight(0xc2f0ff, 5.4, 23, 1.45);
    this.kitchenFluoroLight.position.set(-20.0, 4.9, -4.5);
    this.kitchenFluoroLight.castShadow = false;
    this.scene.add(this.kitchenFluoroLight);

    // Zone 4 (VIP Lounge East Wing): Rich moody warm luxury ambiance + golden Zuppa Pedestal spotlight!
    this.vipLuxuryLight = new THREE.PointLight(0xffa63b, 4.5, 22, 1.5);
    this.vipLuxuryLight.position.set(20.2, 4.8, -2.5);
    this.vipLuxuryLight.castShadow = false;
    this.scene.add(this.vipLuxuryLight);

    this.vipZuppaSpot = new THREE.PointLight(0xffe06e, 6.8, 12.5, 1.4);
    this.vipZuppaSpot.position.set(21.8, 4.2, -11.5);
    this.vipZuppaSpot.castShadow = false;
    this.scene.add(this.vipZuppaSpot);

    // 3 Dynamic non-shadow Disco PointLights across Main Hall for "DANGDUT DISCO FEVER"!
    const discoCoords: Array<[number, number, number]> = [
      [-4.2, 4.6, -7.2],
      [4.2, 4.6, -1.5],
      [0.0, 4.6, 5.2],
    ];
    for (const [dx, dy, dz] of discoCoords) {
      const dl = new THREE.PointLight(0xff2fd6, 0, 22, 1.35);
      dl.position.set(dx, dy, dz);
      dl.castShadow = false;
      dl.visible = false;
      this.scene.add(dl);
      this.discoLights.push(dl);
    }

    // Crisp 3D SpotLight Flashlight attached to camera for Staff WO during "MATI LAMPU TOTAL"!
    this.woFlashlight = new THREE.SpotLight(0xfff6dc, 8.2, 24, Math.PI / 5.4, 0.42, 1.3);
    this.woFlashlight.position.set(0.14, -0.08, 0.05);
    this.woFlashlight.castShadow = false;
    this.woFlashlightTarget = new THREE.Object3D();
    this.woFlashlightTarget.position.set(0, -0.14, -10.0);
    this.camera.add(this.woFlashlight, this.woFlashlightTarget);
    this.woFlashlight.target = this.woFlashlightTarget;
    this.woFlashlight.visible = false;

    // Build enclosed golden-hour 4-Zone Map Kondangan
    const builder = new MapBuilder();
    this.builtMap = builder.build(mapConfig, this.collision);
    this.scene.add(this.builtMap.root);

    // Spawn smiling Bride & Groom Chibi Couple waving joyfully atop the North Pelaminan stage!
    this.weddingCouple = createWeddingCouple();
    // FBX couple sits on the Pelaminan loveseat (seat top 0.99m); procedural couple stands on the dais
    if (this.weddingCouple.seatedOnSofa) {
      this.weddingCouple.root.position.set(0, 0.55, -16.6);
    } else {
      this.weddingCouple.root.position.set(0, 0.44, -16.3);
    }
    this.scene.add(this.weddingCouple.root);

    // Auto-bake 0.5m Grid A* Walkability Map inflated by +0.45m character radius margin!
    this.pathfinder.bake(
      this.collision.getWorldBounds(),
      this.collision.getBoxes(),
      0.5,
      0.45,
    );

    this.applyGraphicsQuality(i18nStore.getGraphicsQuality());

    const receptionProp = mapConfig.props.find((p) => p.type === 'reception_gift_box');
    if (receptionProp) {
      this.receptionPos.set(
        receptionProp.position.x,
        receptionProp.position.y,
        receptionProp.position.z,
      );
    }
    if (mapConfig.furniture?.blowerFans) {
      for (const b of mapConfig.furniture.blowerFans) {
        this.blowerPositions.push({ x: b.x, y: 0, z: b.z });
      }
    }

    // Spawn Player Budi
    const playerSpawn = mapConfig.spawns.find((s) => s.role === 'player');
    const spPos = playerSpawn?.position ?? { x: 0, y: 0, z: 10.2 };
    this.spawnPoint.set(spPos.x, 0, spPos.z);
    this.spawnRotY = playerSpawn?.rotationY ?? Math.PI;
    this.playerPos.copy(this.spawnPoint);
    this.playerRotY = this.spawnRotY;

    this.playerRig = createCharacter('player', { displayName: 'Budi' });
    // Place Budi nervously near the West Buffet for the live Eye-Level Main Menu showcase!
    this.positionBudiForMenuShowcase();
    this.scene.add(this.playerRig.root);
    this.playerAnimator = new CharacterAnimator(this.playerRig, 'fan');

    this.stateSync.upsertEntity({
      id: this.playerId,
      role: 'player',
      displayName: 'Budi',
      position: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
      rotationY: this.playerRotY,
      velocity: { x: 0, y: 0, z: 0 },
      animation: 'idle',
      emote: 'none',
      heldItem: 'none',
      suspicion: 0,
      stamina: 100,
      isDisguised: false,
      updatedAt: performance.now(),
    });

    // Initialize Systems
    this.vfx = new VFXManager(this.scene);
    this.registerHeroPickupSparkles();

    this.emotes = new EmoteSystem(this.scene);

    this.ai = new AISystem(this.scene, this.collision, this.pathfinder, this.emotes, (res) => {
      const tr = i18nStore.t();
      this.suspicion.addInstant(res.suspicionDelta);

      if (res.suspicionDelta < 0) {
        this.sound.playBuffPositive();
        this.vfx.spawnComicPopup(tr.comicCalm(res.suspicionDelta), 'good', this.playerPos);
      } else if (res.suspicionDelta > 0) {
        this.sound.playBuffPenalty();
        this.recentEmoteBlunderTimer = 3.5;
        this.cameraController.triggerShake(0.18, 0.28);
        this.vfx.spawnComicPopup(tr.comicCuriga(res.suspicionDelta), 'alert', this.playerPos);
      } else {
        this.sound.playUiClick();
      }

      const prefix =
        res.outcome === 'smooth'
          ? tr.qteToastSmooth
          : res.outcome === 'neutral'
            ? tr.qteToastNeutral
            : res.timedOut
              ? tr.qteToastTimeout
              : tr.qteToastBlunder;
      this.showToast(`${prefix} "${res.ibuReply}"`);
    });

    this.gameState = new GameStateManager({
      onReplay: () => {
        this.sound.playUiClick();
        this.startPlayableRun();
      },
      onRetryCheckpoint: (act) => {
        this.sound.playUiClick();
        this.retryFromActCheckpoint(act);
      },
      onSecondChance: () => {
        this.sound.playBuffPositive();
        this.handleSecondChance();
      },
      onBackToMenu: () => {
        this.sound.playUiClick();
        this.returnToMainMenu();
      },
    });

    // Live Wedding MC Director Chaos Events (Acts 2-4)
    this.eventDirector = new WeddingEventDirector(this.scene, this.sound, {
      onSpotlightOutcome: (outcome) => {
        const tr = i18nStore.t();
        if (outcome === 'win') {
          this.suspicion.addInstant(-10);
          this.vfx.spawnComicPopup(tr.comicCalm(-10), 'good', this.playerPos);
          this.showToast(tr.spotlightWin);
        } else {
          this.suspicion.addInstant(20);
          this.cameraController.triggerShake(0.2, 0.3);
          this.vfx.spawnComicPopup(tr.comicCuriga(20), 'alert', this.playerPos);
          this.showToast(tr.spotlightFail);
        }
      },
    });

    this.buildDynamicCampaignVisuals();

    // Spawn Lively Wedding Crowd (9 seated on chairs + chatting pair + A* roaming)
    this.spawnAmbientGuests();
    this.initNeighborsPool();

    // Unified Desktop + 2-Thumb Mobile Controls
    this.input = new InputManager(this.renderer.domElement, {
      onInteract: () => this.handleInteractTap(),
      onEmote: (id) => this.handleEmote(id),
      onToggleCamera: () => this.toggleCameraMode(),
      onToggleMimic: () => this.handleToggleMimic(),
      onDetectiveScan: () => this.handleWoDetectiveScan(),
      onTogglePocket: () => this.handleTogglePocketLoot(),
      onFakeNoise: () => this.handleFakeNoiseLure(),
      onQuickChat: (idx) => this.handleQuickChat(idx),
    });
    this.input.setCameraModeLabel(this.cameraController.getMode());

    // Mount Gameplay HUD (hidden while Main Menu is open)
    this.mountGameHud();
    this.setGameplayHudVisible(false);
    this.input.setVisible(false);

    // Phase 7: Initialize Supabase Realtime Sync, Lobby UI & Asymmetric Match Controller
    this.mpSync = new SupabaseStateSync();
    this.mpLobby = new MultiplayerLobby(this.sound, this.mpSync, {
      onStartOnlineMatch: (packet) => this.startMultiplayerOnlineRound(packet),
      onStartOfflinePractice: (role, dur, nick) =>
        this.startMultiplayerOfflinePractice(role, dur, nick),
      onLeaveToMainMenu: () => this.returnToMainMenu(),
      onBackToLobbyAfterMatch: () => this.handleReturnToMpLobby(),
    });

    this.mpController = new MultiplayerMatchController(
      this.scene,
      this.collision,
      this.pathfinder,
      this.emotes,
      this.vfx,
      this.sound,
      this.mpSync,
      this.builtMap.posSatpam,
      {
        onToast: (msg, tone) => this.showToast(msg, tone),
        onCameraShake: (intensity, dur) => this.cameraController.triggerShake(intensity, dur),
        onCatchImpact: (duration) => {
          this.mpHitStopTimer = Math.max(this.mpHitStopTimer, duration);
          this.cameraController.triggerPunchZoom(-10, duration + 0.06);
        },
        onLocalKnockback: (dirX, dirZ, dist) => {
          const pushed = this.collision.resolveCircle(
            this.playerPos.x + dirX * dist,
            this.playerPos.z + dirZ * dist,
            0.38,
            this.colScratch,
          );
          this.playerPos.x = pushed.x;
          this.playerPos.z = pushed.z;
          this.playerVelX = dirX * 4.5;
          this.playerVelZ = dirZ * 4.5;
        },
        onBlackoutStateChange: (active) => this.applyBlackoutAtmosphere(active),
        onRemixStateChange: (active) => {
          this.sound.setRemixMode(active);
          if (!active) this.resetDiscoLighting();
        },
        onMatchEnded: (packet, isOfflinePractice) =>
          this.handleMpMatchEnded(packet, isOfflinePractice),
        onLocalTeleport: (x, z, rotY) => {
          this.playerPos.set(x, 0, z);
          this.playerRotY = rotY;
          this.playerVelX = 0;
          this.playerVelZ = 0;
          this.cameraController.snapTo(this.playerPos, rotY);
        },
      },
    );

    this.mpSync.setCallbacks({
      onPresenceChange: (players, isHost, dur) => {
        this.mpLobby.handlePresenceUpdate(players, isHost, dur);
        this.mpController.handlePresenceRosterUpdate(players);
      },
      onConnectionStatus: (status, msg) => this.mpLobby.handleConnectionStatus(status, msg),
      onMatchStart: (packet) => {
        this.mpLobby.hide();
        this.mainMenu.hide();
        this.startMultiplayerOnlineRound(packet);
      },
      onRemotePlayerPacket: (player) => this.mpController.handleRemotePlayerPacket(player),
      onNpcSnapshot: (snap) => this.mpController.handleHostNpcSnapshot(snap),
      onObjectiveAction: (pkt) => this.mpController.handleIncomingObjective(pkt),
      onChaosEvent: (pkt) => this.mpController.handleIncomingChaosEvent(pkt),
      onQuickChat: (pkt) => this.mpController.handleIncomingQuickChat(pkt),
      onDetectiveScan: (pkt) => this.mpController.handleIncomingDetectiveScan(pkt),
      onWhistleAction: (pkt) => this.mpController.handleIncomingWhistle(pkt),
      onRescueAction: (pkt) => this.mpController.handleIncomingRescue(pkt),
      onEscapeAction: (pkt) => this.mpController.handleIncomingEscape(pkt),
      onEmoteAction: (pkt) => this.mpController.handleIncomingEmote(pkt),
      onJailAction: (pkt) => this.mpController.handleIncomingJailAction(pkt),
      onLockpickNoisePing: (pkt) => this.mpController.handleIncomingLockpickNoisePing(pkt),
      onBlind: (pkt) => this.mpController.handleIncomingBlind(pkt),
      onFakeNoisePing: (pkt) => this.mpController.handleIncomingFakeNoisePing(pkt),
      onMatchEnd: (pkt) => this.mpController.handleIncomingMatchEnd(pkt),
      onReturnToLobby: () => this.handleReturnToMpLobby(),
    });

    // Mount Cinematic Mobile Main Menu Overlay + 4-Panel Comic Prologue!
    this.prologue = new PrologueOverlay(this.sound);
    this.mainMenu = new MainMenuOverlay(this.sound, {
      onStartKondangan: () => {
        this.prologue.start(() => this.startPlayableRun());
      },
      onOpenMultiplayer: () => {
        this.mpLobby.open();
      },
      onToggleQuality: (q) => this.applyGraphicsQuality(q),
    });

    // Auto-fill & open Multiplayer Lobby when opened via Invite Link (?room=KOND)
    const inviteRoom = sanitizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
    if (inviteRoom.length === 4) {
      this.mainMenu.hide();
      this.mpLobby.open(inviteRoom);
    }

    this.unsubI18n = i18nStore.subscribe(() => {
      this.refreshHudStaticLabels();
      this.refreshMissionHud();
    });

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    window.addEventListener('keydown', this.handleLockpickKeyDown);
    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  }

  private positionBudiForMenuShowcase(): void {
    // Stage Budi nervously peeking near the West Buffet so the unobstructed Main Menu camera
    // cleanly frames Pelaminan + seated/strolling guests + Budi with ZERO pillars blocking!
    this.playerPos.set(-7.6, 0, -2.0);
    this.playerRotY = 1.95;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerRig.setBodyVisible(true);
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    const isHigh = quality === 'high';
    const maxDpr = isHigh ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
    this.renderer.shadowMap.enabled = isHigh;
    this.sunLight.castShadow = isHigh;
    this.renderer.shadowMap.needsUpdate = true;
    this.refreshHudStaticLabels();
  }

  private toggleCameraMode(): void {
    if (!this.gameState.isPlaying() && !this.mpModeActive) return;
    this.sound.playUiClick();
    const next = this.cameraController.toggleMode();
    if (this.mpModeActive) {
      this.mpController.setLocalBodyVisible(next === 'tps');
    } else {
      this.playerRig.setBodyVisible(next === 'tps');
    }
    this.input.setCameraModeLabel(next);
    if (this.crosshairEl) {
      this.crosshairEl.style.display = next === 'fps' ? 'block' : 'none';
    }
    this.refreshHudStaticLabels();
  }

  private registerHeroPickupSparkles(): void {
    for (const p of this.builtMap.pickups) {
      if (p.config.itemType === 'zuppa_soup') {
        this.vfx.registerSparkle(
          p.config.id,
          new THREE.Vector3(p.config.position.x, p.config.position.y, p.config.position.z),
          0xffd152,
        );
      } else if (p.config.itemType === 'name_tag') {
        this.vfx.registerSparkle(
          p.config.id,
          new THREE.Vector3(p.config.position.x, p.config.position.y, p.config.position.z),
          0x63d0ff,
        );
      }
    }
  }

  private spawnAmbientGuests(): void {
    const guestSpawns = this.mapConfig.spawns.filter((s) => s.role === 'guest_npc');

    guestSpawns.forEach((sp, idx) => {
      const rig = createCharacter('guest_npc', {
        variantIndex: sp.variantIndex ?? idx % 3,
        displayName: sp.isKruKatering ? `Kru Katering #${idx + 1}` : `Tamu #${idx + 1}`,
        isKruKatering: sp.isKruKatering,
      });
      rig.root.position.set(sp.position.x, sp.position.y, sp.position.z);
      rig.root.rotation.y = sp.rotationY;
      this.scene.add(rig.root);

      // Give Kru Katering NPCs a catering tray prop as they restock between Kitchen & Buffet!
      if (sp.isKruKatering) {
        const tray = createProp('food_plate');
        tray.scale.setScalar(0.48);
        tray.position.set(0.02, -0.02, 0.08);
        rig.heldItemSocket.add(tray);
      }

      const initialAnim = sp.initialAnimation ?? 'idle';
      const animator = new CharacterAnimator(rig, initialAnim, idx * 0.73);
      const isSeated = Boolean(sp.seated);
      if (isSeated) {
        animator.setSeated(true);
      }

      const baseSpeed = sp.isKruKatering ? 1.82 : 1.44;
      const speedVar = ((idx % 5) - 2) * 0.09;

      this.ambientNpcs.push({
        id: sp.id,
        rig,
        animator,
        navigator: new NpcNavigator(),
        waypoints: sp.patrolWaypoints ? sp.patrolWaypoints.map((w) => ({ ...w })) : [],
        currentWaypoint: sp.patrolWaypoints && sp.patrolWaypoints.length > 1 ? 1 : 0,
        waitTimer: sp.patrolWaypoints ? 0 : 2.5 + (idx % 4),
        idleAnim:
          initialAnim === 'walk'
            ? AMBIENT_IDLE_POOL[idx % AMBIENT_IDLE_POOL.length]
            : initialAnim,
        moveSpeed: Math.max(1.25, baseSpeed + speedVar),
        seated: isSeated,
        baseRotY: sp.rotationY,
      });
    });
  }

  private initNeighborsPool(): void {
    this.neighborsPool.length = 0;
    this.neighborsPool.push({ id: this.playerId, x: this.playerPos.x, z: this.playerPos.z });
    for (const a of this.ai.getAgentPositions()) {
      this.neighborsPool.push({ id: a.id, x: a.pos.x, z: a.pos.z });
    }
    for (const g of this.ambientNpcs) {
      if (!g.seated) {
        this.neighborsPool.push({
          id: g.id,
          x: g.rig.root.position.x,
          z: g.rig.root.position.z,
        });
      }
    }
  }

  private syncNeighborsPool(): void {
    let idx = 0;
    // Exclude carried/jailed Budi from Boids separation so the carrying WO never repels off its own shoulder!
    if (this.soloPrisonerStatus === 'FREE') {
      this.neighborsPool[idx].x = this.playerPos.x;
      this.neighborsPool[idx].z = this.playerPos.z;
    } else {
      this.neighborsPool[idx].x = 9999;
      this.neighborsPool[idx].z = 9999;
    }
    idx++;

    const aiAgents = this.ai.getAgentPositions();
    for (let i = 0; i < aiAgents.length; i++) {
      this.neighborsPool[idx].x = aiAgents[i].pos.x;
      this.neighborsPool[idx].z = aiAgents[i].pos.z;
      idx++;
    }

    for (let i = 0; i < this.ambientNpcs.length; i++) {
      const g = this.ambientNpcs[i];
      if (!g.seated) {
        this.neighborsPool[idx].x = g.rig.root.position.x;
        this.neighborsPool[idx].z = g.rig.root.position.z;
        idx++;
      }
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unsubI18n();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    window.removeEventListener('keydown', this.handleLockpickKeyDown);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    void this.mpSync.disconnect();
    this.mpController.dispose();
    this.mpLobby.dispose();
    this.input.dispose();
    this.ai.dispose();
    this.gameState.dispose();
    this.eventDirector.dispose();
    this.mainMenu.dispose();
    this.prologue.dispose();
    this.vfx.dispose();
    this.sound.dispose();
    this.emotes.reset();
    this.hidePeekOverlayEl?.remove();
    this.clueBannerEl?.remove();
    this.storyBannerEl?.remove();
    this.guestbookOverlayEl?.remove();
    this.holdRingShellEl?.remove();
    this.merontaOverlayEl?.remove();
    this.lockpickOverlayEl?.remove();
    this.woBeaconEl?.remove();
    this.blindOverlay?.dispose();
    this.blindOverlay = null;
    if (this.hudRoot && this.hudRoot.parentElement) {
      this.hudRoot.parentElement.removeChild(this.hudRoot);
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private startPlayableRun(): void {
    this.sound.unlock();
    this.missions.reset();
    this.suspicion.reset();
    this.disguise.reset();
    applyDisguiseToRig(this.playerRig, 'batik_tamu');
    this.soloSeatedChair = null;
    this.soloSitCaughtMidChase = false;
    this.playerAnimator.setSeated(false);
    this.crowdBlendTimer = 0;
    this.npcBumpCount = 0;
    this.npcBumpCooldown = 0;
    this.woSuitHoldProgress = 0;
    if (this.souvenirBoxMesh) this.souvenirBoxMesh.visible = true;
    this.emotes.reset();
    this.ai.reset();
    this.eventDirector.reset();
    this.vfx.resetAllSparkles();
    this.gameState.startNewRun();

    this.playerPos.copy(this.spawnPoint);
    this.playerRotY = this.spawnRotY;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerAnimator.setState('idle');
    this.caughtFocusPos = null;
    this.prevDetectingWo = false;
    this.recentEmoteBlunderTimer = 0;
    this.lastPlayerSprinting = false;
    this.activeHidingSpot = null;
    this.hideCaught = false;
    this.hidePeekYawOffset = 0;
    this.blackoutTimer = 0;
    this.fuseCooldown = 0;
    this.organRemixTimer = 0;
    this.organRemixCooldown = 0;
    this.sound.setRemixMode(false);
    this.guestbookCleared = false;
    this.gateWarningTriggered = false;
    this.guestbookModalOpen = false;
    this.guestbookOverlayEl?.classList.remove('open');
    this.holdTargetPickup = null;
    this.holdProgress = 0;
    this.holdRustleAccum = 0;
    this.activeNoisePos = null;
    this.buffetInteractCooldown = 0;
    this.holdRingShellEl?.classList.remove('open');
    this.resetCarryAndJailUiState();
    this.soloPrisonerStatus = 'FREE';
    this.soloTimesJailed = 0;
    this.soloStrugglePct = 0;
    this.soloSpeedBoostTimer = 0;
    this.soloGrabImmunityTimer = 0;
    this.soloCarrierWoId = null;
    this.soloGateAutoCloseTimer = 0;
    this.soloGateBangCooldown = 0;
    this.builtMap.posSatpam?.setGateOpen(false);
    this.builtMap.posSatpam?.setDropOffVisible(false);
    this.builtMap.posSatpam?.setRescueHighlight(false);
    if (this.lockdownBarrierMesh) this.lockdownBarrierMesh.visible = false;
    if (this.viralSpotlightMesh) this.viralSpotlightMesh.visible = false;
    this.prevPlayerZ = this.spawnPoint.z;
    this.lastPlayerInWoCone = false;
    this.discoveredClues.clear();
    this.applyBlackoutAtmosphere(false);
    this.hidePeekOverlayEl?.classList.remove('open');
    this.clueBannerEl?.classList.remove('open');
    this.clueBannerTimer = 0;

    if (this.equippedMesh) {
      this.playerRig.heldItemSocket.remove(this.equippedMesh);
      this.equippedMesh = null;
    }
    this.equippedItemType = 'none';
    const badge = this.playerRig.torso.getObjectByName('budi_disguise_badge');
    if (badge) {
      this.playerRig.torso.remove(badge);
    }

    for (let i = 0; i < this.builtMap.pickups.length; i++) {
      const p = this.builtMap.pickups[i];
      p.collected = false;
      p.mesh.visible = true;
      p.halo.visible = true;
    }

    for (let i = 0; i < this.ambientNpcs.length; i++) {
      this.ambientNpcs[i].navigator.reset();
    }

    this.missionWidgetEl?.classList.remove('expanded');
    this.mainMenu.hide();
    this.setGameplayHudVisible(true);
    this.input.setVisible(true);
    this.input.setEnabled(true);

    const isFps = this.cameraController.getMode() === 'fps';
    this.playerRig.setBodyVisible(!isFps);
    this.input.setCameraModeLabel(this.cameraController.getMode());
    if (this.crosshairEl) {
      this.crosshairEl.style.display = isFps ? 'block' : 'none';
    }
    this.cameraController.snapTo(this.playerPos, this.spawnRotY);

    this.refreshHudStaticLabels();
    this.refreshMissionHud();
    this.showActBanner(1);
    this.showToast(i18nStore.t().toastStart);
  }

  /**
   * Act Checkpoint System: Restores player smoothly to the beginning of the current Act
   * (Act 2, 3, or 4) without forcing a full replay from zero!
   */
  private retryFromActCheckpoint(act: CampaignAct): void {
    if (act <= 1) {
      this.startPlayableRun();
      return;
    }

    this.sound.unlock();
    this.missions.restoreActCheckpoint(act);
    this.suspicion.reset();
    this.suspicion.setValue(act === 4 ? 25 : 15);
    this.emotes.reset();
    this.ai.reset();
    this.eventDirector.reset();
    this.vfx.resetAllSparkles();
    this.gameState.resumeFromCheckpoint();

    // Clear active states
    this.caughtFocusPos = null;
    this.prevDetectingWo = false;
    this.recentEmoteBlunderTimer = 0;
    this.lastPlayerSprinting = false;
    this.activeHidingSpot = null;
    this.hideCaught = false;
    this.hidePeekYawOffset = 0;
    this.blackoutTimer = 0;
    this.fuseCooldown = 0;
    this.organRemixTimer = 0;
    this.organRemixCooldown = 0;
    this.sound.setRemixMode(false);
    this.guestbookCleared = true;
    this.gateWarningTriggered = true;
    this.guestbookModalOpen = false;
    this.guestbookOverlayEl?.classList.remove('open');
    this.holdTargetPickup = null;
    this.holdProgress = 0;
    this.activeNoisePos = null;
    this.holdRingShellEl?.classList.remove('open');
    this.resetCarryAndJailUiState();
    this.soloPrisonerStatus = 'FREE';
    this.soloTimesJailed = 0;
    this.soloStrugglePct = 0;
    this.soloSpeedBoostTimer = 0;
    this.soloGrabImmunityTimer = 0;
    this.soloCarrierWoId = null;
    this.builtMap.posSatpam?.setGateOpen(false);
    this.applyBlackoutAtmosphere(false);
    this.hidePeekOverlayEl?.classList.remove('open');
    this.clueBannerEl?.classList.remove('open');
    if (this.viralSpotlightMesh) this.viralSpotlightMesh.visible = false;

    // Reset equipped prop & badge, then re-equip items owned at this Act checkpoint
    if (this.equippedMesh) {
      this.playerRig.heldItemSocket.remove(this.equippedMesh);
      this.equippedMesh = null;
    }
    this.equippedItemType = 'none';
    const oldBadge = this.playerRig.torso.getObjectByName('budi_disguise_badge');
    if (oldBadge) this.playerRig.torso.remove(oldBadge);

    for (let i = 0; i < this.builtMap.pickups.length; i++) {
      const p = this.builtMap.pickups[i];
      const shouldBeCollected =
        (act >= 3 && (p.config.id === 'pickup_kresek_loot' || p.config.id === 'pickup_nametag_panitia')) ||
        (act >= 4 && p.config.id === 'pickup_zuppa_vip_1');
      p.collected = shouldBeCollected;
      p.mesh.visible = !shouldBeCollected;
      p.halo.visible = !shouldBeCollected;
      this.vfx.setSparkleActive(p.config.id, !shouldBeCollected);
    }

    if (act >= 3) {
      this.attachDisguiseBadgeToChest();
      this.ai.activateDikaWildcard();
    }
    if (act >= 4) {
      this.equipHandheldProp('zuppa_soup');
    }
    if (this.lockdownBarrierMesh) {
      this.lockdownBarrierMesh.visible = this.missions.isLockdownActive();
    }

    // Spawn Budi at a safe strategic spot for the restored Act!
    if (act === 2) {
      this.playerPos.set(0, 0, 7.6);
      this.playerRotY = Math.PI;
    } else if (act === 3) {
      this.playerPos.set(7.8, 0, -3.6);
      this.playerRotY = Math.PI / 2;
    } else {
      this.playerPos.set(9.2, 0, -3.6);
      this.playerRotY = -Math.PI / 2;
    }
    this.prevPlayerZ = this.playerPos.z;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerAnimator.setState('idle');

    const isFps = this.cameraController.getMode() === 'fps';
    this.playerRig.setBodyVisible(!isFps);
    this.cameraController.snapTo(this.playerPos, this.playerRotY);
    this.setGameplayHudVisible(true);
    this.input.setVisible(true);
    this.input.setEnabled(true);

    this.refreshHudStaticLabels();
    this.refreshMissionHud();
    this.showActBanner(act);
    this.showToast(i18nStore.t().toastCheckpointLoaded(act));
  }

  private buildDynamicCampaignVisuals(): void {
    // 1. Act 4 Red Lockdown Barrier sealing the Front Gate (x: -2.8..2.8, z: 10.5)
    const barrier = new THREE.Group();
    barrier.position.set(0, 0, 10.5);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff2f2f,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wallPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.5), beamMat);
    wallPlane.position.y = 1.25;
    barrier.add(wallPlane);

    const barMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a });
    for (const by of [0.65, 1.35, 2.05]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.1, 0.12), barMat);
      bar.position.y = by;
      barrier.add(bar);
    }

    barrier.visible = false;
    this.scene.add(barrier);
    this.lockdownBarrierMesh = barrier;

    // 2. Dramatic Golden Spotlight cone at Pelaminan for Ending 3 ("Ikhlasin Mantan — Viral")
    const vGeo = new THREE.CylinderGeometry(0.55, 2.9, 6.4, 22, 1, true);
    const vMat = new THREE.MeshBasicMaterial({
      color: 0xffe478,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const vCone = new THREE.Mesh(vGeo, vMat);
    vCone.position.set(0, 3.2, -13.6);
    vCone.visible = false;
    this.scene.add(vCone);
    this.viralSpotlightMesh = vCone;

    // 3. Glowing Clothes Rack in Zone 3 Dapur Katering (Outfit 2: kru_katering White Apron + Chef Cap!)
    const rack = new THREE.Group();
    rack.position.copy(this.kruRackPos);
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd2db, roughness: 0.28, metalness: 0.72 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xfdfbf6, roughness: 0.48 });
    for (const sx of [-0.52, 0.52]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.55, 10), metalMat);
      post.position.set(sx, 0.78, 0);
      rack.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.52), metalMat);
      foot.position.set(sx, 0.025, 0);
      rack.add(foot);
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.12, 10), metalMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 1.52, 0);
    rack.add(topBar);
    // Hanging white catering aprons
    for (const ax of [-0.22, 0.22]) {
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.06), apronMat);
      cloth.position.set(ax, 1.06, 0);
      rack.add(cloth);
    }
    const rackRingGeo = new THREE.RingGeometry(0.62, 0.78, 28);
    rackRingGeo.rotateX(-Math.PI / 2);
    const rackRing = new THREE.Mesh(
      rackRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffd65a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    rackRing.position.y = 0.04;
    rack.add(rackRing);
    this.scene.add(rack);

    // 4. Glowing Locker Swap Ring in Zone 3 WO Locker (Outfit 3: staff_wo Black Blazer + Sunglasses, 2.5s hold!)
    const lockerRingGeo = new THREE.RingGeometry(0.55, 0.72, 28);
    lockerRingGeo.rotateX(-Math.PI / 2);
    const lockerRing = new THREE.Mesh(
      lockerRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x74ceff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    lockerRing.position.set(this.woLockerSwapPos.x, 0.04, this.woLockerSwapPos.z);
    this.scene.add(lockerRing);

    // 5. Shiny Kotak Souvenir VIP near Reception Desk (Bonus 4 Side Quest!)
    const souv = new THREE.Group();
    souv.position.set(this.souvenirBoxPos.x, 0.02, this.souvenirBoxPos.z);
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.32, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xffd152, roughness: 0.24, metalness: 0.55 }),
    );
    boxMesh.position.y = 0.16;
    souv.add(boxMesh);
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xe63c35, roughness: 0.38 });
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.07), ribbonMat);
    ribA.position.y = 0.16;
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.38), ribbonMat);
    ribB.position.y = 0.16;
    souv.add(ribA, ribB);
    const souvRingGeo = new THREE.RingGeometry(0.34, 0.46, 24);
    souvRingGeo.rotateX(-Math.PI / 2);
    const souvRing = new THREE.Mesh(
      souvRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffe26a,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    souvRing.position.y = 0.02;
    souv.add(souvRing);
    this.scene.add(souv);
    this.souvenirBoxMesh = souv;
  }

  private returnToMainMenu(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.exitMultiplayerMode(true);
    this.mpLobby.hide();
    this.mpLobby.hideResult();
    this.gameState.enterMenu();
    this.missions.reset();
    this.suspicion.reset();
    this.disguise.reset();
    applyDisguiseToRig(this.playerRig, 'batik_tamu');
    this.soloSeatedChair = null;
    this.soloSitCaughtMidChase = false;
    this.playerAnimator.setSeated(false);
    this.crowdBlendTimer = 0;
    this.npcBumpCount = 0;
    this.npcBumpCooldown = 0;
    this.woSuitHoldProgress = 0;
    if (this.souvenirBoxMesh) this.souvenirBoxMesh.visible = true;
    this.emotes.reset();
    this.ai.reset();
    this.eventDirector.reset();
    this.vfx.resetAllSparkles();
    this.activeHidingSpot = null;
    this.hideCaught = false;
    this.blackoutTimer = 0;
    this.fuseCooldown = 0;
    this.organRemixTimer = 0;
    this.organRemixCooldown = 0;
    this.sound.setRemixMode(false);
    this.guestbookModalOpen = false;
    this.guestbookOverlayEl?.classList.remove('open');
    this.holdTargetPickup = null;
    this.holdProgress = 0;
    this.holdRingShellEl?.classList.remove('open');
    this.resetCarryAndJailUiState();
    this.soloPrisonerStatus = 'FREE';
    this.soloTimesJailed = 0;
    this.soloStrugglePct = 0;
    this.soloSpeedBoostTimer = 0;
    this.soloGrabImmunityTimer = 0;
    this.soloCarrierWoId = null;
    this.builtMap.posSatpam?.setGateOpen(false);
    this.builtMap.posSatpam?.setDropOffVisible(false);
    this.builtMap.posSatpam?.setRescueHighlight(false);
    this.storyBannerEl?.classList.remove('open');
    if (this.lockdownBarrierMesh) this.lockdownBarrierMesh.visible = false;
    if (this.viralSpotlightMesh) this.viralSpotlightMesh.visible = false;
    this.applyBlackoutAtmosphere(false);
    this.hidePeekOverlayEl?.classList.remove('open');
    this.clueBannerEl?.classList.remove('open');
    this.positionBudiForMenuShowcase();
    this.viewModel.root.visible = false;
    this.setGameplayHudVisible(false);
    this.input.setVisible(false);
    this.mainMenu.show();
  }

  private handleSecondChance(): void {
    const tr = i18nStore.t();
    this.soloPrisonerStatus = 'FREE';
    this.soloTimesJailed = 1;
    this.soloStrugglePct = 0;
    this.soloCarrierWoId = null;
    this.soloGrabImmunityTimer = 3.0;
    this.soloSpeedBoostTimer = 2.0;
    this.resetCarryAndJailUiState();
    const rel = this.builtMap.posSatpam?.config.releasePosition ?? POS_SATPAM_RELEASE_POS;
    this.playerPos.set(rel.x, 0, rel.z);
    this.playerRig.root.position.copy(this.playerPos);
    this.builtMap.posSatpam?.setGateOpen(true);
    this.soloGateAutoCloseTimer = 4.5;
    this.suspicion.setValue(35);
    this.ai.pushEnemiesBackFromPlayer(this.playerPos);
    this.caughtFocusPos = null;
    this.gameState.resumeFromSecondChance();
    const isFps = this.cameraController.getMode() === 'fps';
    this.playerRig.setBodyVisible(!isFps);
    this.cameraController.snapTo(this.playerPos, this.playerRotY);
    this.emotes.spawnBubble(tr.bubbleSecondChance, 'good', this.playerRig.root, 2.6);
    this.vfx.spawnComicPopup(tr.comicCalm(-65), 'good', this.playerPos);
    this.showToast(tr.toastSecondChance);
  }

  private setGameplayHudVisible(visible: boolean): void {
    if (this.hudRoot) {
      this.hudRoot.style.display = visible ? 'block' : 'none';
    }
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.recentEmoteBlunderTimer > 0) {
      this.recentEmoteBlunderTimer = Math.max(0, this.recentEmoteBlunderTimer - dt);
    }

    if (this.mpModeActive) {
      this.updateMultiplayerFrame(dt);
      return;
    }

    const phase = this.gameState.getPhase();
    const isMenu = phase === 'menu' || this.prologue.isActive();
    const isQte = this.ai.isQteActive() || this.guestbookModalOpen;
    const isPlaying = phase === 'playing' && !this.prologue.isActive();
    const worldDt = isQte ? dt * 0.1 : dt;

    // Tick Fuse Box Blackout, Organ Tunggal Koplo Remix, Story Banner & Clue timers
    if (isPlaying) {
      if (this.fuseCooldown > 0) {
        this.fuseCooldown = Math.max(0, this.fuseCooldown - worldDt);
      }
      if (this.blackoutTimer > 0) {
        this.blackoutTimer = Math.max(0, this.blackoutTimer - worldDt);
        // Subtle emergency string-light flicker during Blackout!
        const flicker = Math.sin(this.elapsed * 26.0) > 0.72 ? 0.55 : 0.16;
        this.hallGlow.intensity = flicker;
        if (this.blackoutTimer === 0) {
          this.applyBlackoutAtmosphere(false);
          this.sound.playPowerRestore();
          this.showToast(i18nStore.t().toastBlackoutEnd);
        }
      }
      if (this.organRemixCooldown > 0) {
        this.organRemixCooldown = Math.max(0, this.organRemixCooldown - worldDt);
      }
      if (this.buffetInteractCooldown > 0) {
        this.buffetInteractCooldown = Math.max(0, this.buffetInteractCooldown - worldDt);
      }
      if (this.soloSpeedBoostTimer > 0) {
        this.soloSpeedBoostTimer = Math.max(0, this.soloSpeedBoostTimer - worldDt);
      }
      if (this.soloGrabImmunityTimer > 0) {
        this.soloGrabImmunityTimer = Math.max(0, this.soloGrabImmunityTimer - worldDt);
      }
      if (this.soloGateBangCooldown > 0) {
        this.soloGateBangCooldown = Math.max(0, this.soloGateBangCooldown - worldDt);
      }
      if (this.soloGateAutoCloseTimer > 0) {
        this.soloGateAutoCloseTimer = Math.max(0, this.soloGateAutoCloseTimer - worldDt);
        if (this.soloGateAutoCloseTimer === 0) {
          this.builtMap.posSatpam?.setGateOpen(false);
        }
      }
      if (this.soloPrisonerStatus === 'CARRIED' && this.soloStrugglePct > 0) {
        this.soloStrugglePct = Math.max(0, this.soloStrugglePct - worldDt * 4.5);
      }
      if (this.lockpickActive) {
        this.updateLockpickRing(dt);
      }
      if (this.organRemixTimer > 0) {
        this.organRemixTimer = Math.max(0, this.organRemixTimer - worldDt);
        this.updateDiscoLighting(this.elapsed);
        if (this.organRemixTimer === 0) {
          this.sound.setRemixMode(false);
          this.resetDiscoLighting();
        }
      }
      if (this.clueBannerTimer > 0) {
        this.clueBannerTimer = Math.max(0, this.clueBannerTimer - dt);
        if (this.clueBannerTimer === 0) {
          this.clueBannerEl?.classList.remove('open');
        }
      }
      if (this.storyBannerTimer > 0) {
        this.storyBannerTimer = Math.max(0, this.storyBannerTimer - dt);
        if (this.storyBannerTimer === 0) {
          this.storyBannerEl?.classList.remove('open');
        }
      }
    }

    // Update Live Wedding MC Director Chaos Events (Acts 2-4)
    this.eventDirector.update(
      dt,
      this.elapsed,
      this.missions.getCurrentAct(),
      isPlaying,
      isQte,
      this.playerPos,
      this.activeHidingSpot !== null,
    );

    // Sync Act 4 Red Lockdown Gate Barrier visual
    if (this.lockdownBarrierMesh) {
      this.lockdownBarrierMesh.visible = this.missions.isLockdownActive();
    }

    this.input.setEnabled(isPlaying && !isQte && !this.lockpickActive);

    const look = this.input.consumeLookDelta();
    this.lastLookDeltaYaw = look.deltaYaw;
    this.lastLookDeltaPitch = look.deltaPitch;
    if (isPlaying && !isQte && (look.deltaYaw !== 0 || look.deltaPitch !== 0)) {
      if (this.activeHidingSpot) {
        this.hidePeekYawOffset = THREE.MathUtils.clamp(
          this.hidePeekYawOffset + look.deltaYaw,
          -0.78,
          0.78,
        );
      } else {
        this.cameraController.addLookDelta(look.deltaYaw, look.deltaPitch);
      }
    }

    this.stateSync.step(worldDt);
    this.gameState.update(dt, isQte);
    this.emotes.update(dt);
    this.weddingCouple.update(this.elapsed);

    this.syncNeighborsPool();

    const playerAlertBoost =
      isPlaying &&
      (this.lastPlayerSprinting ||
        this.missions.isCarryingZuppa() ||
        this.recentEmoteBlunderTimer > 0 ||
        this.suspicion.getValue() >= 60);

    // 1. Update Ambient Guest Crowd
    this.updateAmbientNpcs(worldDt, isPlaying, playerAlertBoost);

    // 2. Update Enemy AI (WO Staff + Ibu Kepo)
    const move = this.input.getMovement();
    // Update Tactile 3.0s Hold-to-Pack (Tupperware) / Scoop (Zuppa Soup Emas) Micro-Interaction!
    const isHoldingLootNow = this.updateHoldMicroInteraction(worldDt, isPlaying && !isQte, move);

    const isEatingNow =
      isPlaying &&
      !isQte &&
      !this.activeHidingSpot &&
      !isHoldingLootNow &&
      this.missions.canEatPlate() &&
      this.input.isInteractHeld() &&
      Math.hypot(move.moveX, move.moveZ) < 0.12;

    const aiOut = this.ai.update({
      dt,
      elapsed: this.elapsed,
      playerPos: this.playerPos,
      playerRotY: this.playerRotY,
      playerEyeHeight: this.soloSeatedChair ? 0.92 : 1.15,
      playerAlertBoost,
      woHighAlert: this.missions.isWoHighAlert(),
      suspicion: this.suspicion.getValue(),
      hasNameTag: this.missions.hasDisguiseTag(),
      disguiseId: this.disguise.getCurrent(),
      playerFakeCalling: this.emotes.isFakeCalling(),
      playerActivelyEating: isEatingNow,
      playerSeated: this.soloSeatedChair !== null,
      playerSitCaughtMidChase: this.soloSitCaughtMidChase,
      playerCrowdBlending: this.crowdBlendTimer > 0.05,
      playerHidden: this.activeHidingSpot !== null,
      hideCaught: this.hideCaught,
      isBlackoutActive: this.blackoutTimer > 0,
      organRemixActive: this.organRemixTimer > 0,
      mcBuffetInspection: this.eventDirector.isBuffetInspectionActive(),
      noisePos: this.activeNoisePos,
      isQteActive: isQte,
      isMatchEnded: !isPlaying,
      playerStatus: this.soloPrisonerStatus,
      playerGrabImmune: this.soloGrabImmunityTimer > 0.05,
      posSatpamDropOff: this.builtMap.posSatpam?.config.dropOffPosition,
      neighbors: this.neighborsPool,
    });
    this.lastPlayerInWoCone = aiOut.playerInWoVisionCone || aiOut.dikaSpottedPlayer;

    if (isPlaying && aiOut.starePenaltyTriggered) {
      this.suspicion.addInstant(12);
      this.sound.playBuffPenalty();
      this.cameraController.triggerShake(0.14, 0.22);
      this.vfx.spawnComicPopup('+12% CURIGA!', 'alert', this.playerPos);
      this.showToast('👀 Jangan melototin Staff WO terlalu dekat! (+12% Curiga)');
    }

    if (isPlaying && aiOut.playerInWoVisionCone && !this.prevDetectingWo && !isEatingNow) {
      this.sound.playAlert();
    }
    this.prevDetectingWo = aiOut.playerInWoVisionCone;

    if (aiOut.triggeredQte) {
      this.sound.playAlert();
    }

    // 3. Update Player Budi
    let isMovingNow = false;
    let isSprintingNow = false;

    if (isPlaying) {
      const res = this.updatePlayer(worldDt, isEatingNow, aiOut);
      isMovingNow = res.isMoving;
      isSprintingNow = res.isSprinting;
      this.lastPlayerSprinting = isSprintingNow;
    } else if (isMenu) {
      // Budi sweats nervously near the buffet, alternating nervous fanning & side-eye glances!
      const nervCycle = Math.floor(this.elapsed * 0.35) % 2 === 0;
      this.playerAnimator.setState(nervCycle ? 'fan' : 'idle');
      this.playerAnimator.setHeadLookTarget(Math.sin(this.elapsed * 1.4) * 0.65, -0.04, 0.85, 5.0);
      this.playerAnimator.update(dt);
    } else if (phase === 'caught_cinematic') {
      this.playerAnimator.setState('panic');
      this.playerAnimator.update(dt);
    } else if (phase === 'viral_cinematic') {
      this.playerAnimator.setState('pose');
      this.playerAnimator.update(dt * 0.45);
    } else {
      this.playerAnimator.setState(phase === 'lose' ? 'panic' : 'pose');
      this.playerAnimator.update(dt);
    }

    // 4. Procedural continuous sound
    this.sound.updateContinuous(
      dt,
      isPlaying && !isQte && isMovingNow,
      isSprintingNow,
      isEatingNow,
      isPlaying ? this.suspicion.getValue() : 0,
    );

    const isFpsGameplay = isPlaying && this.cameraController.getMode() === 'fps';

    // 5. Animate venue floor rings, pickups, & 3D VFX (show sweat drops on Budi during Menu too!)
    this.builtMap.update(worldDt, this.elapsed);
    this.vfx.update(
      dt,
      this.elapsed,
      this.playerPos,
      isMenu ? 72 : isPlaying ? this.suspicion.getValue() : 0,
      isPlaying && aiOut.playerInWoVisionCone && !isEatingNow ? aiOut.detectingWoPos : null,
      isFpsGameplay,
    );

    // 6. Camera & First-Person Hand Viewmodel Update
    if (isMenu) {
      // FIXED MAIN MENU CAMERA: Unobstructed lively framing inside open central Aula Utama!
      // Shows Pelaminan + waving Bride & Groom, seated & strolling guests, and nervous Budi peeking near Buffet — ZERO pillars blocking!
      if (this.camera.fov !== 56) {
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
      }
      const camX = -1.6 + Math.sin(this.elapsed * 0.22) * 1.35;
      const camZ = 4.6 + Math.cos(this.elapsed * 0.18) * 0.75;
      const camY = 2.38 + Math.sin(this.elapsed * 0.42) * 0.1;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(-1.4, 1.32, -9.8);
      this.sunLight.position.set(6, 16, 8);
      this.sunLight.target.position.set(-1.5, 0, -6);
      this.viewModel.root.visible = false;
    } else if (isPlaying && this.activeHidingSpot) {
      // FPS Peek-Through View from inside Portable Toilet / Ruang Ganti / Floral Screen!
      const spot = this.activeHidingSpot;
      const peekYaw = spot.rotationY + this.hidePeekYawOffset;
      const sinP = Math.sin(peekYaw);
      const cosP = Math.cos(peekYaw);
      const eyeX = spot.position.x + Math.sin(spot.rotationY) * 0.34;
      const eyeZ = spot.position.z + Math.cos(spot.rotationY) * 0.34;
      const eyeY = 1.24 + Math.sin(this.elapsed * 2.6) * 0.014;
      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(eyeX + sinP * 6.0, 1.18, eyeZ + cosP * 6.0);
      this.viewModel.root.visible = false;
      this.playerRig.setBodyVisible(false);
    } else if (phase === 'viral_cinematic') {
      // Dramatic slow-mo golden spotlight cutscene orbiting Budi saluting Rina & Sultan Kevin at Pelaminan!
      this.playerRig.setBodyVisible(true);
      this.viewModel.root.visible = false;
      const ang = Math.sin(this.elapsed * 0.65) * 0.55;
      this.camera.position.set(Math.sin(ang) * 4.4, 2.25, -13.4 + Math.cos(ang) * 4.4);
      this.camera.lookAt(0, 1.35, -14.8);
    } else if (phase === 'caught_cinematic' && this.caughtFocusPos) {
      this.playerRig.setBodyVisible(true);
      this.viewModel.root.visible = false;
      this.cineMidScratch.copy(this.playerPos).lerp(this.caughtFocusPos, 0.45);
      this.cineOffsetScratch.set(
        this.cineMidScratch.x + 2.6,
        2.6,
        this.cineMidScratch.z + 3.4,
      );
      this.camera.position.lerp(this.cineOffsetScratch, 1 - Math.exp(-5.0 * dt));
      this.camera.lookAt(this.cineMidScratch.x, 1.0, this.cineMidScratch.z);
    } else if (isPlaying && this.soloPrisonerStatus === 'CARRIED') {
      // Hilarious over-the-shoulder carry camera so player clearly sees Budi kicking & flailing!
      this.playerRig.setBodyVisible(true);
      this.viewModel.root.visible = false;
      const backYaw = this.playerRotY + Math.PI;
      this.cineOffsetScratch.set(
        this.playerPos.x + Math.sin(backYaw) * 2.85,
        2.15,
        this.playerPos.z + Math.cos(backYaw) * 2.85,
      );
      this.camera.position.lerp(this.cineOffsetScratch, 1 - Math.exp(-8.0 * dt));
      this.camera.lookAt(this.playerPos.x, 1.15, this.playerPos.z);
      this.sunLight.position.set(this.playerPos.x + 8.5, 15, this.playerPos.z + 9.5);
      this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);
    } else {
      const isNodding = this.playerAnimator.getState() === 'nod';
      this.cameraController.update({
        dt,
        elapsed: this.elapsed,
        targetPos: this.playerPos,
        velocityX: this.playerVelX,
        velocityZ: this.playerVelZ,
        suspicion: isPlaying ? this.suspicion.getValue() : 0,
        isSprinting: isSprintingNow,
        isNodding,
      });

      this.viewModel.update({
        dt,
        elapsed: this.elapsed,
        visible: isFpsGameplay,
        heldItem: this.equippedItemType,
        animState: this.playerAnimator.getState(),
        isEating: isEatingNow,
        moveSpeedNorm: Math.hypot(this.playerVelX, this.playerVelZ) / 4.2,
        suspicion: this.suspicion.getValue(),
        lookDeltaYaw: this.lastLookDeltaYaw,
        lookDeltaPitch: this.lastLookDeltaPitch,
      });

      this.sunLight.position.set(this.playerPos.x + 8.5, 15, this.playerPos.z + 9.5);
      this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);
    }

    // 7. Update Interactive Context, Live Directional Compass & Telemetry during gameplay
    if (!isMenu) {
      this.updateInteractiveContext(dt, isEatingNow);
      this.updateDirectionalCompass();
      this.updateTelemetry(dt);
    }
  }

  private updateDirectionalCompass(): void {
    if (!this.compassArrowEl) return;
    const target = this.objectiveCoords[this.currentPriorityId];
    if (!target) return;

    const dx = target.x - this.playerPos.x;
    const dz = target.z - this.playerPos.z;
    const targetAngle = Math.atan2(dx, dz);
    let relRad = this.cameraController.getYaw() - targetAngle;
    while (relRad > Math.PI) relRad -= Math.PI * 2;
    while (relRad < -Math.PI) relRad += Math.PI * 2;

    const deg = Math.round((relRad * 180) / Math.PI);
    if (this.lastCompassDeg !== deg) {
      this.lastCompassDeg = deg;
      this.compassArrowEl.style.transform = `rotate(${deg}deg)`;
    }
  }

  private updatePlayer(
    dt: number,
    isActivelyEating: boolean,
    aiOut: ReturnType<AISystem['update']>,
  ): { isMoving: boolean; isSprinting: boolean } {
    // Stage 1 (Solo): CARRIED on Staff WO's shoulder -> kicking animation + MERONTA! struggle!
    if (this.soloPrisonerStatus === 'CARRIED') {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      if (aiOut.carrierSocketWorldPos) {
        this.playerPos.copy(aiOut.carrierSocketWorldPos);
        this.playerRotY = aiOut.carrierYaw;
        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.y = this.playerRotY;
      }
      this.playerRig.contactShadow.visible = false;
      this.playerAnimator.setSeated(false);
      this.playerAnimator.setState('carried');
      this.playerAnimator.update(dt);
      this.syncMerontaOverlay(true, this.soloStrugglePct);

      if (aiOut.carrierArrivedAtJail) {
        this.finishSoloLockIn();
      }
      return { isMoving: false, isSprinting: false };
    }

    this.syncMerontaOverlay(false, 0);
    this.playerRig.contactShadow.visible = this.playerRig.bodyPivot.visible;

    // While hiding inside a Hiding Spot: Budi stays concealed, drops suspicion fast (-18%/s), and watches patrols!
    if (this.activeHidingSpot) {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.suspicion.update({
        dt,
        isSprintingNearNpc: false,
        inWoVisionCone: this.hideCaught && aiOut.playerInWoVisionCone,
        inVipZone: false,
        hasNameTag: this.missions.hasDisguiseTag(),
        carryingZuppa: this.missions.isCarryingZuppa(),
        isActivelyEating: false,
        hasSirupShield: this.missions.hasSirupShield(),
        isWalkingNormally: false,
        hasCoolDownBuff: this.emotes.hasCoolDownBuff(),
        isHiddenSafely: !this.hideCaught,
      });

      if (this.suspicion.isMaxed()) {
        this.exitHidingSpot(false);
        this.startSoloCaptureSequence();
      }
      return { isMoving: false, isSprinting: false };
    }

    const move = this.input.getMovement();
    const mag = Math.hypot(move.moveX, move.moveZ);

    if (this.crowdBlendTimer > 0) {
      this.crowdBlendTimer = Math.max(0, this.crowdBlendTimer - dt);
      if (mag > 0.14) this.crowdBlendTimer = 0;
    }
    if (this.npcBumpCooldown > 0) this.npcBumpCooldown = Math.max(0, this.npcBumpCooldown - dt);
    if (this.npcCoolBarkCooldown > 0) this.npcCoolBarkCooldown = Math.max(0, this.npcCoolBarkCooldown - dt);
    if (this.kruVipWarnCooldown > 0) this.kruVipWarnCooldown = Math.max(0, this.kruVipWarnCooldown - dt);

    // Moving WASD / joystick while seated smoothly stands Budi back up into the open aisle!
    if (this.soloSeatedChair && mag > 0.18) {
      this.standUpFromSoloChair(false);
    }

    const isSeated = this.soloSeatedChair !== null;
    const isMoving = !isSeated && mag > 0.08 && !isActivelyEating;

    const camYaw = this.cameraController.getYaw();
    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);
    const forwardInput = -move.moveZ;
    const rightInput = move.moveX;
    const worldDirX = sinY * forwardInput - cosY * rightInput;
    const worldDirZ = cosY * forwardInput + sinY * rightInput;

    let baseSpeed = move.sprint ? 6.4 : 4.2;
    if (this.emotes.isFakeCalling()) {
      baseSpeed = Math.min(baseSpeed, 2.85);
    }
    const boostMul = this.soloSpeedBoostTimer > 0.05 ? 1.35 : 1.0;
    const maxSpeed = baseSpeed * this.missions.getMovementSpeedMultiplier() * boostMul;

    const targetVx = isMoving ? worldDirX * maxSpeed : 0;
    const targetVz = isMoving ? worldDirZ * maxSpeed : 0;

    const accel = 1 - Math.exp(-15 * dt);
    this.playerVelX = THREE.MathUtils.lerp(this.playerVelX, targetVx, accel);
    this.playerVelZ = THREE.MathUtils.lerp(this.playerVelZ, targetVz, accel);

    if (!isSeated) {
      const nextX = this.playerPos.x + this.playerVelX * dt;
      const nextZ = this.playerPos.z + this.playerVelZ * dt;

      if (this.soloPrisonerStatus === 'JAILED' && this.builtMap.posSatpam) {
        // Jailed Budi can walk freely inside Pos Satpam cell without ever clipping through cell walls!
        const b = this.builtMap.posSatpam.config.interiorBounds;
        this.playerPos.x = THREE.MathUtils.clamp(nextX, b.minX, b.maxX);
        this.playerPos.z = THREE.MathUtils.clamp(nextZ, b.minZ, b.maxZ);
        this.playerPos.y = 0;
      } else {
        const resolved = this.collision.resolveCircle(nextX, nextZ, 0.38, this.colScratch);
        this.playerPos.x = resolved.x;
        this.playerPos.z = resolved.z;
        this.playerPos.y = 0;
      }

      // Act Normal Trigger: Bumping repeatedly into NPCs triggers glare + "Woy jalan liat-liat Mas!" (+8% suspicion)
      if (isMoving && this.npcBumpCooldown <= 0) {
        for (let i = 0; i < this.ambientNpcs.length; i++) {
          const g = this.ambientNpcs[i];
          if (g.seated) continue;
          const dxB = this.playerPos.x - g.rig.root.position.x;
          const dzB = this.playerPos.z - g.rig.root.position.z;
          if (dxB * dxB + dzB * dzB < 0.72 * 0.72) {
            this.npcBumpCount++;
            this.npcBumpCooldown = 1.6;
            if (this.npcBumpCount >= 2) {
              this.npcBumpCount = 0;
              this.npcBumpCooldown = 4.5;
              g.rig.root.rotation.y = Math.atan2(dxB, dzB);
              g.waitTimer = Math.max(g.waitTimer, 2.2);
              this.emotes.spawnBubble('Woy jalan liat-liat Mas!', 'alert', g.rig.root, 2.6);
              this.suspicion.addInstant(8);
              this.sound.playBuffPenalty();
              this.vfx.spawnComicPopup('+8% NABRAK!', 'warn', this.playerPos);
            }
            break;
          }
        }
      }
    } else {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerRotY = this.soloSeatedChair!.faceRotY;
    }

    // Act Normal: Wearing Kru Katering apron inside VIP Lounge triggers comedic warning!
    if (
      this.disguise.getCurrent() === 'kru_katering' &&
      this.currentZone?.kind === 'vip_zuppa' &&
      aiOut.playerInWoVisionCone &&
      this.kruVipWarnCooldown <= 0
    ) {
      this.kruVipWarnCooldown = 6.0;
      this.showToast('👨‍🍳 "Loh koki kok masuk VIP?!" — Ganti ke Jas Staf WO atau kabur!');
    }

    // Act 4 Physical Front Gate Lockdown Barrier: blocks leaving through Front Gate until Big Distraction clears it!
    if (this.missions.isLockdownActive() && Math.abs(this.playerPos.x) < 3.0 && this.playerPos.z > 9.95) {
      this.playerPos.z = 9.95;
    }

    // Zone 1 -> Act 2 Infiltration check: sneaking inside past z <= 9.6 (e.g. Side Garden Gap!) clears Act 1!
    if (this.missions.getCurrentAct() === 1 && this.playerPos.z <= 9.6) {
      if (this.missions.markInfiltrated()) {
        this.sound.playBuffPositive();
        this.refreshMissionHud();
        this.showActBanner(2);
        this.showToast(i18nStore.t().toastAct1Done);
      }
    }

    // Act 2/3 Plot Twist Trigger: Approaching Pelaminan or entering VIP Lounge reveals "RINA & SULTAN KEVIN"!
    if (
      !this.missions.isPlotTwistDiscovered() &&
      this.missions.getCurrentAct() >= 2 &&
      ((this.playerPos.z <= -11.5 && Math.abs(this.playerPos.x) <= 6.2) || this.playerPos.x >= 13.4)
    ) {
      this.triggerExGirlfriendTwist();
    }

    // Zone 1 Entry Gate Enforcement: must either bluff at Reception Guestbook OR sneak via Side Garden Gap!
    if (
      this.missions.getCurrentAct() === 1 &&
      !this.guestbookCleared &&
      !this.missions.hasDisguiseTag() &&
      Math.abs(this.playerPos.x) < 2.95 &&
      this.prevPlayerZ >= 10.62 &&
      this.playerPos.z < 10.62
    ) {
      this.playerPos.z = 10.65;
      if (!this.gateWarningTriggered) {
        this.gateWarningTriggered = true;
        const tr = i18nStore.t();
        this.sound.playUiClick();
        this.emotes.spawnBubble(tr.bubbleGateCheck, 'warn', this.receptionPos, 3.0);
        this.showToast(tr.toastStart, 'default');
      }
    }
    this.prevPlayerZ = this.playerPos.z;

    if (this.cameraController.getMode() === 'fps') {
      if (isMoving) this.emotes.clearTransientOnMove();
      this.playerRotY = camYaw;
    } else if (isMoving) {
      this.emotes.clearTransientOnMove();
      const targetRot = Math.atan2(worldDirX, worldDirZ);
      let deltaAngle = targetRot - this.playerRotY;
      while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
      while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
      this.playerRotY += deltaAngle * (1 - Math.exp(-14 * dt));
    }

    const emoteOverride = this.emotes.getActiveAnimationOverride(isMoving);
    const inStealthWing =
      this.currentZone?.kind === 'kitchen_back' ||
      this.currentZone?.kind === 'wo_locker' ||
      (this.currentZone?.kind === 'vip_zuppa' && !this.missions.hasDisguiseTag());
    if (isSeated) {
      this.playerAnimator.setSeated(true);
      this.playerAnimator.setState('sit');
    } else if (isActivelyEating) {
      this.playerAnimator.setSeated(false);
      this.playerAnimator.setState('eat');
    } else if (this.crowdBlendTimer > 0.05) {
      this.playerAnimator.setSeated(false);
      this.playerAnimator.setState('nod');
    } else if (emoteOverride) {
      this.playerAnimator.setSeated(false);
      this.playerAnimator.setState(emoteOverride);
    } else if (isMoving) {
      this.playerAnimator.setSeated(false);
      if (move.sprint) {
        this.playerAnimator.setState('panic');
      } else if (inStealthWing || mag < 0.55) {
        this.playerAnimator.setState('sneak');
      } else {
        this.playerAnimator.setState('walk');
      }
    } else {
      this.playerAnimator.setSeated(false);
      this.playerAnimator.setState('idle');
    }

    const isWalkingNormally = isMoving && !move.sprint;
    this.missions.update(dt, isActivelyEating, isWalkingNormally);

    // Strictly synchronize held food/drink prop cleanup immediately on expiry!
    if (this.equippedItemType === 'food_plate' && !this.missions.canEatPlate()) {
      this.equipHandheldProp(this.missions.isCarryingZuppa() ? 'zuppa_soup' : 'none');
    } else if (this.equippedItemType === 'sirup_glass' && !this.missions.hasSirupShield()) {
      this.equipHandheldProp(this.missions.isCarryingZuppa() ? 'zuppa_soup' : 'none');
    }

    const isSprinting = isMoving && move.sprint;
    let sprintingNearNpc = false;
    if (isSprinting) {
      for (let i = 0; i < this.ambientNpcs.length; i++) {
        if (this.ambientNpcs[i].rig.root.position.distanceToSquared(this.playerPos) <= 36.0) {
          sprintingNearNpc = true;
          break;
        }
      }
      if (!sprintingNearNpc) {
        for (let i = 0; i < aiOut.allAgentPositions.length; i++) {
          if (aiOut.allAgentPositions[i].pos.distanceToSquared(this.playerPos) <= 36.0) {
            sprintingNearNpc = true;
            break;
          }
        }
      }
    }

    if (this.soloPrisonerStatus === 'FREE') {
      this.suspicion.update({
        dt,
        isSprintingNearNpc: sprintingNearNpc,
        inWoVisionCone: aiOut.playerInWoVisionCone,
        inVipZone: this.currentZone?.kind === 'vip_zuppa',
        inKitchenZone:
          this.currentZone?.kind === 'kitchen_back' || this.currentZone?.kind === 'wo_locker',
        hasNameTag: this.missions.hasDisguiseTag(),
        disguiseId: this.disguise.getCurrent(),
        enforcerSpottedBluff: aiOut.enforcerSpottedBluff,
        carryingZuppa: this.missions.isCarryingZuppa(),
        isActivelyEating,
        isSeated,
        sitCaughtMidChase: this.soloSitCaughtMidChase,
        isCrowdBlending: this.crowdBlendTimer > 0.05,
        hasSirupShield: this.missions.hasSirupShield(),
        isWalkingNormally,
        hasCoolDownBuff: this.emotes.hasCoolDownBuff(),
        dikaSpotted: aiOut.dikaSpottedPlayer,
      });
    }

    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerAnimator.setHeadLookTarget(0, 0, 0);
    this.playerAnimator.update(dt);

    if (
      this.soloPrisonerStatus === 'FREE' &&
      this.soloGrabImmunityTimer <= 0.05 &&
      (this.suspicion.isMaxed() || aiOut.grabTriggeredByWoId !== null)
    ) {
      this.startSoloCaptureSequence(aiOut.grabTriggeredByWoId ?? undefined);
      return { isMoving: false, isSprinting: false };
    }

    // Act 4 Escape check: Escape through Gapura Janur OR Side Service Exit (Side Garden Gap)!
    if (this.missions.canEscapeNow()) {
      const gateZone = this.mapConfig.zones.find((z) => z.kind === 'entrance_gate');
      const atFrontGate =
        gateZone?.markerPosition !== undefined && this.distanceTo(gateZone.markerPosition) <= 1.85;
      const atSideExit = this.playerPos.distanceTo(this.sideExitPos) <= 1.95;
      if (atFrontGate || atSideExit) {
        this.completeEscape();
        return { isMoving: false, isSprinting: false };
      }
    }

    this.stateSync.patchEntity(this.playerId, {
      position: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
      rotationY: this.playerRotY,
      velocity: { x: this.playerVelX, y: 0, z: this.playerVelZ },
      animation: this.playerAnimator.getState(),
      suspicion: this.suspicion.getValue(),
      isDisguised: this.missions.hasDisguiseTag(),
    });

    return { isMoving, isSprinting };
  }

  private updateAmbientNpcs(dt: number, isPlaying: boolean, playerAlertBoost: boolean): void {
    for (let i = 0; i < this.ambientNpcs.length; i++) {
      const npc = this.ambientNpcs[i];
      const pos = npc.rig.root.position;

      let staringAtBudi = false;
      if (isPlaying) {
        staringAtBudi = npc.animator.updateEyeContact(
          this.playerPos,
          1.15,
          6.0,
          playerAlertBoost,
        );
      } else {
        npc.animator.setHeadLookTarget(0, 0, 0);
      }

      if (npc.seated) {
        npc.waitTimer -= dt;
        if (npc.waitTimer <= 0) {
          npc.waitTimer = 5.0 + ((i * 1.9) % 4.5);
          npc.idleAnim =
            SEATED_IDLE_POOL[(Math.floor(this.elapsed) + i) % SEATED_IDLE_POOL.length];
        }
        npc.animator.setState(staringAtBudi && playerAlertBoost ? 'idle' : npc.idleAnim);
      } else if (npc.waypoints.length >= 2) {
        // MC Event A: During Sesi Foto Bareng, strolling guests flock toward Pelaminan!
        const photoActive = this.eventDirector.isPhotoSessionActive();
        if (!photoActive && npc.waitTimer > 0) {
          npc.waitTimer -= dt;
          npc.animator.setState(staringAtBudi && playerAlertBoost ? 'idle' : npc.idleAnim);
        } else {
          const wp = npc.waypoints[npc.currentWaypoint];
          const targetX = photoActive ? -2.4 + (i % 3) * 2.4 : wp.x;
          const targetZ = photoActive ? -12.4 : wp.z;
          const prevX = pos.x;
          const prevZ = pos.z;
          const status = npc.navigator.computeSteering(
            this.pathfinder,
            npc.id,
            pos.x,
            pos.z,
            targetX,
            targetZ,
            staringAtBudi && playerAlertBoost ? npc.moveSpeed * 0.45 : npc.moveSpeed,
            dt,
            this.neighborsPool,
            this.steerVelScratch,
            0.75,
          );

          if (status === 'arrived') {
            if (photoActive) {
              npc.animator.setState('pose');
            } else {
              npc.currentWaypoint = (npc.currentWaypoint + 1) % npc.waypoints.length;
              npc.waitTimer = 2.0 + ((i * 1.3 + this.elapsed) % 2.4);
              npc.idleAnim = AMBIENT_IDLE_POOL[(i + npc.currentWaypoint) % AMBIENT_IDLE_POOL.length];
              npc.animator.setState(npc.idleAnim);
            }
          } else if (status === 'stuck') {
            // 1.5s Stuck Watchdog: pick a different waypoint and nudge smoothly away from wall normal!
            npc.currentWaypoint = (npc.currentWaypoint + 1) % npc.waypoints.length;
            if (this.collision.getNearestWallNormal(pos.x, pos.z, this.wallNormalScratch)) {
              const nudged = this.collision.resolveCircle(
                pos.x + this.wallNormalScratch.x * 0.38,
                pos.z + this.wallNormalScratch.z * 0.38,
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
              pos.x + this.steerVelScratch.x * dt,
              pos.z + this.steerVelScratch.z * dt,
              0.36,
              this.colScratch,
            );
            pos.x = res.x;
            pos.z = res.z;
            clampOutsidePelaminan(pos);

            // Rotation Deadzone: ONLY rotate when actual horizontal speed > 0.2m/s!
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
      } else {
        npc.waitTimer -= dt;
        if (npc.waitTimer <= 0) {
          npc.waitTimer = 4.2 + ((i * 1.7) % 3.8);
          const chatPool: AnimationState[] = ['nod', 'idle', 'fan', 'eat'];
          npc.idleAnim = chatPool[(Math.floor(this.elapsed) + i) % chatPool.length];
        }
        npc.animator.setState(staringAtBudi && playerAlertBoost ? 'idle' : npc.idleAnim);
      }

      npc.animator.update(dt);
    }
  }

  private updateInteractiveContext(dt: number, isEatingNow: boolean): void {
    const tr = i18nStore.t();

    let foundZone: MapZoneConfig | null = null;
    for (let i = 0; i < this.mapConfig.zones.length; i++) {
      const z = this.mapConfig.zones[i];
      if (
        this.playerPos.x >= z.bounds.minX &&
        this.playerPos.x <= z.bounds.maxX &&
        this.playerPos.z >= z.bounds.minZ &&
        this.playerPos.z <= z.bounds.maxZ
      ) {
        foundZone = z;
        break;
      }
    }
    this.currentZone = foundZone;

    if (this.zonePillEl) {
      const zName = foundZone ? tr.zones[foundZone.id] ?? foundZone.label : tr.zoneDefault;
      const zText = `📍 ${zName}`;
      if (this.lastZoneText !== zText) {
        this.lastZoneText = zText;
        this.zonePillEl.textContent = zText;
      }
    }

    let bestPickup: WorldPickupHandle | null = null;
    let bestDistSq = 2.35 * 2.35;
    for (let i = 0; i < this.builtMap.pickups.length; i++) {
      const p = this.builtMap.pickups[i];
      if (p.collected) continue;
      const dx = p.config.position.x - this.playerPos.x;
      const dz = p.config.position.z - this.playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPickup = p;
      }
    }
    this.nearestPickup = bestPickup;

    // Detect nearest Hiding Spot (within 2.2m)
    let bestHide: HidingSpotConfig | null = null;
    if (this.mapConfig.hidingSpots && !this.activeHidingSpot) {
      let bestHideSq = 2.2 * 2.2;
      for (let i = 0; i < this.mapConfig.hidingSpots.length; i++) {
        const hs = this.mapConfig.hidingSpots[i];
        const dx = hs.position.x - this.playerPos.x;
        const dz = hs.position.z - this.playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestHideSq) {
          bestHideSq = dSq;
          bestHide = hs;
        }
      }
    }
    this.nearestHidingSpot = bestHide;

    // Detect nearest World Interactable (Fuse Box, Papan Foto Pre-Wed, Undangan VIP, Welcome Sign)
    let bestInter: WorldInteractableConfig | null = null;
    if (this.mapConfig.interactables && !this.activeHidingSpot) {
      let bestInterSq = 2.4 * 2.4;
      for (let i = 0; i < this.mapConfig.interactables.length; i++) {
        const it = this.mapConfig.interactables[i];
        const dx = it.position.x - this.playerPos.x;
        const dz = it.position.z - this.playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestInterSq) {
          bestInterSq = dSq;
          bestInter = it;
        }
      }
    }
    this.nearestInteractable = bestInter;

    // Detect Kang Parkir distraction range in Zone 1
    const kpPos = this.ai.getKangParkirPosition();
    this.nearKangParkir =
      !this.activeHidingSpot &&
      kpPos !== null &&
      !this.ai.isKangParkirDistracted() &&
      kpPos.distanceToSquared(this.playerPos) <= 2.65 * 2.65;

    // Detect Organ Tunggal Koplo Remix prompt (Act 4 Big Distraction or anytime off cooldown!)
    this.nearOrganStage =
      !this.activeHidingSpot &&
      this.organRemixCooldown <= 0.1 &&
      this.playerPos.distanceToSquared(this.organStagePos) <= 3.1 * 3.1;

    // Detect Ending 3 ("Ikhlasin Mantan — Viral") special prompt at Pelaminan while holding Golden Zuppa!
    this.nearViralPelaminan =
      !this.activeHidingSpot &&
      this.missions.canTriggerViralExEnding() &&
      this.playerPos.distanceToSquared(this.pelaminanPromptPos) <= 3.4 * 3.4;

    const nearReception =
      !this.activeHidingSpot &&
      this.missions.hasAmplop() &&
      this.playerPos.distanceToSquared(this.receptionPos) <= 2.55 * 2.55;
    const nearEscape =
      !this.activeHidingSpot &&
      this.missions.canEscapeNow() &&
      ((foundZone?.kind === 'entrance_gate' && this.distanceTo(foundZone.markerPosition) <= 2.6) ||
        this.playerPos.distanceTo(this.sideExitPos) <= 2.4);

    // Detect Hitman-Lite Disguise Stations, Bonus Souvenir Box, Universal Empty Chairs & Crowd Blend!
    this.nearKruRack =
      !this.activeHidingSpot &&
      !this.soloSeatedChair &&
      this.playerPos.distanceTo(this.kruRackPos) <= 2.25;
    this.nearWoLockerSwap =
      !this.activeHidingSpot &&
      !this.soloSeatedChair &&
      this.disguise.getCurrent() !== 'staff_wo' &&
      this.playerPos.distanceTo(this.woLockerSwapPos) <= 2.25;
    this.nearSouvenirBox =
      !this.activeHidingSpot &&
      !this.soloSeatedChair &&
      !this.missions.isSideQuestDone('souvenir_vip') &&
      this.playerPos.distanceTo(this.souvenirBoxPos) <= 2.15;
    this.nearEmptySoloChair =
      !this.activeHidingSpot && !this.soloSeatedChair
        ? this.findNearestEmptySoloChair(this.playerPos.x, this.playerPos.z)
        : null;
    this.nearCrowdBlend =
      !this.activeHidingSpot &&
      !this.soloSeatedChair &&
      this.isNearSoloChattingNpcs(this.playerPos.x, this.playerPos.z);

    // Handle 2.5s Hold-to-Swap for Outfit 3 (Jas Staf WO) at WO Locker!
    if (this.nearWoLockerSwap && this.input.isInteractHeld()) {
      this.woSuitHoldProgress += dt;
      this.syncHoldRingUi(true, Math.min(1, this.woSuitHoldProgress / 2.5), '🕶️ Ganti Jas Staf WO...');
      if (this.woSuitHoldProgress >= 2.5) {
        this.woSuitHoldProgress = 0;
        this.syncHoldRingUi(false, 0, '');
        this.swapSoloDisguise('staff_wo');
      }
    } else if (this.woSuitHoldProgress > 0) {
      this.woSuitHoldProgress = 0;
      if (!this.holdTargetPickup) {
        this.syncHoldRingUi(false, 0, '');
      }
    }

    if (this.soloPrisonerStatus === 'CARRIED') {
      this.input.setInteractContext('MERONTA!', false);
    } else if (this.soloPrisonerStatus === 'JAILED') {
      const gatePos = this.builtMap.posSatpam?.config.gatePosition ?? POS_SATPAM_GATE_POS;
      const nearGate = Math.hypot(this.playerPos.x - gatePos.x, this.playerPos.z - gatePos.z) <= 2.3;
      this.input.setInteractContext(
        nearGate && this.soloTimesJailed === 1 ? 'CONGKEL GEMBOK' : 'GEDOR GERBANG',
        false,
      );
    } else if (this.activeHidingSpot) {
      this.input.setInteractContext('KELUAR', false);
    } else if (this.soloSeatedChair) {
      this.input.setInteractContext('BERDIRI', false);
    } else if (this.nearViralPelaminan) {
      this.input.setInteractContext('NYANYI', false);
    } else if (this.nearWoLockerSwap) {
      this.input.setInteractContext('GANTI BAJU', true);
    } else if (this.nearKruRack) {
      this.input.setInteractContext('GANTI BAJU', false);
    } else if (this.nearSouvenirBox) {
      this.input.setInteractContext('SOUVENIR', false);
    } else if (bestPickup) {
      const needsHold =
        bestPickup.config.itemType === 'kresek_loot' ||
        bestPickup.config.itemType === 'zuppa_soup';
      const itemType = bestPickup.config.itemType;
      const lbl = itemType === 'name_tag' ? 'GANTI BAJU' : 'AMBIL';
      this.input.setInteractContext(lbl, needsHold);
    } else if (this.nearOrganStage) {
      this.input.setInteractContext('SABOTASE', false);
    } else if (bestInter) {
      this.input.setInteractContext(
        bestInter.kind === 'fuse_box' ? 'SABOTASE' : 'BACA',
        false,
      );
    } else if (bestHide) {
      this.input.setInteractContext('NGUMPET', false);
    } else if (this.nearKangParkir) {
      this.input.setInteractContext(
        this.missions.hasSirupShield() && !this.missions.isSideQuestDone('sogok_parkir')
          ? 'SOGOK SIRUP'
          : 'ALIHKAN',
        false,
      );
    } else if (nearReception) {
      this.input.setInteractContext('AMPLOP', false);
    } else if (nearEscape) {
      this.input.setInteractContext('KABUR', false);
    } else if (this.nearEmptySoloChair) {
      this.input.setInteractContext('DUDUK', false);
    } else if (this.nearCrowdBlend) {
      this.input.setInteractContext('NIMBRUNG', false);
    } else if (this.missions.canEatPlate()) {
      this.input.setInteractContext(isEatingNow ? 'MAKAN...' : 'MAKAN', true);
    } else {
      this.input.setInteractContext(null, false);
    }

    this.input.updateEmoteCooldowns(
      this.emotes.getCooldown('nod'),
      this.emotes.getCooldown('phone'),
      this.emotes.getCooldown('pose'),
      this.emotes.getCooldown('fan'),
      this.emotes.isFakeCalling(),
      this.emotes.hasCoolDownBuff(),
    );

    // Update chunky Suspicion Meter + Reactive Expressive Budi Face Badge!
    if (this.suspicionFillEl && this.suspicionTextEl && this.suspicionShellEl && this.budiMoodFaceEl) {
      const pct = Math.round(this.suspicion.getValue());
      if (this.lastSusPct !== pct) {
        this.lastSusPct = pct;
        this.suspicionFillEl.style.width = `${pct}%`;
      }

      const tier = pct >= 70 ? 'panic' : pct >= 40 ? 'sus' : 'cool';
      if (this.lastMoodTier !== tier) {
        this.lastMoodTier = tier;
        this.suspicionShellEl.classList.toggle('state-sus', tier === 'sus');
        this.suspicionShellEl.classList.toggle('state-panic', tier === 'panic');
        this.budiMoodFaceEl.textContent = tier === 'panic' ? '😱' : tier === 'sus' ? '😅' : '😎';
      }

      const mood =
        pct >= 70
          ? tr.moodPanic
          : pct >= 40
            ? tr.moodSus
            : this.missions.hasDisguiseTag()
              ? tr.moodPanitia
              : tr.moodCool;
      const sText = `${mood} • ${pct}%`;
      if (this.lastSusText !== sText) {
        this.lastSusText = sText;
        this.suspicionTextEl.textContent = sText;
      }
    }

    this.refreshBuffChips(isEatingNow);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.toastEl) {
        this.toastEl.classList.remove('visible');
      }
    }
  }

  private handleInteractTap(): void {
    if (this.mpModeActive) {
      this.handleMultiplayerInteractTap();
      return;
    }
    if (!this.gameState.isPlaying() || this.ai.isQteActive() || this.guestbookModalOpen) return;
    if (this.lockpickActive) {
      this.handleLockpickAttempt();
      return;
    }
    if (this.soloPrisonerStatus === 'CARRIED') {
      this.tapSoloStruggle();
      return;
    }
    if (this.soloPrisonerStatus === 'JAILED') {
      const gatePos = this.builtMap.posSatpam?.config.gatePosition ?? POS_SATPAM_GATE_POS;
      const nearGate = Math.hypot(this.playerPos.x - gatePos.x, this.playerPos.z - gatePos.z) <= 2.3;
      if (nearGate && this.soloTimesJailed === 1) {
        this.openLockpickMiniGame();
      } else if (this.soloGateBangCooldown <= 0.05) {
        this.soloGateBangCooldown = 1.4;
        this.sound.playGateBang();
        this.builtMap.posSatpam?.triggerGateBang();
        this.emotes.spawnBubble('💥 WOY BUKA DONG!!', 'warn', this.playerRig.root, 2.2);
      }
      return;
    }
    const tr = i18nStore.t();

    // 1. If currently inside a Hiding Spot, slip back out cleanly!
    if (this.activeHidingSpot) {
      this.exitHidingSpot(true);
      return;
    }

    // 1a. If currently seated on a wedding chair, stand back up cleanly!
    if (this.soloSeatedChair) {
      this.standUpFromSoloChair(true);
      return;
    }

    // 1b. Ending 3 ("Ikhlasin Mantan — Viral"): Special Pelaminan prompt while holding Golden Zuppa!
    if (this.nearViralPelaminan) {
      this.triggerViralExEnding();
      return;
    }

    // 1c. Hitman-Lite Costume Swap Stations (Clothes Rack = kru_katering, WO Locker = 2.5s hold staff_wo)
    if (this.nearWoLockerSwap) {
      this.showToast('🕶️ Tahan [E] / Interact (2.5d) untuk ganti ke Jas Staf WO!');
      return;
    }
    if (this.nearKruRack) {
      const next: DisguiseId =
        this.disguise.getCurrent() === 'kru_katering' ? 'batik_tamu' : 'kru_katering';
      this.swapSoloDisguise(next);
      return;
    }

    // 1d. Bonus 4 Side Quest: Grab shiny Kotak Souvenir VIP near Reception Desk!
    if (this.nearSouvenirBox) {
      if (this.suspicion.getValue() >= 55) {
        this.sound.playBuffPenalty();
        this.showToast('👀 Resepsionis lagi curiga! Turunkan kecurigaan <55% dulu untuk ambil Souvenir!');
        return;
      }
      if (this.missions.completeSideQuest('souvenir_vip')) {
        if (this.souvenirBoxMesh) this.souvenirBoxMesh.visible = false;
        this.sound.playTaskCompleteChime();
        this.vfx.spawnConfettiBurst(this.souvenirBoxPos, 24);
        this.vfx.spawnComicPopup('🎁 BONUS +1!', 'gold', this.playerPos);
        this.showToast('🎁 Misi Bonus Selesai: Bawa Pulang Kotak Souvenir VIP!', 'good');
        this.refreshMissionHud();
      }
      return;
    }

    // 2. World Pickups (Tupperware & Golden Zuppa require 3.0s Hold-to-Pack/Scoop!)
    if (this.nearestPickup && !this.nearestPickup.collected) {
      const p = this.nearestPickup;
      const id = p.config.id;
      const itemType = p.config.itemType;

      if (itemType === 'kresek_loot' || itemType === 'zuppa_soup') {
        this.showToast(itemType === 'zuppa_soup' ? tr.holdScoopLabel : tr.holdPackLabel);
        return;
      }

      const isRefillableBuffet = itemType === 'food_plate' || itemType === 'sirup_glass';
      if (isRefillableBuffet) {
        if (this.buffetInteractCooldown > 0.05) {
          this.sound.playUiClick();
          return;
        }
        // Buffet items use 1.2s tactile serve progress bar + anti-spam cooldown!
        this.showToast(
          i18nStore.getLang() === 'id'
            ? '🍽️ Tahan [E]/Interact (1.2d) untuk mengambil sajian prasmanan!'
            : '🍽️ Hold [E]/Interact (1.2s) to serve from the buffet!',
        );
        return;
      }

      p.collected = true;
      p.mesh.visible = false;
      this.vfx.setSparkleActive(id, false);

      let advancedToAct3 = false;
      if (itemType === 'name_tag') {
        this.sound.playBuffPositive();
        advancedToAct3 = this.missions.equipNameTagPanitia();
        this.attachDisguiseBadgeToChest();
        this.emotes.spawnBubble(tr.bubbleNameTag, 'good', this.playerRig.root, 2.8);
        this.vfx.spawnComicPopup('🪪 VIP OK!', 'good', this.playerPos);
        this.showToast(tr.toastNameTag, 'good');
      }

      if (advancedToAct3) {
        this.onAct3Started();
      }
      this.refreshMissionHud();
      return;
    }

    // 2b. Panggung Organ Tunggal Koplo Remix Distraction!
    if (this.nearOrganStage) {
      this.triggerOrganTunggalRemix();
      return;
    }

    // 3. World Interactables (Panel Listrik Fuse Box Blackout, Pre-Wed Clue, VIP Invite Clue, Welcome Sign)
    if (this.nearestInteractable) {
      const it = this.nearestInteractable;
      if (it.kind === 'fuse_box') {
        this.triggerFuseBoxBlackout();
      } else if (it.kind === 'clue_prewed') {
        const isFirst = !this.discoveredClues.has(it.id);
        this.discoveredClues.add(it.id);
        this.sound.playBuffPositive();
        if (isFirst) {
          this.suspicion.addInstant(-10);
          this.vfx.spawnComicPopup(tr.comicCalm(-10), 'good', this.playerPos);
        }
        this.showClueBanner(
          '📸 PETUNJUK FOTO PRE-WED',
          'Rina & Sultan Kevin — Keluarga Besar',
          tr.toastCluePrewed,
        );
        this.triggerExGirlfriendTwist();
        this.showToast(tr.toastCluePrewed);
      } else if (it.kind === 'clue_vip_invite') {
        const isFirst = !this.discoveredClues.has(it.id);
        this.discoveredClues.add(it.id);
        this.sound.playBuffPositive();
        if (isFirst) {
          this.suspicion.addInstant(-15);
          this.vfx.spawnComicPopup(tr.comicCalm(-15), 'good', this.playerPos);
        }
        this.showClueBanner(
          '💌 SECRET WEDDING CLUE',
          'Undangan VIP: Rina & Sultan Kevin',
          tr.toastClueVip,
        );
        this.triggerExGirlfriendTwist();
        this.showToast(tr.toastClueVip);
      } else if (it.kind === 'welcome_sign') {
        this.sound.playUiClick();
        this.showClueBanner(
          '🪧 PAPAN SELAMAT DATANG',
          'Resepsi Pernikahan Mewah',
          tr.toastClueWelcome,
        );
        this.showToast(tr.toastClueWelcome);
      }
      return;
    }

    // 4. Hiding Spots (Portable Toilet, Ruang Ganti Curtain, Giant Floral Partition Screens)
    if (this.nearestHidingSpot) {
      this.enterHidingSpot(this.nearestHidingSpot);
      return;
    }

    // 5. Bribe (Bonus 1: Sogok Kang Parkir w/ Es Sirup!) OR Distract Kang Parkir in Zone 1 Parkiran!
    if (this.nearKangParkir) {
      if (this.missions.hasSirupShield() && !this.missions.isSideQuestDone('sogok_parkir')) {
        if (this.missions.completeSideQuest('sogok_parkir')) {
          this.sound.playTaskCompleteChime();
          this.vfx.spawnConfettiBurst(this.playerPos, 26);
          this.vfx.spawnComicPopup('🍧 JALAN PINTAS!', 'gold', this.playerPos);
          this.ai.distractKangParkir();
          this.showToast(
            '🛵 Kang Parkir: "Mantap Mas! Nih pintu belakang tak bukain!" (Jalan Pintas Semak Terbuka!)',
            'good',
          );
          this.refreshMissionHud();
          return;
        }
      }
      if (this.ai.distractKangParkir()) {
        this.sound.playBuffPositive();
        this.vfx.spawnComicPopup('🛵 DISTRACT!', 'gold', this.playerPos);
        this.showToast(tr.toastParkirDistracted);
      }
      return;
    }

    // 6. Fake Guestbook 3-Option Mini-Choice Modal at Meja Buku Tamu!
    if (this.missions.hasAmplop() && this.playerPos.distanceTo(this.receptionPos) <= 2.65) {
      this.openGuestbookModal();
      return;
    }

    const gateZone = this.mapConfig.zones.find((z) => z.kind === 'entrance_gate');
    const atFrontGate =
      gateZone?.markerPosition !== undefined && this.distanceTo(gateZone.markerPosition) <= 2.6;
    const atSideExit = this.playerPos.distanceTo(this.sideExitPos) <= 2.4;
    if (atFrontGate || atSideExit) {
      if (this.missions.canEscapeNow()) {
        this.completeEscape();
      } else if (this.missions.isLockdownActive()) {
        this.sound.playLockdownAlarm();
        this.showToast(tr.toastLockdownActive);
      } else {
        this.sound.playUiClick();
        this.showToast(tr.toastEscapeLocked);
      }
      return;
    }

    // 7. Universal Chair Sit (Aula Utama & VIP Lounge) or Nimbrung Obrolan (Crowd Blend)!
    if (this.nearEmptySoloChair) {
      this.sitOnSoloChair(this.nearEmptySoloChair);
      return;
    }
    if (this.nearCrowdBlend) {
      this.triggerSoloCrowdBlend();
      return;
    }

    const pelZone = this.mapConfig.zones.find((z) => z.kind === 'pelaminan');
    if (pelZone?.markerPosition && this.distanceTo(pelZone.markerPosition) <= 2.5) {
      this.handleEmote('pose');
    }
  }

  private swapSoloDisguise(next: DisguiseId): void {
    this.disguise.setDisguise(next);
    applyDisguiseToRig(this.playerRig, next);
    this.sound.playHideSlip(true);
    this.vfx.spawnConfettiBurst(this.playerPos, 16);
    if (next === 'kru_katering') {
      this.vfx.spawnComicPopup('👨‍🍳 KRU KATERING!', 'gold', this.playerPos);
      this.showToast('👨‍🍳 Ganti baju Kru Katering! Bebas masuk Dapur & bawa makanan lewat WO biasa!', 'good');
    } else if (next === 'staff_wo') {
      this.vfx.spawnComicPopup('🕶️ JAS STAF WO!', 'gold', this.playerPos);
      this.showToast('🕶️ Ganti ke Jas Staf WO! Bebas VIP & Ibu Kepo segan — AWAS Kepala WO (ikon mata)!', 'good');
    } else {
      this.vfx.spawnComicPopup('👕 BATIK TAMU', 'good', this.playerPos);
      this.showToast('👕 Kembali mengenakan Batik Tamu.');
    }
  }

  private findNearestEmptySoloChair(x: number, z: number): WeddingChairSpot | null {
    let best: WeddingChairSpot | null = null;
    let bestDistSq = 1.65 * 1.65;
    for (let i = 0; i < WEDDING_CHAIR_SPOTS.length; i++) {
      const ch = WEDDING_CHAIR_SPOTS[i];
      let occupied = false;
      for (let a = 0; a < this.ambientNpcs.length; a++) {
        const g = this.ambientNpcs[a];
        if (!g.seated) continue;
        const dx = g.rig.root.position.x - ch.seatX;
        const dz = g.rig.root.position.z - ch.seatZ;
        if (dx * dx + dz * dz < 0.36) {
          occupied = true;
          break;
        }
      }
      if (occupied) continue;
      const dSeatSq = (ch.seatX - x) ** 2 + (ch.seatZ - z) ** 2;
      const dAppSq = (ch.approachX - x) ** 2 + (ch.approachZ - z) ** 2;
      const dSq = Math.min(dSeatSq, dAppSq);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = ch;
      }
    }
    return best;
  }

  private sitOnSoloChair(chair: WeddingChairSpot): void {
    this.soloSeatedChair = chair;
    this.soloSitCaughtMidChase = this.lastPlayerInWoCone && this.suspicion.getValue() >= 60;
    this.playerPos.set(chair.seatX, 0, chair.seatZ);
    this.playerRotY = chair.faceRotY;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerAnimator.setSeated(true);
    this.playerAnimator.setState('sit');
    this.sound.playUiClick();

    if (this.soloSitCaughtMidChase) {
      this.showToast('⚠️ WO melihatmu duduk saat dikejar! Cepat berdiri & kabur!');
    } else {
      this.showToast('🪑 Duduk santai! Kecurigaan turun cepat (-12%/d). Bergerak untuk berdiri.', 'good');
      // Act Normal: Sitting down during an MC announcement cools nearby NPCs immediately!
      if (this.eventDirector.getActiveEvent() !== null) {
        this.triggerNearbyNpcCoolDown();
      }
    }
  }

  private standUpFromSoloChair(playSfx: boolean): void {
    if (!this.soloSeatedChair) return;
    const ch = this.soloSeatedChair;
    this.soloSeatedChair = null;
    this.soloSitCaughtMidChase = false;
    this.playerAnimator.setSeated(false);
    this.playerPos.set(ch.approachX, 0, ch.approachZ);
    if (playSfx) this.sound.playUiClick();
  }

  private isNearSoloChattingNpcs(x: number, z: number): boolean {
    let nearCount = 0;
    for (let i = 0; i < this.ambientNpcs.length; i++) {
      const p = this.ambientNpcs[i].rig.root.position;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 <= 2.35 * 2.35) {
        nearCount++;
        if (nearCount >= 1) return true;
      }
    }
    return false;
  }

  private triggerSoloCrowdBlend(): void {
    this.crowdBlendTimer = 4.5;
    this.sound.playBuffPositive();
    this.emotes.spawnBubble('Haha iya bener banget!', 'cream', this.playerRig.root, 2.8);
    this.triggerNearbyNpcCoolDown();
    this.showToast('🗣️ Nimbrung obrolan tamu! Kamu tampak seperti tamu asli (-10%/d).', 'good');
  }

  private triggerNearbyNpcCoolDown(): void {
    if (this.npcCoolBarkCooldown > 0) return;
    this.npcCoolBarkCooldown = 6.5;
    this.suspicion.addInstant(-8);
    this.vfx.spawnComicPopup('-8% SANTAI!', 'good', this.playerPos);
    for (let i = 0; i < this.ambientNpcs.length; i++) {
      const g = this.ambientNpcs[i];
      if (g.rig.root.position.distanceToSquared(this.playerPos) <= 4.2 * 4.2) {
        this.emotes.spawnBubble('Oh, tamu biasa ternyata...', 'cream', g.rig.root, 2.5);
        break;
      }
    }
  }

  private enterHidingSpot(spot: HidingSpotConfig): void {
    const tr = i18nStore.t();
    this.activeHidingSpot = spot;
    this.hidePeekYawOffset = 0;
    this.playerPos.set(spot.position.x, 0, spot.position.z);
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.setBodyVisible(false);
    this.viewModel.root.visible = false;

    if (this.lastPlayerInWoCone) {
      this.hideCaught = true;
      this.ai.notifyHideCaught();
      this.suspicion.addInstant(15);
      this.sound.playBuffPenalty();
      this.cameraController.triggerShake(0.2, 0.28);
      this.vfx.spawnComicPopup(tr.comicCuriga(15), 'alert', this.playerPos);
      this.showToast(tr.toastHideCaught);
    } else {
      this.hideCaught = false;
      this.sound.playHideSlip(true);
      this.showToast(tr.toastHideSafe);
    }

    if (this.hidePeekOverlayEl) {
      this.hidePeekOverlayEl.classList.toggle('kind-floral', spot.kind === 'floral_screen');
      this.hidePeekOverlayEl.classList.toggle('kind-booth', spot.kind !== 'floral_screen');
      this.hidePeekOverlayEl.classList.add('open');
    }
  }

  private exitHidingSpot(playSfx = true): void {
    const spot = this.activeHidingSpot;
    if (!spot) return;
    this.activeHidingSpot = null;
    this.hideCaught = false;
    this.hidePeekYawOffset = 0;

    this.playerPos.set(spot.exitPosition.x, 0, spot.exitPosition.z);
    this.playerRotY = spot.rotationY;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;

    const isFps = this.cameraController.getMode() === 'fps';
    this.playerRig.setBodyVisible(!isFps);
    this.cameraController.snapTo(this.playerPos, spot.rotationY);
    this.hidePeekOverlayEl?.classList.remove('open');
    if (playSfx) {
      this.sound.playHideSlip(false);
    }
  }

  private triggerFuseBoxBlackout(): void {
    const tr = i18nStore.t();
    if (this.fuseCooldown > 0.1) {
      this.sound.playUiClick();
      this.showToast(tr.toastFuseCooldown(Math.ceil(this.fuseCooldown)));
      return;
    }

    this.blackoutTimer = 12.0;
    this.fuseCooldown = 25.0;
    this.applyBlackoutAtmosphere(true);
    this.sound.playPowerDown();
    this.cameraController.triggerShake(0.24, 0.36);
    this.ai.triggerBlackoutReaction();
    this.vfx.spawnComicPopup('⚡ BLACKOUT 12s!', 'gold', this.playerPos);

    if (this.missions.completeBigDistraction()) {
      this.refreshMissionHud();
      this.showToast(tr.toastLockdownCleared);
    } else {
      this.showToast(tr.toastBlackoutStart);
    }
  }

  /**
   * Act 4 Alternative Big Distraction: Blast Turbo Dangdut Koplo Remix at the Organ Tunggal Stage!
   */
  private triggerOrganTunggalRemix(): void {
    const tr = i18nStore.t();
    this.organRemixTimer = 14.0;
    this.organRemixCooldown = 26.0;
    this.sound.setRemixMode(true);
    this.sound.playComicSfx('dangdut');
    this.cameraController.triggerShake(0.2, 0.3);
    this.emotes.spawnBubble(tr.bubbleOrganRemix, 'good', this.organStagePos, 3.2);
    this.ai.triggerOrganRemixReaction();
    this.vfx.spawnComicPopup('🔊 KOPLO REMIX!', 'gold', this.playerPos);

    if (this.missions.completeBigDistraction()) {
      this.refreshMissionHud();
      this.showToast(tr.toastLockdownCleared);
    } else {
      this.showToast(tr.toastOrganRemix);
    }
  }

  /**
   * Tactile 3.0s Hold-to-Pack (Tupperware Emak) & Hold-to-Scoop (Zuppa Soup Emas) Micro-Interaction:
   * - Fills radial progress ring while holding Interact
   * - Emits periodic audible clinking/rustling that draws nearby WO curiosity
   * - Releasing early smoothly decays progress so players can hide or pretend to eat!
   */
  private updateHoldMicroInteraction(
    dt: number,
    canInteract: boolean,
    move: { moveX: number; moveZ: number },
  ): boolean {
    const p = this.nearestPickup;
    const isBuffetPickup =
      p !== null &&
      !p.collected &&
      (p.config.itemType === 'food_plate' || p.config.itemType === 'sirup_glass') &&
      this.buffetInteractCooldown <= 0.05;
    const isHeistPickup =
      p !== null &&
      !p.collected &&
      (p.config.itemType === 'kresek_loot' || p.config.itemType === 'zuppa_soup');

    const isHoldPickup =
      canInteract && !this.activeHidingSpot && (isBuffetPickup || isHeistPickup);

    const reqDuration = isBuffetPickup ? this.buffetServeDuration : this.holdDuration;

    const isHolding =
      isHoldPickup &&
      this.input.isInteractHeld() &&
      Math.hypot(move.moveX, move.moveZ) < 0.25;

    if (isHolding && p) {
      if (this.holdTargetPickup !== p) {
        this.holdTargetPickup = p;
        this.holdProgress = 0;
        this.holdRustleAccum = 0.25;
      }

      this.holdProgress += dt;
      this.activeNoisePos = isHeistPickup ? this.playerPos : null;

      // Audible cutlery clink / rustling while serving or packing!
      this.holdRustleAccum += dt;
      if (this.holdRustleAccum >= 0.44) {
        this.holdRustleAccum = 0;
        this.sound.playPackRustle(p.config.itemType !== 'kresek_loot');
      }

      const pct = Math.min(1, this.holdProgress / reqDuration);
      const isId = i18nStore.getLang() === 'id';
      const label =
        p.config.itemType === 'zuppa_soup'
          ? i18nStore.t().holdScoopLabel
          : p.config.itemType === 'kresek_loot'
            ? i18nStore.t().holdPackLabel
            : isId
              ? `🍽️ Mengambil ${p.config.label}...`
              : `🍽️ Serving ${p.config.label}...`;
      this.syncHoldRingUi(true, pct, label);

      if (this.holdProgress >= reqDuration) {
        this.completeHeldPickup(p);
        this.holdTargetPickup = null;
        this.holdProgress = 0;
        this.activeNoisePos = null;
        this.syncHoldRingUi(false, 0, '');
      }
      return true;
    }

    this.activeNoisePos = null;
    if (this.holdProgress > 0) {
      this.holdProgress = Math.max(0, this.holdProgress - dt * 1.4);
      if (this.holdProgress === 0 || !isHoldPickup) {
        this.holdTargetPickup = null;
        this.syncHoldRingUi(false, 0, '');
      } else if (this.holdTargetPickup) {
        const dur =
          this.holdTargetPickup.config.itemType === 'food_plate' ||
          this.holdTargetPickup.config.itemType === 'sirup_glass'
            ? this.buffetServeDuration
            : this.holdDuration;
        const pct = Math.min(1, this.holdProgress / dur);
        this.syncHoldRingUi(true, pct, this.holdTargetPickup.config.label);
      }
    }
    return false;
  }

  private syncHoldRingUi(visible: boolean, pct01: number, label: string): void {
    if (!this.holdRingShellEl || !this.holdRingFillEl || !this.holdRingPctEl || !this.holdRingLabelEl) {
      return;
    }
    this.holdRingShellEl.classList.toggle('open', visible);
    if (!visible) return;
    const circumference = 226.2;
    this.holdRingFillEl.style.strokeDashoffset = (circumference * (1 - pct01)).toFixed(1);
    this.holdRingPctEl.textContent = `${Math.round(pct01 * 100)}%`;
    this.holdRingLabelEl.textContent = label;
  }

  private completeHeldPickup(p: WorldPickupHandle): void {
    const tr = i18nStore.t();
    const isRefillable =
      p.config.itemType === 'food_plate' || p.config.itemType === 'sirup_glass';

    if (!isRefillable) {
      p.collected = true;
      p.mesh.visible = false;
      this.vfx.setSparkleActive(p.config.id, false);
    } else {
      // Enforce 1.2s anti-spam cooldown on Buffet items!
      this.buffetInteractCooldown = 1.2;
    }

    if (p.config.id === 'pickup_plate_sate') {
      this.sound.playEatCrunch();
      this.sound.playTaskCompleteChime();
      this.vfx.spawnConfettiBurst(this.playerPos, 20);
      const advancedToAct3 = this.missions.collectSatePlate();
      if (this.missions.recordCleanBuffetStation('sate', this.suspicion.getValue() >= 65)) {
        this.vfx.spawnComicPopup('🥡 TUPPERWARE PRO!', 'gold', this.playerPos);
        this.showToast('⭐ Misi Bonus Selesai: Tupperware Pro (2 Meja Prasmanan)!', 'good');
      }
      this.equipHandheldProp('food_plate');
      this.emotes.spawnBubble(tr.bubbleSate, 'good', this.playerRig.root, 2.4);
      this.vfx.spawnComicPopup('🍢 +1', 'gold', this.playerPos);
      this.showToast(tr.toastSate, 'good');
      if (advancedToAct3) this.onAct3Started();
    } else if (p.config.id === 'pickup_plate_rendang') {
      this.sound.playEatCrunch();
      this.sound.playTaskCompleteChime();
      this.vfx.spawnConfettiBurst(this.playerPos, 20);
      const advancedToAct3 = this.missions.collectRendangPlate();
      if (this.missions.recordCleanBuffetStation('rendang', this.suspicion.getValue() >= 65)) {
        this.vfx.spawnComicPopup('🥡 TUPPERWARE PRO!', 'gold', this.playerPos);
        this.showToast('⭐ Misi Bonus Selesai: Tupperware Pro (2 Meja Prasmanan)!', 'good');
      }
      this.equipHandheldProp('food_plate');
      this.emotes.spawnBubble(tr.bubbleRendang, 'good', this.playerRig.root, 2.4);
      this.vfx.spawnComicPopup('🍛 +1', 'gold', this.playerPos);
      this.showToast(tr.toastRendang, 'good');
      if (advancedToAct3) this.onAct3Started();
    } else if (p.config.itemType === 'food_plate') {
      this.sound.playPickup();
      this.missions.refillBuffetPlate();
      this.equipHandheldProp('food_plate');
      this.showToast(tr.toastPlateRefill, 'good');
    } else if (p.config.itemType === 'sirup_glass') {
      this.sound.playSirupSlurp();
      this.missions.collectSirupGlass();
      this.equipHandheldProp('sirup_glass');
      this.emotes.spawnBubble(tr.bubbleSirup, 'good', this.playerRig.root, 2.3);
      this.vfx.spawnComicPopup('🍧 -50% WO', 'good', this.playerPos);
      this.triggerNearbyNpcCoolDown();
      this.showToast(tr.toastSirup, 'good');
    } else if (p.config.itemType === 'kresek_loot') {
      this.sound.playTaskCompleteChime();
      this.vfx.spawnConfettiBurst(this.playerPos, 24);
      const advancedToAct3 = this.missions.collectKresekLoot();
      this.equipHandheldProp('kresek_loot');
      this.emotes.spawnBubble(tr.bubbleKresek, 'good', this.playerRig.root, 2.6);
      this.vfx.spawnComicPopup('🥡 TUPPERWARE!', 'gold', this.playerPos);
      this.showToast(tr.toastKresek, 'good');
      if (advancedToAct3) {
        this.onAct3Started();
      }
    } else if (p.config.itemType === 'zuppa_soup') {
      this.sound.playTaskCompleteChime();
      this.sound.playLockdownAlarm();
      this.vfx.spawnConfettiBurst(this.playerPos, 28);
      const enteringAct4 = this.missions.collectZuppaVip();
      this.equipHandheldProp('zuppa_soup');
      this.cameraController.triggerShake(0.24, 0.35);
      this.emotes.spawnBubble(tr.bubbleZuppa, 'warn', this.playerRig.root, 3.0);
      this.vfx.spawnComicPopup(tr.comicJackpot, 'gold', this.playerPos);
      if (enteringAct4) {
        this.showActBanner(4);
      } else {
        this.showToast(tr.toastZuppa, 'twist');
      }
    }

    this.refreshMissionHud();
  }

  private onAct3Started(): void {
    this.refreshMissionHud();
    if (!this.missions.isPlotTwistDiscovered()) {
      this.triggerExGirlfriendTwist();
    } else {
      this.showActBanner(3);
    }
  }

  /**
   * Dramatic Act 3 Plot Twist: Reveals the bride is RINA (Budi's Ex-Girlfriend) & spawns Dika!
   */
  private triggerExGirlfriendTwist(): void {
    if (!this.missions.discoverPlotTwist()) return;
    const tr = i18nStore.t();
    this.sound.playDramaticTwist();
    this.cameraController.triggerShake(0.24, 0.42);
    this.ai.activateDikaWildcard();
    this.showStoryBanner(tr.actTitles[3].badge, tr.twistTitle, tr.twistBody, true);
    this.showToast(tr.twistMono);
    this.refreshMissionHud();
  }

  /**
   * Ending 3 (True/Absurd Viral): Budi salutes Sultan Kevin & sings a sad dangdut line at Pelaminan!
   */
  private triggerViralExEnding(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    const tr = i18nStore.t();
    this.playerPos.set(0, 0, -13.6);
    this.playerRotY = Math.PI;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerRig.setBodyVisible(true);
    this.viewModel.root.visible = false;
    if (this.viralSpotlightMesh) this.viralSpotlightMesh.visible = true;

    this.sound.playGalauBallad();
    this.sound.playApplause();
    this.emotes.spawnBubble(tr.bubbleGalauSong, 'good', this.playerRig.root, 3.6);
    this.vfx.spawnComicPopup('🎤 VIRAL LEGEND!', 'gold', this.playerPos);

    this.gameState.triggerViralExCinematic({
      elapsedSeconds: this.gameState.getElapsedSeconds(),
      finalSuspicion: this.suspicion.getValue(),
      peakSuspicion: this.suspicion.getPeakValue(),
      hasNameTag: this.missions.hasDisguiseTag(),
      currentAct: this.missions.getCurrentAct(),
      sideQuestsCompleted: this.missions.getCompletedSideQuestsCount(),
      sideQuestsTotal: 4,
    });
  }

  /**
   * Tactile Micro-Interaction: 3-Option Fake Guestbook Name Picker at Reception Desk!
   */
  private openGuestbookModal(): void {
    if (!this.guestbookOverlayEl || this.guestbookModalOpen) return;
    if (document.pointerLockElement) document.exitPointerLock();
    this.guestbookModalOpen = true;
    this.sound.playUiClick();

    const tr = i18nStore.t();
    this.guestbookOverlayEl.innerHTML = `
      <div class="guestbook-card game-panel">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">${tr.guestbookTitle}</h2>
            <p class="modal-sub">${tr.guestbookSub}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-gb">✕</button>
        </div>
        <div class="guestbook-choice-list">
          ${tr.guestbookChoices
            .map(
              (ch, i) => `
            <button type="button" class="guestbook-choice-btn" data-idx="${i}">
              <span class="guestbook-choice-main">${i + 1}. "${ch.label}"</span>
              <span class="guestbook-choice-sub">${ch.sub}</span>
            </button>
          `,
            )
            .join('')}
        </div>
      </div>
    `;

    this.guestbookOverlayEl.querySelector('[data-act="close-gb"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.guestbookModalOpen = false;
      this.guestbookOverlayEl?.classList.remove('open');
    });

    this.guestbookOverlayEl.querySelectorAll('.guestbook-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.idx ?? 0);
        this.resolveGuestbookChoice(idx);
      });
    });

    this.guestbookOverlayEl.classList.add('open');
  }

  private resolveGuestbookChoice(idx: number): void {
    this.guestbookModalOpen = false;
    this.guestbookOverlayEl?.classList.remove('open');

    const tr = i18nStore.t();
    const choice = tr.guestbookChoices[idx] ?? tr.guestbookChoices[0];
    this.missions.consumeAmplopKosong();
    this.guestbookCleared = true;

    if (choice.outcome === 'smooth') {
      this.suspicion.setValue(0);
      this.sound.playBuffPositive();
      this.emotes.spawnBubble(choice.reply, 'good', this.receptionPos, 3.0);
      this.vfx.spawnComicPopup('✉️ 0% COOL!', 'good', this.playerPos);
      this.showToast(tr.toastAmplopOk);
    } else if (choice.outcome === 'risky') {
      const backfire = Math.random() < 0.25;
      if (backfire) {
        this.suspicion.addInstant(12);
        this.sound.playBuffPenalty();
        this.emotes.spawnBubble(choice.reply, 'warn', this.receptionPos, 3.0);
        this.vfx.spawnComicPopup(tr.comicCuriga(12), 'warn', this.playerPos);
        this.showToast(choice.reply);
      } else {
        this.suspicion.addInstant(-10);
        this.sound.playBuffPositive();
        this.emotes.spawnBubble(choice.reply, 'good', this.receptionPos, 3.0);
        this.vfx.spawnComicPopup(tr.comicCalm(-10), 'good', this.playerPos);
        this.showToast(tr.toastAmplopOk);
      }
    } else {
      this.suspicion.addInstant(22);
      this.sound.playBuffPenalty();
      this.cameraController.triggerShake(0.18, 0.28);
      this.emotes.spawnBubble(choice.reply, 'alert', this.receptionPos, 3.2);
      this.vfx.spawnComicPopup(tr.comicCuriga(22), 'alert', this.playerPos);
      this.showToast(choice.reply);
    }

    if (this.missions.markInfiltrated()) {
      this.showActBanner(2);
    }
    this.refreshMissionHud();
  }

  private showActBanner(act: CampaignAct): void {
    const meta = i18nStore.t().actTitles[act];
    this.showStoryBanner(meta.badge, meta.title, meta.mono, act === 4);
  }

  private showStoryBanner(badge: string, title: string, _mono: string, isTwistTone = false): void {
    // Route cleanly through single sleek top Toast Pill (ZERO overlapping center popups!)
    this.showToast(`${badge} — ${title}`, isTwistTone ? 'twist' : 'default');
  }

  private showClueBanner(tag: string, title: string, _body: string): void {
    this.showToast(`${tag}: ${title}`, 'good');
  }

  private applyBlackoutAtmosphere(active: boolean): void {
    this.builtMap.setBlackout(active);
    if (active) {
      // Dramatic dark blue-black emergency glow ("MATI LAMPU TOTAL")
      this.hemiLight.intensity = 0.08;
      this.hemiLight.color.setHex(0x1b2e5c);
      this.sunLight.intensity = 0.05;
      this.hallGlow.intensity = 0.04;
      this.carpetBounceLight.intensity = 0;
      this.stageGlow.intensity = 0.05;
      this.kitchenFluoroLight.intensity = 0.06;
      this.vipLuxuryLight.intensity = 0.04;
      this.vipZuppaSpot.intensity = 0.12;
      this.scene.background = new THREE.Color(0x060a16);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x060a16);
        this.scene.fog.density = 0.036;
      }
    } else {
      this.woFlashlight.visible = false;
      this.hemiLight.intensity = 0.78;
      this.hemiLight.color.setHex(0xffdfb0);
      this.sunLight.intensity = 1.55;
      this.hallGlow.color.setHex(0xffb347);
      this.hallGlow.intensity = 5.6;
      this.carpetBounceLight.intensity = 1.85;
      this.stageGlow.color.setHex(0xffc864);
      this.stageGlow.intensity = 5.2;
      this.kitchenFluoroLight.intensity = 5.4;
      this.vipLuxuryLight.intensity = 4.5;
      this.vipZuppaSpot.intensity = 6.8;
      this.scene.background = new THREE.Color(0xebd2ad);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0xe9cfa8);
        this.scene.fog.density = 0.0145;
      }
    }
  }

  private updateDiscoLighting(elapsed: number): void {
    const palette = [0xff2fd6, 0x00f0ff, 0xffd426]; // Magenta, Cyan, Gold!
    const beatStep = Math.floor(elapsed * 4.2);
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 14.0);
    for (let i = 0; i < this.discoLights.length; i++) {
      const dl = this.discoLights[i];
      dl.visible = true;
      dl.color.setHex(palette[(beatStep + i) % palette.length]);
      dl.intensity = 7.5 * pulse;
    }
    if (this.blackoutTimer <= 0 && !this.mpController.isBlackoutActive()) {
      this.hallGlow.color.setHex(palette[beatStep % palette.length]);
      this.hallGlow.intensity = 4.8 * pulse;
      this.stageGlow.color.setHex(palette[(beatStep + 1) % palette.length]);
      this.stageGlow.intensity = 4.4 * pulse;
    }
  }

  private resetDiscoLighting(): void {
    for (let i = 0; i < this.discoLights.length; i++) {
      this.discoLights[i].visible = false;
      this.discoLights[i].intensity = 0;
    }
    if (this.blackoutTimer <= 0 && !this.mpController.isBlackoutActive()) {
      this.hallGlow.color.setHex(0xffb347);
      this.hallGlow.intensity = 5.6;
      this.stageGlow.color.setHex(0xffc864);
      this.stageGlow.intensity = 5.2;
    }
  }

  private handleEmote(emoteId: TacticalEmoteId): void {
    if (this.mpModeActive) {
      this.handleMultiplayerEmote(emoteId);
      return;
    }
    if (
      !this.gameState.isPlaying() ||
      this.ai.isQteActive() ||
      this.guestbookModalOpen ||
      this.activeHidingSpot
    ) {
      return;
    }
    const tr = i18nStore.t();

    // Check MC Event B ("Lampu Sorot Tamu Beruntung!"): popping ANY Emote clears the Spotlight Challenge!
    this.eventDirector.notifyPlayerEmote();

    const npcPositions: Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }> = [];
    for (let i = 0; i < this.ambientNpcs.length; i++) {
      const g = this.ambientNpcs[i];
      npcPositions.push({ id: g.id, pos: g.rig.root.position, isGuard: false });
    }
    const aiAgents = this.ai.getAgentPositions();
    for (let i = 0; i < aiAgents.length; i++) {
      npcPositions.push(aiAgents[i]);
    }

    const outcome = this.emotes.triggerEmote(
      emoteId,
      {
        playerPos: this.playerPos,
        currentZone: this.currentZone,
        npcPositions,
        blowerPositions: this.blowerPositions,
      },
      this.playerRig.root,
    );

    if (!outcome.triggered) {
      this.sound.playUiClick();
      this.showToast(outcome.toastText);
      return;
    }

    if (emoteId === 'pose') {
      this.sound.playCameraShutter();
      // Bonus 2 Side Quest: "Selfie Nekat di Pelaminan" (Batik Tamu or Staff WO, not caught!)
      const d = this.disguise.getCurrent();
      if (
        !this.lastPlayerInWoCone &&
        (d === 'batik_tamu' || d === 'staff_wo') &&
        this.playerPos.distanceTo(this.pelaminanPromptPos) <= 4.2 &&
        this.missions.completeSideQuest('selfie_pelaminan')
      ) {
        this.sound.playTaskCompleteChime();
        this.vfx.spawnConfettiBurst(this.playerPos, 24);
        this.vfx.spawnComicPopup('📸 SELFIE BONUS!', 'gold', this.playerPos);
        this.showToast('⭐ Misi Bonus Selesai: Selfie Nekat di Pelaminan!', 'good');
        this.refreshMissionHud();
      }
    } else if (emoteId === 'nod') {
      this.triggerNearbyNpcCoolDown();
      if (outcome.suspicionDelta < 0) this.sound.playBuffPositive();
    } else if (emoteId === 'phone') {
      this.sound.playPhoneRingMumble();
    } else if (outcome.suspicionDelta < 0) {
      this.sound.playBuffPositive();
    } else if (outcome.suspicionDelta > 0) {
      this.sound.playBuffPenalty();
    } else {
      this.sound.playUiClick();
    }

    let finalDelta = outcome.suspicionDelta;
    // MC Event A ("Sesi Foto Bareng!"): 2x Emote Bluff Bonus when near Pelaminan!
    if (
      finalDelta < 0 &&
      this.eventDirector.isPhotoSessionActive() &&
      this.currentZone?.kind === 'pelaminan'
    ) {
      finalDelta *= 2;
    }

    if (finalDelta !== 0) {
      this.suspicion.addInstant(finalDelta);
      if (finalDelta < 0) {
        this.vfx.spawnComicPopup(tr.comicCalm(finalDelta), 'good', this.playerPos);
      } else {
        this.recentEmoteBlunderTimer = 3.5;
        this.cameraController.triggerShake(0.12, 0.2);
        this.vfx.spawnComicPopup(tr.comicCuriga(finalDelta), 'warn', this.playerPos);
      }
    }

    this.showToast(outcome.toastText);
  }

  private completeEscape(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    const tr = i18nStore.t();
    this.missions.markEscaped();
    this.refreshMissionHud();
    this.playerRig.setBodyVisible(true);
    this.viewModel.root.visible = false;
    this.cameraController.triggerShake(0.14, 0.25);

    const phase = this.gameState.triggerEscapeEnding({
      elapsedSeconds: this.gameState.getElapsedSeconds(),
      finalSuspicion: this.suspicion.getValue(),
      peakSuspicion: this.suspicion.getPeakValue(),
      hasNameTag: this.missions.hasDisguiseTag(),
      sideQuestsCompleted: this.missions.getCompletedSideQuestsCount(),
      sideQuestsTotal: 4,
    });

    const isSecret = phase === 'secret_win';
    this.sound.playWinFanfare(isSecret);
    this.emotes.spawnBubble(
      isSecret ? tr.bubbleSecret : tr.bubbleWin,
      'good',
      this.playerRig.root,
      4.0,
    );
  }

  private equipHandheldProp(itemType: ItemType): void {
    if (itemType === 'none') {
      if (this.equippedMesh) {
        this.equippedMesh.visible = false;
        this.playerRig.heldItemSocket.remove(this.equippedMesh);
        this.equippedMesh = null;
      }
      this.playerRig.clearHeldItem();
      this.equippedItemType = 'none';
      return;
    }

    if (this.equippedItemType === itemType && this.equippedMesh) return;
    if (this.equippedMesh) {
      this.equippedMesh.visible = false;
      this.playerRig.heldItemSocket.remove(this.equippedMesh);
      this.equippedMesh = null;
    }
    this.playerRig.clearHeldItem();

    let prop: THREE.Group | null = null;
    if (itemType === 'food_plate') {
      prop = createProp('food_plate');
      prop.scale.setScalar(0.5);
      prop.position.set(0.02, -0.02, 0.08);
    } else if (itemType === 'sirup_glass') {
      prop = createProp('sirup_glass');
      prop.scale.setScalar(0.48);
      prop.position.set(0.0, -0.05, 0.05);
    } else if (itemType === 'zuppa_soup') {
      prop = createProp('zuppa_soup_bowl');
      prop.scale.setScalar(0.52);
      prop.position.set(0.02, -0.02, 0.08);
    } else if (itemType === 'kresek_loot') {
      prop = createProp('kresek_loot');
      prop.scale.setScalar(0.5);
      prop.position.set(0.0, -0.22, 0.02);
    }

    if (prop) {
      this.playerRig.heldItemSocket.add(prop);
      this.equippedMesh = prop;
      this.equippedItemType = itemType;
    } else {
      this.equippedItemType = 'none';
    }
  }

  private attachDisguiseBadgeToChest(): void {
    if (this.playerRig.torso.getObjectByName('budi_disguise_badge')) return;
    const badge = createProp('name_tag_item');
    badge.name = 'budi_disguise_badge';
    badge.scale.setScalar(0.32);
    badge.position.set(0.13, 0.28, 0.265);
    badge.rotation.y = -0.22;
    badge.visible = this.cameraController.getMode() === 'tps';
    this.playerRig.torso.add(badge);
  }

  private distanceTo(point?: Vec3): number {
    if (!point) return Infinity;
    return Math.hypot(point.x - this.playerPos.x, point.z - this.playerPos.z);
  }

  private mountGameHud(): void {
    const hud = document.createElement('div');
    hud.className = 'game-hud-layer';

    const crosshair = document.createElement('div');
    crosshair.className = 'fps-crosshair';
    this.crosshairEl = crosshair;
    hud.appendChild(crosshair);

    // TOP-LEFT: Compact Priority Objective + Live Directional Compass + Expandable Checklist
    const missionWidget = document.createElement('div');
    missionWidget.className = 'mission-widget';
    missionWidget.innerHTML = `
      <button type="button" class="mission-priority-pill">
        <span class="compass-badge" title="Compass to Objective">
          <span class="compass-arrow">▲</span>
        </span>
        <span class="priority-meta">
          <span class="priority-top-row">
            <span class="m-header-txt">Misi</span>
            <span class="priority-progress-chip">0/4</span>
          </span>
          <span class="priority-label">🍢 Cicipi Sate Ayam</span>
        </span>
        <span class="priority-caret">▾</span>
      </button>
      <div class="mission-drawer">
        <div class="mission-drawer-head">
          <span>📋 Checklist</span>
          <span class="pocket-tag">✉️ Amplop</span>
        </div>
        <ul class="mission-list"></ul>
        <div class="mission-side-divider">
          <span>⭐ Misi Bonus</span>
          <span class="mission-side-count">0/4</span>
        </div>
        <ul class="mission-side-list"></ul>
      </div>
    `;
    const pillBtn = missionWidget.querySelector('.mission-priority-pill') as HTMLButtonElement;
    pillBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    pillBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.playUiClick();
      missionWidget.classList.toggle('expanded');
    });

    this.missionWidgetEl = missionWidget;
    this.priorityPillEl = pillBtn;
    this.compassArrowEl = missionWidget.querySelector('.compass-arrow') as HTMLSpanElement;
    this.priorityProgressEl = missionWidget.querySelector('.priority-progress-chip') as HTMLSpanElement;
    this.priorityLabelEl = missionWidget.querySelector('.priority-label') as HTMLSpanElement;
    this.missionHeaderEl = missionWidget.querySelector('.m-header-txt') as HTMLSpanElement;
    this.missionListEl = missionWidget.querySelector('.mission-list') as HTMLUListElement;
    this.missionSideListEl = missionWidget.querySelector('.mission-side-list') as HTMLUListElement;
    this.missionSideCountEl = missionWidget.querySelector('.mission-side-count') as HTMLSpanElement;
    hud.appendChild(missionWidget);

    // TOP-CENTER: Chunky Suspicion Meter + Reactive Expressive Budi Face Badge + Zone Pill + Buffs
    const susCluster = document.createElement('div');
    susCluster.className = 'suspicion-cluster';

    const susShell = document.createElement('div');
    susShell.className = 'suspicion-bar-shell';
    susShell.innerHTML = `
      <div class="budi-mood-face">😎</div>
      <div class="suspicion-meter-col">
        <div class="suspicion-row">
          <span class="sus-title">Kecurigaan</span>
          <span class="sus-text">Play It Cool • 0%</span>
        </div>
        <div class="suspicion-track">
          <div class="suspicion-fill"></div>
        </div>
      </div>
    `;
    this.suspicionShellEl = susShell;
    this.budiMoodFaceEl = susShell.querySelector('.budi-mood-face') as HTMLDivElement;
    this.suspicionTitleEl = susShell.querySelector('.sus-title') as HTMLSpanElement;
    this.suspicionFillEl = susShell.querySelector('.suspicion-fill') as HTMLDivElement;
    this.suspicionTextEl = susShell.querySelector('.sus-text') as HTMLSpanElement;

    const zonePill = document.createElement('div');
    zonePill.className = 'zone-pill';
    this.zonePillEl = zonePill;

    const buffChips = document.createElement('div');
    buffChips.className = 'buff-chips';
    this.buffChipsEl = buffChips;

    susCluster.append(susShell, zonePill, buffChips);
    hud.appendChild(susCluster);

    // TOP-RIGHT: Compact Tactile Circular Utility Icons (+ ?debug=1 perf pill)
    const rightControls = document.createElement('div');
    rightControls.className = 'top-right-controls';

    if (this.showPerfDebug) {
      const perf = document.createElement('span');
      perf.className = 'perf-badge';
      perf.textContent = '60 FPS • 0 DC';
      this.perfBadgeEl = perf;
      rightControls.appendChild(perf);
    }

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'tactile-btn icon-round-btn';
    muteBtn.title = 'Audio';
    muteBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.toggleMute();
      this.refreshHudStaticLabels();
    });
    this.hudMuteBtn = muteBtn;

    const langBtn = document.createElement('button');
    langBtn.type = 'button';
    langBtn.className = 'tactile-btn icon-round-btn';
    langBtn.style.fontSize = '13px';
    langBtn.title = 'Language';
    langBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.playUiClick();
      i18nStore.toggleLang();
    });
    this.hudLangBtn = langBtn;

    const qualBtn = document.createElement('button');
    qualBtn.type = 'button';
    qualBtn.className = 'tactile-btn icon-round-btn';
    qualBtn.title = 'Graphics Quality';
    qualBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.playUiClick();
      const next: GraphicsQuality =
        i18nStore.getGraphicsQuality() === 'high' ? 'low' : 'high';
      i18nStore.setGraphicsQuality(next);
      this.applyGraphicsQuality(next);
    });
    this.hudQualBtn = qualBtn;

    const fullscreenBtn = document.createElement('button');
    fullscreenBtn.type = 'button';
    fullscreenBtn.className = 'tactile-btn icon-round-btn';
    fullscreenBtn.title = 'Fullscreen';
    fullscreenBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.playUiClick();
      this.toggleFullscreen();
    });
    this.hudFullscreenBtn = fullscreenBtn;

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'tactile-btn icon-round-btn coral';
    menuBtn.title = 'Main Menu';
    menuBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.playUiClick();
      this.returnToMainMenu();
    });
    this.hudMenuBtn = menuBtn;

    rightControls.append(muteBtn, langBtn, qualBtn, fullscreenBtn, menuBtn);
    hud.appendChild(rightControls);

    // Phase 7: Multiplayer Mabar HUD Container (Role, Round Timer, Whistle Charges / 4 Heist Tasks, Mimic Toggle)
    const mpHud = document.createElement('div');
    mpHud.className = 'mp-hud-shell';
    mpHud.style.display = 'none';
    hud.appendChild(mpHud);
    this.mpHudEl = mpHud;

    // Compact Top-Left Mabar Action Stack (Mimic / Pocket / WO Detective / Quick-Chat Icon)
    const mpLeftStack = document.createElement('div');
    mpLeftStack.className = 'mp-left-action-stack';

    const mpMimicBtn = document.createElement('button');
    mpMimicBtn.type = 'button';
    mpMimicBtn.className = 'tactile-btn mp-mimic-toggle-btn';
    mpMimicBtn.style.display = 'none';
    mpMimicBtn.innerHTML = `${GameIcons.disguise}<span>Jalan Santai [C]</span>`;
    mpMimicBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.handleToggleMimic();
    });
    this.mpMimicBtnEl = mpMimicBtn;

    const mpPocketBtn = document.createElement('button');
    mpPocketBtn.type = 'button';
    mpPocketBtn.className = 'tactile-btn mp-pocket-toggle-btn';
    mpPocketBtn.style.display = 'none';
    mpPocketBtn.innerHTML = `${GameIcons.pocket}<span>Sembunyikan [F]</span>`;
    mpPocketBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.handleTogglePocketLoot();
    });
    this.mpPocketBtnEl = mpPocketBtn;

    const mpFakeNoiseBtn = document.createElement('button');
    mpFakeNoiseBtn.type = 'button';
    mpFakeNoiseBtn.className = 'tactile-btn mp-pocket-toggle-btn mp-fake-noise-btn';
    mpFakeNoiseBtn.style.display = 'none';
    mpFakeNoiseBtn.innerHTML = `${GameIcons.noiseLure}<span>Lempar Piring [G]</span>`;
    mpFakeNoiseBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.handleFakeNoiseLure();
    });
    this.mpFakeNoiseBtnEl = mpFakeNoiseBtn;

    const mpDetectiveBtn = document.createElement('button');
    mpDetectiveBtn.type = 'button';
    mpDetectiveBtn.className = 'tactile-btn gold mp-detective-btn';
    mpDetectiveBtn.style.display = 'none';
    mpDetectiveBtn.innerHTML = `${GameIcons.detective}<span>Tanya Saksi [Q]</span>`;
    mpDetectiveBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.handleWoDetectiveScan();
    });
    this.mpDetectiveBtnEl = mpDetectiveBtn;

    // Compact Quick-Chat icon + toggleable 4-line popover (Keys 5-8 also work directly!)
    const mpQuickChatShell = document.createElement('div');
    mpQuickChatShell.className = 'mp-quickchat-shell';
    mpQuickChatShell.style.display = 'none';
    mpQuickChatShell.innerHTML = `
      <button type="button" class="tactile-btn mp-quickchat-trigger" title="Quick Chat (Keys 5-8)">${GameIcons.quickChat}</button>
      <div class="mp-quickchat-popover">
        ${MP_QUICK_CHAT_LINES.map(
          (line, idx) =>
            `<button type="button" class="tactile-btn mp-qc-item" data-qc="${idx}"><span class="mp-qc-key">${idx + 5}</span> ${line}</button>`,
        ).join('')}
      </div>
    `;
    const qcTrigger = mpQuickChatShell.querySelector('.mp-quickchat-trigger') as HTMLButtonElement;
    qcTrigger.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.sound.playUiClick();
      this.mpQuickChatMenuOpen = !this.mpQuickChatMenuOpen;
      mpQuickChatShell.classList.toggle('open', this.mpQuickChatMenuOpen);
    });
    mpQuickChatShell.querySelectorAll('.mp-qc-item').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const idx = Number((btn as HTMLElement).dataset.qc ?? 0);
        this.handleQuickChat(idx);
        this.mpQuickChatMenuOpen = false;
        mpQuickChatShell.classList.remove('open');
      });
    });
    this.mpQuickChatShellEl = mpQuickChatShell;

    mpLeftStack.append(mpMimicBtn, mpPocketBtn, mpFakeNoiseBtn, mpDetectiveBtn, mpQuickChatShell);
    hud.appendChild(mpLeftStack);

    const mpBanner = document.createElement('div');
    mpBanner.className = 'mp-status-banner';
    mpBanner.style.display = 'none';
    hud.appendChild(mpBanner);
    this.mpStatusBannerEl = mpBanner;

    const mpDangerVignette = document.createElement('div');
    mpDangerVignette.className = 'mp-danger-vignette';
    mpDangerVignette.style.opacity = '0';
    hud.appendChild(mpDangerVignette);
    this.mpDangerVignetteEl = mpDangerVignette;

    // Floating Comic Toast Banner
    const toast = document.createElement('div');
    toast.className = 'game-toast';
    this.toastEl = toast;
    hud.appendChild(toast);

    // Phase 6A: Hiding Spot FPS Peek-Through Overlay + Readable Clue Banner
    const hidePeek = document.createElement('div');
    hidePeek.className = 'hide-peek-overlay kind-booth';
    hidePeek.innerHTML = `<div class="hide-peek-badge">🫣 Bersembunyi • Tekan [E] / Interact untuk Keluar</div>`;
    document.body.appendChild(hidePeek);
    this.hidePeekOverlayEl = hidePeek;

    const clueBanner = document.createElement('div');
    clueBanner.className = 'clue-banner';
    document.body.appendChild(clueBanner);
    this.clueBannerEl = clueBanner;

    // Phase 6B: Story Act Banner, Fake Guestbook Modal, and 3.0s Radial Hold Ring!
    const storyBanner = document.createElement('div');
    storyBanner.className = 'story-act-banner';
    document.body.appendChild(storyBanner);
    this.storyBannerEl = storyBanner;

    const guestbookOverlay = document.createElement('div');
    guestbookOverlay.className = 'guestbook-overlay';
    document.body.appendChild(guestbookOverlay);
    this.guestbookOverlayEl = guestbookOverlay;

    const holdRing = document.createElement('div');
    holdRing.className = 'hold-ring-shell';
    holdRing.innerHTML = `
      <svg viewBox="0 0 88 88" class="hold-ring-svg">
        <circle cx="44" cy="44" r="36" class="hold-ring-bg"></circle>
        <circle cx="44" cy="44" r="36" class="hold-ring-fill"></circle>
      </svg>
      <span class="hold-ring-pct">0%</span>
      <div class="hold-ring-label"></div>
    `;
    document.body.appendChild(holdRing);
    this.holdRingShellEl = holdRing;
    this.holdRingFillEl = holdRing.querySelector('.hold-ring-fill') as SVGCircleElement;
    this.holdRingPctEl = holdRing.querySelector('.hold-ring-pct') as HTMLSpanElement;
    this.holdRingLabelEl = holdRing.querySelector('.hold-ring-label') as HTMLDivElement;

    // Stage 1: MERONTA! Wiggle Struggle Bar + Chunky Mobile-Friendly Tap Button
    const meronta = document.createElement('div');
    meronta.className = 'meronta-overlay';
    meronta.innerHTML = `
      <div class="meronta-card">
        <div class="meronta-header">
          <span>🚨 DIGENDONG STAFF WO!</span>
          <span class="meronta-pct">0%</span>
        </div>
        <div class="meronta-track"><div class="meronta-fill"></div></div>
        <button type="button" class="meronta-tap-btn">
          ${GameIcons.struggle}
          <span>MERONTA! (Tap / SPACE)</span>
        </button>
        <span class="meronta-sub">Tap cepat sebelum sampai Pos Satpam!</span>
      </div>
    `;
    const mTapBtn = meronta.querySelector('.meronta-tap-btn') as HTMLButtonElement;
    mTapBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      mTapBtn.classList.add('pressed');
      if (this.mpModeActive) {
        this.mpController.tapLocalStruggle();
      } else {
        this.tapSoloStruggle();
      }
    });
    mTapBtn.addEventListener('pointerup', () => mTapBtn.classList.remove('pressed'));
    mTapBtn.addEventListener('pointercancel', () => mTapBtn.classList.remove('pressed'));
    document.body.appendChild(meronta);
    this.merontaOverlayEl = meronta;
    this.merontaFillEl = meronta.querySelector('.meronta-fill') as HTMLDivElement;
    this.merontaPctEl = meronta.querySelector('.meronta-pct') as HTMLSpanElement;
    this.merontaTapBtnEl = mTapBtn;

    // Stage 3: 3-Stage Tusuk Sate Timing Skill-Check Ring Overlay
    const lockpick = document.createElement('div');
    lockpick.className = 'lockpick-overlay';
    lockpick.innerHTML = `
      <div class="lockpick-card">
        <button type="button" class="lockpick-close-btn" aria-label="Tutup">✕</button>
        <div class="lockpick-title">${GameIcons.lockpick}<span>CONGKEL GEMBOK (Tusuk Sate)</span></div>
        <div class="lockpick-pins">
          <span class="lockpick-pin" data-pin="0">1</span>
          <span class="lockpick-pin" data-pin="1">2</span>
          <span class="lockpick-pin" data-pin="2">3</span>
        </div>
        <div class="lockpick-dial-wrap">
          <svg viewBox="0 0 180 180" class="lockpick-svg">
            <circle cx="90" cy="90" r="70" class="lockpick-track-ring"></circle>
            <circle cx="90" cy="90" r="70" class="lockpick-zone-arc" transform="rotate(-90 90 90)"></circle>
            <g class="lockpick-needle-group">
              <line x1="90" y1="90" x2="90" y2="12" stroke="#3B2314" stroke-width="7" stroke-linecap="round"></line>
              <line x1="90" y1="90" x2="90" y2="14" stroke="#FFD65A" stroke-width="3.5" stroke-linecap="round"></line>
              <circle cx="90" cy="18" r="5" fill="#FF7A6B" stroke="#3B2314" stroke-width="2"></circle>
            </g>
          </svg>
          <div class="lockpick-center-icon">${GameIcons.lockpick}</div>
        </div>
        <button type="button" class="lockpick-hit-btn">
          ${GameIcons.lockpick}
          <span>CONGKEL! (Tap / SPACE)</span>
        </button>
        <div class="lockpick-hint">Tekan tepat di zona hijau 3x • Meleset = KLANG! (WO dengar!)</div>
      </div>
    `;
    const lpClose = lockpick.querySelector('.lockpick-close-btn') as HTMLButtonElement;
    lpClose.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closeLockpickMiniGame();
    });
    const lpHit = lockpick.querySelector('.lockpick-hit-btn') as HTMLButtonElement;
    lpHit.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.handleLockpickAttempt();
    });
    document.body.appendChild(lockpick);
    this.lockpickOverlayEl = lockpick;
    this.lockpickCardEl = lockpick.querySelector('.lockpick-card') as HTMLDivElement;
    this.lockpickZoneArcEl = lockpick.querySelector('.lockpick-zone-arc') as SVGCircleElement;
    this.lockpickNeedleEl = lockpick.querySelector('.lockpick-needle-group') as SVGGElement;
    this.lockpickPinEls = Array.from(lockpick.querySelectorAll('.lockpick-pin'));

    // WO Golden Directional Carry Beacon & Noise Ping Pill
    const woBeacon = document.createElement('div');
    woBeacon.className = 'wo-beacon-pill';
    woBeacon.innerHTML = `<span class="wo-beacon-arrow">▲</span><span class="wo-beacon-text">Antar ke POS SATPAM</span>`;
    document.body.appendChild(woBeacon);
    this.woBeaconEl = woBeacon;
    this.woBeaconArrowEl = woBeacon.querySelector('.wo-beacon-arrow') as HTMLSpanElement;
    this.woBeaconTextEl = woBeacon.querySelector('.wo-beacon-text') as HTMLSpanElement;

    // DBD-style Staff WO blind overlay (6s headstart / 3s post-struggle dizzy)
    this.blindOverlay = new BlindOverlay(document.body);

    document.body.appendChild(hud);
    this.hudRoot = hud;
    this.refreshHudStaticLabels();
  }

  private refreshHudStaticLabels(): void {
    const tr = i18nStore.t();
    const lang = i18nStore.getLang();
    const q = i18nStore.getGraphicsQuality();

    const actLabel = lang === 'id' ? `BABAK ${this.missions.getCurrentAct()}/4` : `ACT ${this.missions.getCurrentAct()}/4`;
    if (this.missionHeaderEl) this.missionHeaderEl.textContent = actLabel;
    if (this.suspicionTitleEl) this.suspicionTitleEl.textContent = tr.suspicionTitle;
    if (this.hudMuteBtn) {
      this.hudMuteBtn.innerHTML = this.sound.isMuted() ? GameIcons.soundOff : GameIcons.soundOn;
    }
    if (this.hudLangBtn) this.hudLangBtn.textContent = lang === 'id' ? 'ID' : 'EN';
    if (this.hudQualBtn) {
      this.hudQualBtn.innerHTML = q === 'high' ? GameIcons.qualityHigh : GameIcons.qualityLow;
    }
    if (this.hudFullscreenBtn) {
      const isFs = Boolean(document.fullscreenElement);
      this.hudFullscreenBtn.innerHTML = isFs ? GameIcons.exitFullscreen : GameIcons.fullscreen;
    }
    if (this.hudMenuBtn) this.hudMenuBtn.innerHTML = GameIcons.home;
    const hideBadge = this.hidePeekOverlayEl?.querySelector('.hide-peek-badge');
    if (hideBadge) {
      hideBadge.textContent =
        lang === 'id'
          ? '🫣 Bersembunyi • Tekan [E] / Interact untuk Keluar'
          : '🫣 Hiding • Press [E] / Interact to Exit';
    }
  }

  private refreshMissionHud(): void {
    const tr = i18nStore.t();
    const snap = this.missions.getSnapshot();

    // Determine next active priority objective in the current Act for the compact Top-Left pill & live compass!
    const doneCount = snap.objectives.filter((o) => o.completed).length;
    const nextPriority =
      snap.objectives.find((o) => !o.completed && !o.locked) ??
      snap.objectives[snap.objectives.length - 1];
    this.currentPriorityId = nextPriority.id;

    if (this.missionHeaderEl) {
      this.missionHeaderEl.textContent =
        i18nStore.getLang() === 'id' ? `BABAK ${snap.act}/4` : `ACT ${snap.act}/4`;
    }
    if (this.priorityProgressEl) {
      this.priorityProgressEl.textContent = snap.canEscapeNow
        ? 'EXIT!'
        : `${doneCount}/${snap.objectives.length}`;
    }
    if (this.priorityLabelEl) {
      this.priorityLabelEl.textContent = `${nextPriority.icon} ${nextPriority.label}`;
    }
    if (this.priorityPillEl) {
      this.priorityPillEl.classList.toggle('escape-ready', snap.canEscapeNow);
    }

    const pocketTag = this.hudRoot?.querySelector('.pocket-tag');
    if (pocketTag) {
      const parts: string[] = [];
      if (snap.hasAmplopKosong) parts.push(tr.pocketAmplop);
      if (snap.hasNameTagPanitia) parts.push(tr.pocketPanitia);
      pocketTag.textContent = parts.length > 0 ? parts.join(' • ') : tr.pocketEmpty;
    }

    if (!this.missionListEl) return;
    this.missionListEl.innerHTML = snap.objectives
      .map((o) => {
        const cls = o.completed ? 'done' : o.locked ? 'locked' : '';
        const mark = o.completed ? '✓' : o.locked ? '🔒' : '○';
        return `<li class="mission-item ${cls}"><span>${o.icon} ${o.label}</span><span>${mark}</span></li>`;
      })
      .join('');

    if (this.missionSideCountEl) {
      this.missionSideCountEl.textContent = `${snap.sideQuestsCompletedCount}/${snap.sideQuests.length}`;
    }
    if (this.missionSideListEl) {
      this.missionSideListEl.innerHTML = snap.sideQuests
        .map((sq) => {
          const cls = sq.completed ? 'done' : '';
          const mark = sq.completed ? '★' : '☆';
          return `<li class="mission-side-item ${cls}" title="${sq.desc}"><span>${sq.title}</span><span>${mark}</span></li>`;
        })
        .join('');
    }
  }

  private refreshBuffChips(isEatingNow: boolean): void {
    if (!this.buffChipsEl) return;
    const tr = i18nStore.t();
    const snap = this.missions.getSnapshot();
    const unit = i18nStore.getLang() === 'id' ? 'd' : 's';
    const chips: string[] = [];

    if (this.soloTimesJailed === 1 && this.soloPrisonerStatus === 'FREE') {
      chips.push(`<span class="hud-buronan-badge">🔥 BURONAN (Kesempatan Terakhir!)</span>`);
    }
    if (this.soloSpeedBoostTimer > 0.1) {
      chips.push(`<span class="buff-chip good">⚡ KABUR BOOST ${Math.ceil(this.soloSpeedBoostTimer)}${unit}</span>`);
    }
    if (this.organRemixTimer > 0.1) {
      chips.push(
        `<span class="buff-chip good">🔊 KOPLO REMIX ${Math.ceil(this.organRemixTimer)}${unit}</span>`,
      );
    }
    if (this.blackoutTimer > 0.1) {
      chips.push(
        `<span class="buff-chip alert">${tr.buffBlackout} ${Math.ceil(this.blackoutTimer)}${unit}</span>`,
      );
    }
    if (this.activeHidingSpot && !this.hideCaught) {
      chips.push(`<span class="buff-chip good">${tr.buffHidden}</span>`);
    }
    if (snap.woHighAlert) {
      chips.push(`<span class="buff-chip alert">${tr.buffWoAlert}</span>`);
    }
    if (snap.hasNameTagPanitia) {
      chips.push(`<span class="buff-chip good">${tr.buffTag}</span>`);
    }
    if (snap.plateEatRemaining > 0.1) {
      chips.push(
        `<span class="buff-chip good">${isEatingNow ? tr.buffEating : tr.buffPlate} ${Math.ceil(snap.plateEatRemaining)}${unit}</span>`,
      );
    }
    if (snap.sirupShieldRemaining > 0.1) {
      chips.push(
        `<span class="buff-chip good">${tr.buffSirup} ${Math.ceil(snap.sirupShieldRemaining)}${unit}</span>`,
      );
    }
    if (this.emotes.isFakeCalling()) {
      chips.push(
        `<span class="buff-chip good">${tr.buffFakeCall} ${Math.ceil(this.emotes.getFakeCallRemaining())}${unit}</span>`,
      );
    }
    if (this.emotes.hasCoolDownBuff()) {
      chips.push(
        `<span class="buff-chip good">${tr.buffFan} ${Math.ceil(this.emotes.getCoolDownBuffRemaining())}${unit}</span>`,
      );
    }

    const html = chips.join('');
    if (this.buffChipsEl.innerHTML !== html) {
      this.buffChipsEl.innerHTML = html;
    }
  }

  private showToast(message: string, tone: 'default' | 'good' | 'twist' = 'default'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('tone-good', tone === 'good');
    this.toastEl.classList.toggle('tone-twist', tone === 'twist');
    this.toastEl.classList.add('visible');
    this.toastTimer = 3.4;
  }

  private updateTelemetry(dt: number): void {
    if (!this.perfBadgeEl) return;
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      const calls = this.renderer.info.render.calls;
      this.perfBadgeEl.textContent = `${fps} FPS • ${calls} DC`;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  }

  // ============================================================================
  // PHASE 7: ONLINE ASYMMETRIC MULTIPLAYER ("MODE MABAR: WO vs PENYUSUP")
  // ============================================================================

  private prepareMultiplayerStage(): void {
    this.sound.unlock();
    this.emotes.reset();
    this.eventDirector.reset();
    this.vfx.resetAllSparkles();
    this.applyBlackoutAtmosphere(false);
    this.resetDiscoLighting();
    this.woFlashlight.visible = false;
    this.sound.setRemixMode(false);
    this.activeHidingSpot = null;
    this.hideCaught = false;
    this.holdTargetPickup = null;
    this.holdProgress = 0;
    this.mpRescueProgress = 0;
    this.mpSouvenirProgress = 0;
    this.mpPickpocketTargetId = null;
    this.mpPickpocketProgress = 0;
    this.mpHitStopTimer = 0;
    this.resetCarryAndJailUiState();
    this.mpLocalEmoteAnim = null;
    this.mpLocalEmoteTimer = 0;
    this.mpLastHudRenderKey = '';
    this.syncHoldRingUi(false, 0, '');
    this.hidePeekOverlayEl?.classList.remove('open');
    if (this.lockdownBarrierMesh) this.lockdownBarrierMesh.visible = false;
    if (this.viralSpotlightMesh) this.viralSpotlightMesh.visible = false;

    // Hide Solo Budi, Solo ambient NPCs, and Solo AI enemies during Mabar round
    this.playerRig.root.visible = false;
    for (let i = 0; i < this.ambientNpcs.length; i++) {
      this.ambientNpcs[i].rig.root.visible = false;
    }
    this.ai.setVisible(false);

    // Ensure all heist pickups are freshly available on the venue
    for (let i = 0; i < this.builtMap.pickups.length; i++) {
      const p = this.builtMap.pickups[i];
      p.collected = false;
      p.mesh.visible = true;
      p.halo.visible = true;
    }

    // Swap HUD from Solo widgets to Multiplayer widgets
    this.mpModeActive = true;
    this.mainMenu.hide();
    this.mpLobby.hide();
    this.mpLobby.hideResult();
    this.setGameplayHudVisible(true);
    if (this.missionWidgetEl) this.missionWidgetEl.style.display = 'none';
    if (this.suspicionShellEl) this.suspicionShellEl.style.display = 'none';
    if (this.buffChipsEl) this.buffChipsEl.style.display = 'none';
    if (this.mpHudEl) this.mpHudEl.style.display = 'flex';

    this.input.setVisible(true);
    this.input.setEnabled(true);

    const isFps = this.cameraController.getMode() === 'fps';
    this.input.setCameraModeLabel(this.cameraController.getMode());
    if (this.crosshairEl) {
      this.crosshairEl.style.display = isFps ? 'block' : 'none';
    }
  }

  private startMultiplayerOnlineRound(packet: MpMatchStartPacket): void {
    this.lastOfflinePracticeConfig = null;
    this.prepareMultiplayerStage();
    const isFps = this.cameraController.getMode() === 'fps';
    this.mpController.startOnlineMatch(packet, isFps);
  }

  private startMultiplayerOfflinePractice(
    role: MpRole,
    duration: MpMatchDurationMinutes,
    nickname: string,
  ): void {
    this.lastOfflinePracticeConfig = { role, duration, nickname };
    this.prepareMultiplayerStage();
    const isFps = this.cameraController.getMode() === 'fps';
    this.mpController.startOfflinePractice(role, duration, nickname, isFps);
  }

  private exitMultiplayerMode(disconnectChannel: boolean): void {
    if (this.mpModeActive) {
      this.mpModeActive = false;
      this.mpHitStopTimer = 0;
      this.mpController.stopAndCleanup();
      this.syncHoldRingUi(false, 0, '');
      this.resetCarryAndJailUiState();
      this.mpPickpocketTargetId = null;
      this.mpPickpocketProgress = 0;
      this.applyBlackoutAtmosphere(false);
      this.resetDiscoLighting();
      this.woFlashlight.visible = false;
      this.sound.setRemixMode(false);

      // Restore Solo rigs & Solo HUD containers
      this.playerRig.root.visible = true;
      for (let i = 0; i < this.ambientNpcs.length; i++) {
        this.ambientNpcs[i].rig.root.visible = true;
      }
      this.ai.setVisible(true);

      if (this.missionWidgetEl) this.missionWidgetEl.style.display = '';
      if (this.suspicionShellEl) this.suspicionShellEl.style.display = '';
      if (this.buffChipsEl) this.buffChipsEl.style.display = '';
      if (this.mpHudEl) this.mpHudEl.style.display = 'none';
      if (this.mpMimicBtnEl) this.mpMimicBtnEl.style.display = 'none';
      if (this.mpPocketBtnEl) this.mpPocketBtnEl.style.display = 'none';
      if (this.mpFakeNoiseBtnEl) this.mpFakeNoiseBtnEl.style.display = 'none';
      this.blindOverlay?.update(null, 0, 0);
      this.vfx.updateCarryArrow(false, this.playerPos, this.playerPos, 0);
      this.mpSouvenirProgress = 0;
      if (this.mpDetectiveBtnEl) this.mpDetectiveBtnEl.style.display = 'none';
      if (this.mpQuickChatShellEl) {
        this.mpQuickChatShellEl.style.display = 'none';
        this.mpQuickChatShellEl.classList.remove('open');
        this.mpQuickChatMenuOpen = false;
      }
      if (this.mpStatusBannerEl) this.mpStatusBannerEl.style.display = 'none';
      if (this.mpDangerVignetteEl) this.mpDangerVignetteEl.style.opacity = '0';
    }

    if (disconnectChannel) {
      void this.mpSync.disconnect();
    }
  }

  private handleMpMatchEnded(packet: MpMatchEndPacket, isOfflinePractice: boolean): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.input.setEnabled(false);
    this.syncHoldRingUi(false, 0, '');
    this.resetCarryAndJailUiState();
    this.mpLobby.showMatchResult(packet, isOfflinePractice);
  }

  private handleReturnToMpLobby(): void {
    if (this.lastOfflinePracticeConfig && this.mpController.isOfflinePractice()) {
      const cfg = this.lastOfflinePracticeConfig;
      this.startMultiplayerOfflinePractice(cfg.role, cfg.duration, cfg.nickname);
      return;
    }

    this.exitMultiplayerMode(false);
    this.setGameplayHudVisible(false);
    this.input.setVisible(false);
    this.positionBudiForMenuShowcase();
    this.viewModel.root.visible = false;
    this.mpLobby.openInRoom();
  }

  private handleToggleMimic(): void {
    if (!this.mpModeActive) return;
    this.mpController.toggleMimicMode();
  }

  private handleWoDetectiveScan(): void {
    if (!this.mpModeActive) return;
    this.mpController.triggerWoDetectiveScan(this.playerPos);
  }

  private handleTogglePocketLoot(): void {
    if (!this.mpModeActive) return;
    this.mpController.togglePocketLoot();
  }

  private handleFakeNoiseLure(): void {
    if (!this.mpModeActive) return;
    this.mpController.triggerFakeNoiseLure(this.playerPos);
  }

  private handleQuickChat(msgIdx: number): void {
    if (!this.mpModeActive) return;
    this.mpController.triggerQuickChat(msgIdx);
  }

  private handleMultiplayerInteractTap(): void {
    if (!this.mpModeActive || !this.mpController.isActive()) return;

    if (this.lockpickActive) {
      this.handleLockpickAttempt();
      return;
    }

    const role = this.mpController.getLocalRole();
    if (role === 'wo') {
      this.mpController.triggerWoCatchWhistle(this.playerPos, this.cameraController.getYaw());
      return;
    }

    const pStatus = this.mpController.getLocalPrisonerStatus();
    if (pStatus === 'CARRIED') {
      this.mpController.tapLocalStruggle();
      return;
    }

    if (pStatus === 'JAILED') {
      if (this.mpController.canUseSoloLockpick(this.playerPos)) {
        this.openLockpickMiniGame();
      } else {
        this.mpController.triggerLocalGateBang();
      }
      return;
    }

    // 0. If currently seated in a wedding chair, stand up cleanly!
    if (this.mpController.isLocalSeated()) {
      this.mpController.standUpFromChair(true);
      return;
    }

    // 0b. Stage 1 Teammate Rescue Assist: Splash Es Sirup / Food Plate onto a carrying WO (<= 2.8m)!
    if (this.mpController.findSplashRescueTarget(this.playerPos)) {
      this.mpController.triggerSplashRescue(this.playerPos);
      return;
    }

    // 0c. Stage 2 Silent Key Pickpocket hint (Hold 1.8s behind WO!)
    if (this.mpController.findPickpocketTargetWo(this.playerPos)) {
      this.showToast('🔑 Tahan [E] / Interact (1.8d) di belakang WO untuk copet kunci diam-diam!');
      return;
    }

    // 1. Escape via Gapura Janur OR Pintu Darurat when 4/6 objectives are done!
    if (this.isAtMpEscapeExit(2.75) && this.mpController.areAllTasksCompleted()) {
      this.mpController.reportLocalEscape();
      return;
    }

    // 2. Sabotage Panel Listrik (Fuse Box) or Organ Tunggal Stage!
    if (this.nearestInteractable?.kind === 'fuse_box') {
      this.mpController.reportObjectiveCompleted('sabotage', 'fuse', this.playerPos, this.playerRotY);
      return;
    }
    if (this.nearOrganStage) {
      this.mpController.reportObjectiveCompleted('sabotage', 'organ', this.playerPos, this.playerRotY);
      return;
    }

    // 3. Stage 2 Pos Satpam Gate Unlock (Requires Stolen Key + 1.5s Hold!)
    const gatePos = this.builtMap.posSatpam?.config.gatePosition ?? POS_SATPAM_GATE_POS;
    const nearPosSatpamGate =
      this.mpController.getJailedTeammatesCount() > 0 &&
      Math.hypot(this.playerPos.x - gatePos.x, this.playerPos.z - gatePos.z) <= 2.8;
    if (nearPosSatpamGate) {
      if (this.mpController.getLocalHasStolenKey()) {
        this.showToast('🔓 Tahan [E] / Interact (1.5d) untuk membuka gembok Pos Satpam!');
      } else {
        this.showToast('🔒 Terkunci! Menyelinap ke belakang Staff WO & copet kunci sabuknya dulu!');
      }
      return;
    }

    // 4. Heist pickup hold hints
    if (this.nearestPickup && !this.nearestPickup.collected) {
      const t = this.nearestPickup.config.itemType;
      if (t === 'kresek_loot') {
        this.showToast('🥡 Tahan [E] / Interact (3.0d) untuk bungkus Tupperware Emak!');
      } else if (t === 'zuppa_soup') {
        this.showToast('🍲 Tahan [E] / Interact (3.0d) untuk curi Zuppa Soup Emas!');
      } else if (t === 'food_plate' || t === 'sirup_glass') {
        this.showToast('🍽️ Tahan [E] / Interact (1.2d) untuk cicipi Prasmanan!');
      }
      return;
    }

    // 4a. Kotak Souvenir VIP hold hint (Reception Desk South)
    if (
      !this.mpController.getObjectives().souvenir &&
      this.playerPos.distanceTo(this.souvenirBoxPos) <= 2.15
    ) {
      this.showToast('🎁 Tahan [E] / Interact (2.0d) untuk ambil Kotak Souvenir VIP!');
      return;
    }

    // 4b. Mabar Identity Swap Booth (Bilik Ruang Ganti, 30s cd) & Disguise Rack
    if (this.playerPos.distanceTo(this.mabarSwapBoothPos) <= 2.35) {
      this.mpController.useIdentitySwapBooth(this.cameraController.getMode() === 'fps');
      return;
    }
    if (this.playerPos.distanceTo(this.kruRackPos) <= 2.25) {
      const next: DisguiseId =
        this.mpController.getLocalDisguise() === 'kru_katering' ? 'batik_tamu' : 'kru_katering';
      this.mpController.swapLocalDisguise(next);
      return;
    }

    // 5. Sit in any empty wedding chair (Aula Utama & VIP Lounge) or Nimbrung with chatting NPCs!
    if (this.mpController.tryToggleSitChair(this.playerPos)) {
      return;
    }
    if (this.mpController.isNearChattingNpcs(this.playerPos.x, this.playerPos.z)) {
      this.mpController.triggerLocalCrowdBlend();
    }
  }

  private handleMultiplayerEmote(emoteId: TacticalEmoteId): void {
    if (!this.mpModeActive || !this.mpController.isActive()) return;
    if (this.mpController.isLocalCaught() || this.mpController.isLocalStunned()) return;

    this.mpLocalEmoteAnim = emoteId;
    this.mpLocalEmoteTimer = 2.4;
    if (emoteId === 'pose') {
      this.sound.playCameraShutter();
    } else if (emoteId === 'phone') {
      this.sound.playPhoneRingMumble();
    } else {
      this.sound.playUiClick();
    }

    const localRig = this.mpController.getLocalRig();
    if (localRig) {
      const bubble =
        emoteId === 'phone'
          ? '📱 Halo, bentar lagi ya...'
          : emoteId === 'pose'
            ? '📸 Cekrek gaya dulu!'
            : emoteId === 'fan'
              ? '🥵 Gerah banget!'
              : '😌 Hehe mantap!';
      this.emotes.spawnBubble(bubble, 'cream', localRig.root, 2.2);
    }
    this.mpController.broadcastLocalEmote(emoteId);
  }

  private updateMultiplayerFrame(dt: number): void {
    // 0.4s dramatic impact hit-stop slow-mo when Staff WO catches a Penyusup ("TERCYDUK!!")
    let simDt = dt;
    if (this.mpHitStopTimer > 0) {
      this.mpHitStopTimer = Math.max(0, this.mpHitStopTimer - dt);
      simDt = dt * 0.16;
    }
    this.mpSync.step(simDt);
    this.emotes.update(dt);
    this.weddingCouple.update(this.elapsed);

    if (this.mpLocalEmoteTimer > 0) {
      this.mpLocalEmoteTimer = Math.max(0, this.mpLocalEmoteTimer - dt);
      if (this.mpLocalEmoteTimer === 0) {
        this.mpLocalEmoteAnim = null;
      }
    }

    const blackoutActive = this.mpController.isBlackoutActive();
    const discoActive = this.mpController.isRemixActive();
    if (blackoutActive) {
      const flicker = Math.sin(this.elapsed * 26.0) > 0.8 ? 0.14 : 0.04;
      this.hallGlow.intensity = flicker;
    }
    if (discoActive) {
      this.updateDiscoLighting(this.elapsed);
    }

    // Crisp 3D SpotLight Flashlight attached to Staff WO's front view during CHAOS_BLACKOUT!
    this.woFlashlight.visible =
      blackoutActive && this.mpController.getLocalRole() === 'wo';

    // Look input (always works so jailed or seated players can watch around!)
    const look = this.input.consumeLookDelta();
    this.lastLookDeltaYaw = look.deltaYaw;
    this.lastLookDeltaPitch = look.deltaPitch;
    const cameraLocked = this.mpController.isLocalCameraLocked();
    if (!cameraLocked && (look.deltaYaw !== 0 || look.deltaPitch !== 0)) {
      this.cameraController.addLookDelta(look.deltaYaw, look.deltaPitch);
    }

    const role = this.mpController.getLocalRole();
    const pStatus = this.mpController.getLocalPrisonerStatus();
    const isCarried = pStatus === 'CARRIED';
    const isJailed = pStatus === 'JAILED';
    const isCaught = isCarried || isJailed;
    const isStunned = this.mpController.isLocalStunned();
    const isCarrying = this.mpController.isLocalCarryingPrisoner();
    const isMimic = this.mpController.isLocalMimicMode();
    const isPocketed = this.mpController.isLocalLootPocketed();

    if (this.lockpickActive) {
      if (!isJailed) {
        this.closeLockpickMiniGame();
      } else {
        this.updateLockpickRing(dt);
      }
    }
    this.input.setEnabled(!this.lockpickActive);

    const move = this.input.getMovement();
    const mag = Math.hypot(move.moveX, move.moveZ);

    // Moving WASD / joystick while seated smoothly stands up into the open aisle!
    if (this.mpController.isLocalSeated() && mag > 0.18 && !isCaught && !isStunned) {
      this.mpController.standUpFromChair(false);
    }

    const isSeated = this.mpController.isLocalSeated();
    // JAILED players CAN walk around freely inside Pos Satpam cell! Only CARRIED / STUNNED / SEATED lock movement.
    const canMove = !isCarried && !isStunned && !isSeated && !this.lockpickActive && !this.mpController.isLocalBlindLocked();
    const isMoving = canMove && mag > 0.08;

    const camYaw = this.cameraController.getYaw();
    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);
    const forwardInput = -move.moveZ;
    const rightInput = move.moveX;
    const worldDirX = sinY * forwardInput - cosY * rightInput;
    const worldDirZ = cosY * forwardInput + sinY * rightInput;

    let maxSpeed = role === 'wo' ? (move.sprint ? 6.25 : 4.4) : move.sprint ? 6.05 : 4.2;
    if (isJailed) {
      maxSpeed = 2.6; // Comfortable pace walking inside Pos Satpam cell
    } else if (isMimic) {
      // Exact NPC speed so Staff WO cannot tell Penyusup apart from the 15 AI NPCs!
      maxSpeed = MP_NPC_MIMIC_SPEED;
    } else if (isPocketed) {
      // Hiding loot in pocket slows walk & caps sprint (risk/reward trade-off!)
      maxSpeed = move.sprint ? 3.55 : 3.1;
    }
    maxSpeed *= this.mpController.getLocalSpeedMultiplier(); // 85% WO carry speed or 1.35x break-free boost!

    const targetVx = isMoving ? worldDirX * maxSpeed : 0;
    const targetVz = isMoving ? worldDirZ * maxSpeed : 0;
    const accel = 1 - Math.exp(-15 * dt);
    this.playerVelX = THREE.MathUtils.lerp(this.playerVelX, targetVx, accel);
    this.playerVelZ = THREE.MathUtils.lerp(this.playerVelZ, targetVz, accel);

    if (isCarried) {
      // Snap smoothly onto the carrying WO's shoulder carrySocket!
      const carrierTf = this.mpController.getLocalCarrierTransform();
      if (carrierTf) {
        this.playerPos.copy(carrierTf.pos);
        this.playerRotY = carrierTf.yaw;
      }
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.syncMerontaOverlay(true, this.mpController.getLocalStrugglePct());
    } else {
      this.syncMerontaOverlay(false, 0);
      if (canMove) {
        const nextX = this.playerPos.x + this.playerVelX * dt;
        const nextZ = this.playerPos.z + this.playerVelZ * dt;
        if (isJailed && this.builtMap.posSatpam) {
          // Strict interior cell bounds so jailed player walks around freely without clipping out!
          const b = this.builtMap.posSatpam.config.interiorBounds;
          this.playerPos.x = THREE.MathUtils.clamp(nextX, b.minX, b.maxX);
          this.playerPos.z = THREE.MathUtils.clamp(nextZ, b.minZ, b.maxZ);
          this.playerPos.y = 0;
        } else {
          const resolved = this.collision.resolveCircle(nextX, nextZ, 0.38, this.colScratch);
          this.playerPos.x = resolved.x;
          this.playerPos.z = resolved.z;
          this.playerPos.y = 0;
        }
      } else {
        this.playerVelX = 0;
        this.playerVelZ = 0;
      }
    }

    if (isCarried) {
      // Rotation already synced to carrier above
    } else if (isSeated) {
      this.playerRotY = this.mpController.getLocalSeatedFaceRotY() ?? Math.PI;
    } else if (this.cameraController.getMode() === 'fps') {
      this.playerRotY = camYaw;
    } else if (isMoving) {
      const targetRot = Math.atan2(worldDirX, worldDirZ);
      let deltaAngle = targetRot - this.playerRotY;
      while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
      while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
      this.playerRotY += deltaAngle * (1 - Math.exp(-14 * dt));
    }

    if (isMoving) {
      this.mpLocalEmoteAnim = null;
      this.mpLocalEmoteTimer = 0;
    }

    // Determine authentic posture & animation state
    let animState: AnimationState = 'idle';
    if (isCarried) {
      animState = 'carried';
    } else if (isStunned) {
      animState = 'stunned';
    } else if (isCarrying) {
      animState = 'carrying';
    } else if (isSeated) {
      animState = 'sit';
    } else if (this.mpLocalEmoteAnim) {
      animState = this.mpLocalEmoteAnim;
    } else if (isMoving) {
      if (isMimic || isJailed) {
        animState = 'walk';
      } else {
        animState = move.sprint && !isPocketed ? 'panic' : 'walk';
      }
    }

    const emoteType = this.mpLocalEmoteAnim ?? 'none';

    // Update nearby interactables & pickups for Penyusup
    this.updateMultiplayerInteractContext(dt, move, role, isCaught, isStunned);

    // Auto-escape check: Gapura Janur OR Pintu Darurat Samping once any 4/6 objectives are done
    if (role === 'penyusup' && !isCaught && this.mpController.areAllTasksCompleted()) {
      if (this.isAtMpEscapeExit(2.0)) {
        this.mpController.reportLocalEscape();
      }
    }

    // Step host/client MP controller (15 AI NPCs, 60 FPS interpolation, 10 Hz / 8 Hz sync)
    this.mpController.update(simDt, this.elapsed, this.playerPos, this.playerRotY, animState, emoteType);

    // Sound, Map, VFX + WO Danger Proximity Heartbeat & Red Edge Pulse!
    const isSprinting = isMoving && move.sprint && !isMimic;
    const woDanger = this.mpController.getWoDangerIntensity();
    const dangerHeartbeatLevel = woDanger > 0.05 ? 72 + woDanger * 28 : 0;
    this.sound.updateContinuous(simDt, isMoving, isSprinting, false, dangerHeartbeatLevel);
    this.builtMap.update(simDt, this.elapsed);
    this.vfx.update(dt, this.elapsed, this.playerPos, 0, null, this.cameraController.getMode() === 'fps');

    if (this.mpDangerVignetteEl) {
      if (woDanger > 0.05 && !isCaught) {
        const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * (6.5 + woDanger * 6.0));
        this.mpDangerVignetteEl.style.opacity = (woDanger * 0.85 * pulse).toFixed(2);
      } else if (this.mpController.isLocalInCatchGrace()) {
        this.mpDangerVignetteEl.style.opacity = '0.9';
      } else {
        this.mpDangerVignetteEl.style.opacity = '0';
      }
    }

    // Camera + Viewmodel (show hilarious over-shoulder view when CARRIED; lower eye height when seated!)
    const isFps = this.cameraController.getMode() === 'fps';
    if (isCarried) {
      this.mpController.setLocalBodyVisible(true);
      this.viewModel.root.visible = false;
      const backYaw = this.playerRotY + Math.PI;
      this.cineOffsetScratch.set(
        this.playerPos.x + Math.sin(backYaw) * 2.8,
        2.15,
        this.playerPos.z + Math.cos(backYaw) * 2.8,
      );
      this.camera.position.lerp(this.cineOffsetScratch, 1 - Math.exp(-8.0 * dt));
      this.camera.lookAt(this.playerPos.x, 1.15, this.playerPos.z);
    } else {
      this.mpController.setLocalBodyVisible(!isFps);
      this.seatedCamTargetScratch.set(
        this.playerPos.x,
        isSeated ? -0.24 : 0,
        this.playerPos.z,
      );
      this.cameraController.update({
        dt,
        elapsed: this.elapsed,
        targetPos: this.seatedCamTargetScratch,
        velocityX: this.playerVelX,
        velocityZ: this.playerVelZ,
        suspicion: isStunned ? 80 : 0,
        isSprinting,
        isNodding: animState === 'nod',
      });

      this.viewModel.update({
        dt,
        elapsed: this.elapsed,
        visible: isFps && !isCarried,
        heldItem: isPocketed ? 'none' : this.mpController.getLocalHeldItem(),
        isItemHidden: isPocketed,
        animState,
        isEating: false,
        moveSpeedNorm: Math.hypot(this.playerVelX, this.playerVelZ) / 4.2,
        suspicion: 0,
        lookDeltaYaw: this.lastLookDeltaYaw,
        lookDeltaPitch: this.lastLookDeltaPitch,
      });
    }

    // Update Staff WO DBD-style blind overlay (6s match start / 3s post-struggle dizzy)
    const hudSnap = this.mpController.getHudSnapshot();
    this.blindOverlay?.update(hudSnap.blindKind, hudSnap.blindRemaining, hudSnap.blindTotal);

    // Update golden 3D floating directional carry arrow in front of carrying Staff WO
    this.vfx.updateCarryArrow(
      role === 'wo' && isCarrying,
      this.playerPos,
      this.mpController.getLocalCarryDropTarget(),
      this.elapsed,
    );

    // Update WO Directional Beacon Pill (golden Pos Satpam carry beacon OR flashing noise ping!)
    this.updateWoBeaconHud();

    this.sunLight.position.set(this.playerPos.x + 8.5, 15, this.playerPos.z + 9.5);
    this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

    // Update Multiplayer HUD & toast timer
    this.updateMultiplayerHud();
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.toastEl) {
        this.toastEl.classList.remove('visible');
      }
    }
    this.updateTelemetry(dt);
  }

  private updateMultiplayerInteractContext(
    dt: number,
    move: { moveX: number; moveZ: number },
    role: MpRole,
    _isCaught: boolean,
    isStunned: boolean,
  ): void {
    // Zone pill update
    let foundZone: MapZoneConfig | null = null;
    for (let i = 0; i < this.mapConfig.zones.length; i++) {
      const z = this.mapConfig.zones[i];
      if (
        this.playerPos.x >= z.bounds.minX &&
        this.playerPos.x <= z.bounds.maxX &&
        this.playerPos.z >= z.bounds.minZ &&
        this.playerPos.z <= z.bounds.maxZ
      ) {
        foundZone = z;
        break;
      }
    }
    this.currentZone = foundZone;
    if (this.zonePillEl) {
      const tr = i18nStore.t();
      const zName = foundZone ? tr.zones[foundZone.id] ?? foundZone.label : tr.zoneDefault;
      const zText = `📍 ${zName}`;
      if (this.lastZoneText !== zText) {
        this.lastZoneText = zText;
        this.zonePillEl.textContent = zText;
      }
    }

    // Staff WO context: Carrying -> Pos Satpam drop-off; otherwise Peluit Penangkap!
    if (role === 'wo') {
      this.syncHoldRingUi(false, 0, '');
      const snap = this.mpController.getHudSnapshot();
      if (snap.isCarryingPrisoner) {
        this.input.setInteractContext('POS SATPAM', false);
      } else if (isStunned) {
        this.input.setInteractContext(`😵 Stun ${Math.ceil(snap.stunRemaining)}d`, false);
      } else {
        this.input.setInteractContext(`🎺 Peluit (${snap.whistleCharges}/3)`, false);
      }
      return;
    }

    const pStatus = this.mpController.getLocalPrisonerStatus();
    if (pStatus === 'CARRIED') {
      this.syncHoldRingUi(false, 0, '');
      this.input.setInteractContext('MERONTA!', false);
      return;
    }

    if (pStatus === 'JAILED') {
      this.syncHoldRingUi(false, 0, '');
      if (this.mpController.canUseSoloLockpick(this.playerPos)) {
        this.input.setInteractContext('CONGKEL GEMBOK', false);
      } else {
        this.input.setInteractContext('GEDOR GERBANG', false);
      }
      return;
    }

    // Stage 1 Teammate Rescue Assist: holding Es Sirup or Food Plate near carrying WO (<= 2.8m) -> instant SPLASH!
    const splashTarget = this.mpController.findSplashRescueTarget(this.playerPos);
    if (splashTarget) {
      this.mpPickpocketProgress = 0;
      this.mpPickpocketTargetId = null;
      this.syncHoldRingUi(false, 0, '');
      this.input.setInteractContext('SPLASH / LEMPAR!', false);
      return;
    }

    // Stage 2 Silent Back-Belt Key Pickpocket (<= 2.2m & 120-deg rear arc of WO with hasJailKey === true, Hold 1.8s!)
    const pickWo = this.mpController.findPickpocketTargetWo(this.playerPos);
    if (pickWo && this.input.isInteractHeld()) {
      if (this.mpPickpocketTargetId !== pickWo.id) {
        this.mpPickpocketTargetId = pickWo.id;
        this.mpPickpocketProgress = 0;
      }
      this.mpPickpocketProgress += dt;
      const pct = Math.min(1, this.mpPickpocketProgress / 1.8);
      this.syncHoldRingUi(true, pct, '🔑 Copet Kunci Diam-diam...');
      this.input.setInteractContext('COPET KUNCI', true);
      if (this.mpPickpocketProgress >= 1.8) {
        this.mpPickpocketProgress = 0;
        this.mpPickpocketTargetId = null;
        this.syncHoldRingUi(false, 0, '');
        this.mpController.completeSilentKeyPickpocket(pickWo.id);
      }
      return;
    } else if (this.mpPickpocketProgress > 0) {
      // WO turned around or moved out of range -> cancel progress cleanly!
      this.mpPickpocketProgress = 0;
      this.mpPickpocketTargetId = null;
      this.syncHoldRingUi(false, 0, '');
    }

    // Penyusup: scan nearest pickups, fuse box, organ stage, Pos Satpam rescue, and Gapura exit
    let bestPickup: WorldPickupHandle | null = null;
    let bestDistSq = 2.4 * 2.4;
    for (let i = 0; i < this.builtMap.pickups.length; i++) {
      const p = this.builtMap.pickups[i];
      if (p.collected) continue;
      if (p.config.itemType === 'name_tag') continue;
      const dx = p.config.position.x - this.playerPos.x;
      const dz = p.config.position.z - this.playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPickup = p;
      }
    }
    this.nearestPickup = bestPickup;

    let bestInter: WorldInteractableConfig | null = null;
    if (this.mapConfig.interactables) {
      let bestInterSq = 2.45 * 2.45;
      for (let i = 0; i < this.mapConfig.interactables.length; i++) {
        const it = this.mapConfig.interactables[i];
        if (it.kind !== 'fuse_box') continue;
        const dx = it.position.x - this.playerPos.x;
        const dz = it.position.z - this.playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestInterSq) {
          bestInterSq = dSq;
          bestInter = it;
        }
      }
    }
    this.nearestInteractable = bestInter;

    this.nearOrganStage = this.playerPos.distanceToSquared(this.organStagePos) <= 3.15 * 3.15;

    const gatePos = this.builtMap.posSatpam?.config.gatePosition ?? POS_SATPAM_GATE_POS;
    const nearPosSatpamGate =
      this.mpController.getJailedTeammatesCount() > 0 &&
      Math.hypot(this.playerPos.x - gatePos.x, this.playerPos.z - gatePos.z) <= 2.8;
    const canUnlockWithKey = nearPosSatpamGate && this.mpController.getLocalHasStolenKey();
    const nearEscape = this.mpController.areAllTasksCompleted() && this.isAtMpEscapeExit(2.75);

    // Stage 2: Tactile Hold 1.5s to Unlock Pos Satpam with Stolen Key (BUKA GEMBOK)!
    const standingStill = Math.hypot(move.moveX, move.moveZ) < 0.28;
    if (canUnlockWithKey && this.input.isInteractHeld() && standingStill) {
      this.mpRescueProgress += dt;
      const pct = Math.min(1, this.mpRescueProgress / 1.5);
      this.syncHoldRingUi(true, pct, '🔓 Membuka Gembok Pos Satpam...');
      if (this.mpRescueProgress >= 1.5) {
        this.mpRescueProgress = 0;
    this.mpSouvenirProgress = 0;
        this.syncHoldRingUi(false, 0, '');
        this.mpController.triggerKeyJailbreakUnlock();
      }
      this.input.setInteractContext('BUKA GEMBOK', true);
      return;
    } else if (this.mpRescueProgress > 0) {
      this.mpRescueProgress = Math.max(0, this.mpRescueProgress - dt * 1.5);
      if (this.mpRescueProgress === 0) this.syncHoldRingUi(false, 0, '');
    }

    // Tactile Hold-to-Complete Heist Pickups (Buffet 1.2s, Tupperware 3.0s, Zuppa 3.0s)
    if (bestPickup && this.input.isInteractHeld() && standingStill) {
      const t = bestPickup.config.itemType;
      const req = t === 'food_plate' || t === 'sirup_glass' ? 1.2 : 3.0;
      if (this.holdTargetPickup !== bestPickup) {
        this.holdTargetPickup = bestPickup;
        this.holdProgress = 0;
        this.holdRustleAccum = 0.25;
      }
      this.holdProgress += dt;
      this.holdRustleAccum += dt;
      if (this.holdRustleAccum >= 0.44) {
        this.holdRustleAccum = 0;
        this.sound.playPackRustle(t !== 'kresek_loot');
      }
      const label =
        t === 'zuppa_soup'
          ? '🍲 Menyendok Zuppa Emas...'
          : t === 'kresek_loot'
            ? '🥡 Membungkus Tupperware...'
            : '🍽️ Mencicipi Prasmanan...';
      this.syncHoldRingUi(true, Math.min(1, this.holdProgress / req), label);

      if (this.holdProgress >= req) {
        this.holdProgress = 0;
        this.holdTargetPickup = null;
        this.syncHoldRingUi(false, 0, '');

        if (t === 'food_plate' || t === 'sirup_glass') {
          this.mpController.equipLocalHeldItem(t);
          const objId = this.mpTaskForPickup(bestPickup.config.id, t);
          if (objId) {
            this.mpController.reportObjectiveCompleted(objId, undefined, this.playerPos, this.playerRotY);
          } else if (t === 'sirup_glass') {
            this.showToast('🍧 Es Sirup diambil! Dekati WO yang menggendong rekan untuk SIRAM!', 'good');
          }
        } else if (t === 'kresek_loot') {
          bestPickup.collected = true;
          bestPickup.mesh.visible = false;
          this.mpController.equipLocalHeldItem('kresek_loot');
          this.mpController.reportObjectiveCompleted('tupperware', undefined, this.playerPos, this.playerRotY);
        } else if (t === 'zuppa_soup') {
          bestPickup.collected = true;
          bestPickup.mesh.visible = false;
          this.mpController.equipLocalHeldItem('zuppa_soup');
          this.mpController.reportObjectiveCompleted('zuppa', undefined, this.playerPos, this.playerRotY);
        }
      }
    } else if (this.holdProgress > 0) {
      this.holdProgress = Math.max(0, this.holdProgress - dt * 1.5);
      if (this.holdProgress === 0) {
        this.holdTargetPickup = null;
        this.syncHoldRingUi(false, 0, '');
      }
    }

    // Souvenir Kotak VIP (Reception Desk South) — hold 2.0s
    const nearSouvenir =
      !bestPickup &&
      !this.mpController.getObjectives().souvenir &&
      this.playerPos.distanceTo(this.souvenirBoxPos) <= 2.15;
    if (nearSouvenir && this.input.isInteractHeld() && standingStill) {
      this.mpSouvenirProgress += dt;
      this.syncHoldRingUi(true, Math.min(1, this.mpSouvenirProgress / 2.0), '🎁 Mengambil Souvenir VIP...');
      if (this.mpSouvenirProgress >= 2.0) {
        this.mpSouvenirProgress = 0;
        this.syncHoldRingUi(false, 0, '');
        this.mpController.reportObjectiveCompleted('souvenir', undefined, this.playerPos, this.playerRotY);
      }
    } else if (this.mpSouvenirProgress > 0) {
      this.mpSouvenirProgress = Math.max(0, this.mpSouvenirProgress - dt * 1.5);
      if (this.mpSouvenirProgress === 0) this.syncHoldRingUi(false, 0, '');
    }

    const nearChair =
      !this.mpController.isLocalSeated()
        ? this.mpController.findNearestEmptyChair(this.playerPos.x, this.playerPos.z)
        : null;
    const nearSwapBooth = this.playerPos.distanceTo(this.mabarSwapBoothPos) <= 2.35;
    const nearMpKruRack = this.playerPos.distanceTo(this.kruRackPos) <= 2.25;
    const nearMpCrowd = this.mpController.isNearChattingNpcs(this.playerPos.x, this.playerPos.z);

    // Set Primary Interact Button bold dynamic context label
    if (this.mpController.isLocalSeated()) {
      this.input.setInteractContext('BERDIRI', false);
    } else if (pickWo) {
      this.input.setInteractContext('COPET KUNCI', true);
    } else if (canUnlockWithKey) {
      this.input.setInteractContext('BUKA GEMBOK', true);
    } else if (nearPosSatpamGate) {
      this.input.setInteractContext('BUTUH KUNCI', false);
    } else if (nearEscape) {
      this.input.setInteractContext('KABUR', false);
    } else if (nearSwapBooth) {
      const cd = this.mpController.getSwapBoothCooldown();
      this.input.setInteractContext(cd > 0.05 ? `GANTI ${Math.ceil(cd)}d` : 'GANTI BAJU', false);
    } else if (nearMpKruRack) {
      this.input.setInteractContext('GANTI BAJU', false);
    } else if (bestPickup) {
      this.input.setInteractContext('AMBIL', true);
    } else if (nearSouvenir) {
      this.input.setInteractContext('AMBIL', true);
    } else if (bestInter?.kind === 'fuse_box') {
      this.input.setInteractContext(
        this.mpController.canSabotageFuse() ? 'SABOTASE' : 'COOLDOWN',
        false,
      );
    } else if (this.nearOrganStage) {
      this.input.setInteractContext(
        this.mpController.canSabotageOrgan() ? 'SABOTASE' : 'COOLDOWN',
        false,
      );
    } else if (nearChair) {
      this.input.setInteractContext('DUDUK', false);
    } else if (nearMpCrowd) {
      this.input.setInteractContext('NIMBRUNG', false);
    } else {
      this.input.setInteractContext(null, false);
    }
  }

  /** Maps a buffet pickup id to its 6-station objective id (null = decorative loot, e.g. splash ammo). */
  private mpTaskForPickup(
    pickupId: string,
    itemType: string,
  ): 'buffet' | 'rendang' | 'sirup' | null {
    if (pickupId === 'pickup_plate_sate') return 'buffet';
    if (pickupId === 'pickup_plate_rendang') return 'rendang';
    if (pickupId === 'pickup_sirup_east') return 'sirup';
    void itemType;
    return null;
  }

  /** True when standing at Gapura Janur (South) OR Pintu Darurat Samping (North-East). */
  private isAtMpEscapeExit(radius: number): boolean {
    const gateZone = this.mapConfig.zones.find((z) => z.kind === 'entrance_gate');
    if (gateZone?.markerPosition && this.distanceTo(gateZone.markerPosition) <= radius) return true;
    return this.playerPos.distanceTo(this.mpNeExitPos) <= radius;
  }

  private updateMultiplayerHud(): void {
    const snap = this.mpController.getHudSnapshot();
    const timeStr = formatMatchTime(Math.ceil(snap.timeRemaining));
    const obMask =
      (snap.objectives.buffet ? 1 : 0) +
      (snap.objectives.tupperware ? 2 : 0) +
      (snap.objectives.sabotage ? 4 : 0) +
      (snap.objectives.zuppa ? 8 : 0) +
      (snap.objectives.rendang ? 16 : 0) +
      (snap.objectives.sirup ? 32 : 0) +
      (snap.objectives.souvenir ? 64 : 0);

    const detCd = Math.ceil(snap.detectiveCooldown);
    const lureCd = Math.ceil(snap.fakeNoiseCooldown);
    const renderKey = `${snap.role}|${timeStr}|${obMask}|${snap.completedCount}|${snap.whistleCharges}|${snap.isMimicMode}|${snap.isSeated}|${snap.carriedLoot}|${snap.isLootPocketed}|${detCd}|${lureCd}|${snap.prisonerStatus}|${snap.timesJailed}|${snap.isCarryingPrisoner}|${snap.hasStolenKey}|${snap.isBuronan}|${snap.isStunned}|${Math.ceil(snap.stunRemaining)}|${snap.jailedCount}|${snap.alivePenyusupCount}|${snap.mcEvent ?? ''}|${snap.woDangerIntensity > 0.1 ? 1 : 0}`;
    if (renderKey === this.mpLastHudRenderKey) return;
    this.mpLastHudRenderKey = renderKey;

    if (this.mpHudEl) {
      const isWo = snap.role === 'wo';
      const chargesHtml = Array.from({ length: snap.maxWhistleCharges }, (_, i) =>
        i < snap.whistleCharges ? '🎺' : '❌',
      ).join(' ');

      const taskChips = [
        { done: snap.objectives.buffet, label: '🍢 Sate Ayam' },
        { done: snap.objectives.rendang, label: '🍛 Rendang' },
        { done: snap.objectives.sirup, label: '🍧 Es Sirup/Bakso' },
        { done: snap.objectives.tupperware, label: '🥡 Tupperware' },
        { done: snap.objectives.souvenir, label: '🎁 Souvenir VIP' },
        { done: snap.objectives.zuppa, label: '🍲 Zuppa Emas' },
      ]
        .map(
          (t) =>
            `<span class="mp-task-chip ${t.done ? 'done' : ''}">${t.done ? '✅' : '○'} ${t.label}</span>`,
        )
        .join('');

      const keyChipHtml =
        !isWo && snap.hasStolenKey
          ? `<span class="hud-key-badge">${GameIcons.key}<span>Kunci Pos Satpam</span></span>`
          : '';
      const buronanChipHtml =
        !isWo && snap.isBuronan
          ? `<span class="hud-buronan-badge">🔥 BURONAN (Kesempatan Terakhir!)</span>`
          : '';

      this.mpHudEl.innerHTML = `
        <div class="mp-hud-top-row">
          <span class="mp-hud-role-pill ${isWo ? 'role-wo' : 'role-penyusup'}">
            ${isWo ? '🕶️ STAFF WO' : '🥷 PENYUSUP'}
          </span>
          <span class="mp-hud-timer-pill ${snap.timeRemaining <= 30 ? 'urgent' : ''}">
            ⏱️ ${timeStr}
          </span>
          <span class="mp-hud-count-pill">
            🥷 ${snap.alivePenyusupCount}/${snap.totalPenyusupCount}${snap.jailedCount > 0 ? ` • 🔒 ${snap.jailedCount}` : ''}
          </span>
          ${keyChipHtml}
          ${buronanChipHtml}
        </div>
        ${
          isWo
            ? `
          <div class="mp-hud-wo-bar">
            <span>Nyawa Salah Tangkap:</span>
            <span class="mp-whistle-hearts">${chargesHtml} (${snap.whistleCharges}/3)</span>
          </div>
          <div class="mp-hud-wo-bar">
            <span>Objektif Penyusup:</span>
            <span class="mp-whistle-hearts">${snap.completedCount} / ${snap.requiredCount}</span>
          </div>
        `
            : `
          <div class="mp-hud-tasks-row">
            ${
              snap.allTasksDone
                ? `<span class="mp-task-chip escape-now">🚪 ${snap.requiredCount}/6 SELESAI — KABUR: GAPURA JANUR (S) / PINTU DARURAT (TL)!</span>`
                : `<span class="mp-task-chip">Misi: ${snap.completedCount}/${snap.requiredCount} (pilih ${snap.requiredCount} dari 6)</span>${taskChips}`
            }
          </div>
        `
        }
      `;
    }

    if (this.mpMimicBtnEl) {
      const showMimic = snap.role === 'penyusup' && !snap.isCaught;
      this.mpMimicBtnEl.style.display = showMimic ? 'inline-flex' : 'none';
      if (showMimic) {
        this.mpMimicBtnEl.classList.toggle('active', snap.isMimicMode);
        this.mpMimicBtnEl.classList.toggle('mint', snap.isMimicMode);
        this.mpMimicBtnEl.innerHTML = snap.isMimicMode
          ? `${GameIcons.disguise}<span>Jalan Santai: ON [C]</span>`
          : `${GameIcons.disguise}<span>Jalan Santai [C]</span>`;
      }
    }

    if (this.mpFakeNoiseBtnEl) {
      const showLure = snap.role === 'penyusup' && !snap.isCaught;
      this.mpFakeNoiseBtnEl.style.display = showLure ? 'inline-flex' : 'none';
      if (showLure) {
        const lureCd = Math.ceil(snap.fakeNoiseCooldown);
        this.mpFakeNoiseBtnEl.disabled = lureCd > 0;
        this.mpFakeNoiseBtnEl.classList.toggle('on-cd', lureCd > 0);
        this.mpFakeNoiseBtnEl.innerHTML =
          lureCd > 0
            ? `${GameIcons.noiseLure}<span>Lempar Piring (${lureCd}d)</span>`
            : `${GameIcons.noiseLure}<span>Lempar Piring [G]</span>`;
      }
    }

    if (this.mpPocketBtnEl) {
      const showPocket =
        snap.role === 'penyusup' && !snap.isCaught && snap.carriedLoot !== 'none';
      this.mpPocketBtnEl.style.display = showPocket ? 'inline-flex' : 'none';
      if (showPocket) {
        this.mpPocketBtnEl.classList.toggle('mint', snap.isLootPocketed);
        this.mpPocketBtnEl.innerHTML = snap.isLootPocketed
          ? `${GameIcons.pocket}<span>Keluarkan [F]</span>`
          : `${GameIcons.pocket}<span>Sembunyikan [F]</span>`;
      }
    }

    if (this.mpDetectiveBtnEl) {
      const showDet = snap.role === 'wo';
      this.mpDetectiveBtnEl.style.display = showDet ? 'inline-flex' : 'none';
      if (showDet) {
        const onCd = snap.detectiveCooldown > 0.05;
        this.mpDetectiveBtnEl.disabled = onCd;
        this.mpDetectiveBtnEl.classList.toggle('on-cd', onCd);
        this.mpDetectiveBtnEl.innerHTML = onCd
          ? `${GameIcons.detective}<span>Tanya Saksi (${Math.ceil(snap.detectiveCooldown)}d)</span>`
          : `${GameIcons.detective}<span>Tanya Saksi [Q]</span>`;
      }
    }

    if (this.mpQuickChatShellEl) {
      this.mpQuickChatShellEl.style.display = 'inline-flex';
    }

    if (this.mpStatusBannerEl) {
      if (snap.prisonerStatus === 'CARRIED') {
        this.mpStatusBannerEl.style.display = 'none';
      } else if (snap.prisonerStatus === 'JAILED') {
        this.mpStatusBannerEl.style.display = 'block';
        this.mpStatusBannerEl.className = 'mp-status-banner tone-jailed';
        this.mpStatusBannerEl.textContent =
          snap.totalPenyusupCount <= 1 && snap.timesJailed === 1
            ? '🍢 POS SATPAM! Dekati gerbang & tekan CONGKEL GEMBOK (Tusuk Sate)!'
            : '🔒 DI POS SATPAM! Rekanmu bisa copet kunci sabuk belakang WO untuk membebaskanmu!';
      } else if (snap.woDangerIntensity > 0.1) {
        this.mpStatusBannerEl.style.display = 'block';
        this.mpStatusBannerEl.className = 'mp-status-banner tone-danger';
        this.mpStatusBannerEl.textContent = '⚠️ BAHAYA! STAFF WO MELIHAT KE ARAHMU — MENYAMAR / KABUR!';
      } else {
        this.mpStatusBannerEl.style.display = 'none';
      }
    }
  }

  // ============================================================================
  // CARRY TO JAIL, MERONTA! STRUGGLE & 3-STAGE TUSUK SATE LOCKPICK HELPERS
  // ============================================================================

  private resetCarryAndJailUiState(): void {
    this.syncMerontaOverlay(false, 0);
    this.closeLockpickMiniGame();
    this.blindOverlay?.update(null, 0, 0);
    this.vfx.updateCarryArrow(false, this.playerPos, this.playerPos, 0);
    if (this.woBeaconEl) {
      this.woBeaconEl.classList.remove('open', 'tone-noise');
    }
  }

  private syncMerontaOverlay(visible: boolean, pct: number): void {
    if (!this.merontaOverlayEl || !this.merontaFillEl || !this.merontaPctEl) return;
    this.merontaOverlayEl.classList.toggle('open', visible);
    if (!visible) return;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    this.merontaFillEl.style.width = `${clamped}%`;
    this.merontaPctEl.textContent = `${clamped}%`;
    void this.merontaTapBtnEl;
  }

  private startSoloCaptureSequence(preferredWoId?: string): void {
    if (this.soloPrisonerStatus !== 'FREE') return;
    if (this.soloSeatedChair) this.standUpFromSoloChair(false);
    if (this.activeHidingSpot) this.exitHidingSpot(false);
    this.holdTargetPickup = null;
    this.holdProgress = 0;
    this.syncHoldRingUi(false, 0, '');

    const woId = this.ai.startCarryPlayer(this.playerPos, preferredWoId);
    if (!woId) return;

    this.soloCarrierWoId = woId;
    this.soloPrisonerStatus = 'CARRIED';
    this.soloStrugglePct = 0;
    this.sound.playWhistleBlast();
    this.sound.playCrowdGasp();
    this.cameraController.triggerShake(0.28, 0.42);
    this.vfx.spawnComicPopup('🚨 DIGENDONG WO!', 'alert', this.playerPos);
    this.showToast('🚨 TERTANGKAP! Tap cepat MERONTA! / SPACE sebelum sampai Pos Satpam!', 'twist');
  }

  private tapSoloStruggle(): void {
    if (this.soloPrisonerStatus !== 'CARRIED') return;
    this.soloStrugglePct = Math.min(100, this.soloStrugglePct + 7.5);
    this.sound.playWiggleTick(this.soloStrugglePct / 100);
    this.cameraController.triggerShake(0.05, 0.08);
    this.syncMerontaOverlay(true, this.soloStrugglePct);

    if (this.soloStrugglePct >= 100) {
      // Kicked free! Stun carrying WO 2.5s, grant Budi 2.0s speed boost + 3.0s grab immunity!
      const woPos = this.ai.stunCarryingWo(this.playerPos);
      this.soloPrisonerStatus = 'FREE';
      this.soloCarrierWoId = null;
      this.soloStrugglePct = 0;
      this.soloSpeedBoostTimer = 2.0;
      this.soloGrabImmunityTimer = 3.0;
      this.suspicion.setValue(55);
      this.syncMerontaOverlay(false, 0);
      this.sound.playBreakFree();

      const dropX = (woPos ? woPos.x : this.playerPos.x) + 1.05;
      const dropZ = (woPos ? woPos.z : this.playerPos.z) + 0.65;
      const safe = this.collision.resolveCircle(dropX, dropZ, 0.38, this.colScratch);
      this.playerPos.set(safe.x, 0, safe.z);
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.setBodyVisible(this.cameraController.getMode() === 'tps');
      this.cameraController.snapTo(this.playerPos, this.playerRotY);
      this.vfx.spawnComicPopup('💥 AW! LICIN!', 'gold', this.playerPos);
      this.showToast('⚡ BERHASIL MERONTA! WO Stun 2.5d — KABUR! (Speed Boost 2d!)', 'good');
    }
  }

  private finishSoloLockIn(): void {
    const woId = this.soloCarrierWoId ?? this.ai.getActiveCarrierId();
    this.soloCarrierWoId = null;
    this.soloStrugglePct = 0;
    this.syncMerontaOverlay(false, 0);
    this.sound.playPadlockSlam();
    this.builtMap.posSatpam?.setGateOpen(false);
    this.builtMap.posSatpam?.triggerGateBang();
    this.soloTimesJailed += 1;

    if (woId) {
      this.ai.finishCarryLockIn(woId);
    }

    const cellSpawn = this.builtMap.posSatpam?.config.cellSpawn ?? POS_SATPAM_POS;
    this.playerPos.set(cellSpawn.x, 0, cellSpawn.z);
    this.playerRotY = Math.PI / 2;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerRig.setBodyVisible(this.cameraController.getMode() === 'tps');
    this.cameraController.snapTo(this.playerPos, this.playerRotY);

    if (this.soloTimesJailed >= 2) {
      // 2nd time jailed -> Trigger WO Victory / "Masuk Lambe Kondangan" ending cleanly!
      this.soloPrisonerStatus = 'JAILED';
      if (document.pointerLockElement) document.exitPointerLock();
      this.caughtFocusPos = this.ai.triggerWhistleCatch(this.playerPos);
      this.cameraController.triggerShake(0.28, 0.45);
      this.gameState.triggerCaughtCinematic({
        elapsedSeconds: this.gameState.getElapsedSeconds(),
        finalSuspicion: 100,
        peakSuspicion: 100,
        hasNameTag: this.missions.hasDisguiseTag(),
        currentAct: this.missions.getCurrentAct(),
      });
      return;
    }

    // 1st time jailed -> Second Chance Escape inside Pos Satpam!
    this.soloPrisonerStatus = 'JAILED';
    this.suspicion.setValue(40);
    this.showToast(
      '🔒 DIKUNCI DI POS SATPAM! Dekati gerbang & tekan CONGKEL GEMBOK (Tusuk Sate) untuk kabur!',
      'twist',
    );
  }

  private openLockpickMiniGame(): void {
    if (this.lockpickActive || !this.lockpickOverlayEl) return;
    if (document.pointerLockElement) document.exitPointerLock();
    this.lockpickActive = true;
    this.lockpickStage = 0;
    this.lockpickNeedleDeg = 0;
    this.lockpickFlashTimer = 0;
    this.setupLockpickStageArc(0);
    this.syncLockpickPinsUi();
    this.lockpickOverlayEl.classList.add('open');
    this.sound.playUiClick();
  }

  private closeLockpickMiniGame(): void {
    if (!this.lockpickActive) return;
    this.lockpickActive = false;
    this.lockpickOverlayEl?.classList.remove('open');
    this.lockpickCardEl?.classList.remove('miss-flash', 'hit-flash');
  }

  private setupLockpickStageArc(stage: number): void {
    const spans = [64, 52, 42];
    this.lockpickZoneSpanDeg = spans[stage] ?? 42;
    this.lockpickZoneStartDeg = 75 + Math.floor(Math.random() * 200);
    if (this.lockpickZoneArcEl) {
      const circumference = 2 * Math.PI * 70; // r=70 => 439.82
      const arcLen = (this.lockpickZoneSpanDeg / 360) * circumference;
      this.lockpickZoneArcEl.style.strokeDasharray = `${arcLen.toFixed(1)} ${circumference.toFixed(1)}`;
      this.lockpickZoneArcEl.setAttribute(
        'transform',
        `rotate(${(-90 + this.lockpickZoneStartDeg).toFixed(1)} 90 90)`,
      );
    }
  }

  private syncLockpickPinsUi(): void {
    this.lockpickPinEls.forEach((el, idx) => {
      const done = idx < this.lockpickStage;
      el.classList.toggle('done', done);
      el.textContent = done ? '✓' : String(idx + 1);
    });
  }

  private updateLockpickRing(dt: number): void {
    const speeds = [165, 195, 228]; // degrees/sec per stage
    const spd = speeds[this.lockpickStage] ?? 228;
    this.lockpickNeedleDeg = (this.lockpickNeedleDeg + spd * dt) % 360;
    if (this.lockpickNeedleEl) {
      this.lockpickNeedleEl.setAttribute(
        'transform',
        `rotate(${this.lockpickNeedleDeg.toFixed(1)} 90 90)`,
      );
    }
    if (this.lockpickFlashTimer > 0) {
      this.lockpickFlashTimer = Math.max(0, this.lockpickFlashTimer - dt);
      if (this.lockpickFlashTimer === 0) {
        this.lockpickCardEl?.classList.remove('miss-flash', 'hit-flash');
      }
    }
  }

  private handleLockpickAttempt(): void {
    if (!this.lockpickActive) return;
    const deg = ((this.lockpickNeedleDeg % 360) + 360) % 360;
    const start = this.lockpickZoneStartDeg;
    const end = (start + this.lockpickZoneSpanDeg) % 360;
    const inArc =
      start < end ? deg >= start && deg <= end : deg >= start || deg <= end;

    if (inArc) {
      this.lockpickStage += 1;
      this.syncLockpickPinsUi();
      this.lockpickCardEl?.classList.remove('miss-flash');
      this.lockpickCardEl?.classList.add('hit-flash');
      this.lockpickFlashTimer = 0.25;

      if (this.lockpickStage >= 3) {
        // 3/3 Success! Pop padlock open & escape as BURONAN!
        this.closeLockpickMiniGame();
        if (this.mpModeActive) {
          this.mpController.completeSoloLockpickEscape();
        } else {
          this.completeSoloLockpickEscape();
        }
      } else {
        this.sound.playLockpickTick(this.lockpickStage);
        this.setupLockpickStageArc(this.lockpickStage);
      }
    } else {
      // Missed the green arc -> Loud metallic KLANG! + WO Noise Ping!
      this.lockpickCardEl?.classList.remove('hit-flash');
      this.lockpickCardEl?.classList.add('miss-flash');
      this.lockpickFlashTimer = 0.35;
      if (this.mpModeActive) {
        this.mpController.reportLockpickNoiseMiss(this.playerPos);
        this.showToast('🔊 KLANG!! Tusuk sate meleset — Staff WO dengar suara di Pos Satpam!', 'twist');
      } else {
        this.sound.playLockpickClang();
        this.builtMap.posSatpam?.triggerGateBang();
        this.cameraController.triggerShake(0.18, 0.25);
        const dropOff = this.builtMap.posSatpam?.config.dropOffPosition ?? POS_SATPAM_DROPOFF_POS;
        this.ai.alertNearestWoToPosSatpam(dropOff);
        this.showToast('🔊 KLANG!! Gembok berbunyi nyaring — Staff WO menoleh ke Pos Satpam!', 'twist');
      }
    }
  }

  private completeSoloLockpickEscape(): void {
    this.sound.playPadlockOpen();
    this.builtMap.posSatpam?.setGateOpen(true);
    this.soloGateAutoCloseTimer = 4.5;
    this.soloPrisonerStatus = 'FREE';
    this.soloSpeedBoostTimer = 2.0;
    this.soloGrabImmunityTimer = 2.5;
    this.suspicion.setValue(40);

    const rel = this.builtMap.posSatpam?.config.releasePosition ?? POS_SATPAM_RELEASE_POS;
    this.playerPos.set(rel.x, 0, rel.z);
    this.playerRotY = Math.PI / 2;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.cameraController.snapTo(this.playerPos, this.playerRotY);
    this.vfx.spawnConfettiBurst(this.playerPos, 20);
    this.vfx.spawnComicPopup('🍢 BURONAN!', 'gold', this.playerPos);
    this.showToast(
      '🍢 GEMBOK JEBOL! Status: BURONAN (Kesempatan Terakhir!) — Semua progres misi aman!',
      'good',
    );
  }

  private updateWoBeaconHud(): void {
    if (!this.woBeaconEl || !this.woBeaconArrowEl || !this.woBeaconTextEl) return;
    if (!this.mpModeActive || this.mpController.getLocalRole() !== 'wo') {
      this.woBeaconEl.classList.remove('open', 'tone-noise');
      return;
    }
    const snap = this.mpController.getHudSnapshot();
    const target = this.builtMap.posSatpam?.config.dropOffPosition ?? POS_SATPAM_DROPOFF_POS;

    if (snap.isCarryingPrisoner) {
      const dx = target.x - this.playerPos.x;
      const dz = target.z - this.playerPos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const ang = Math.atan2(dx, dz);
      let rel = this.cameraController.getYaw() - ang;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.woBeaconArrowEl.style.transform = `rotate(${Math.round((rel * 180) / Math.PI)}deg)`;
      this.woBeaconTextEl.textContent = `🔒 ANTAR KE POS SATPAM • ${dist}m`;
      this.woBeaconEl.classList.remove('tone-noise');
      this.woBeaconEl.classList.add('open');
    } else if (snap.woFakeNoiseActive) {
      const fakeTarget = this.mpController.getWoFakeNoiseTarget();
      if (fakeTarget) {
        const dx = fakeTarget.x - this.playerPos.x;
        const dz = fakeTarget.z - this.playerPos.z;
        const dist = Math.round(Math.hypot(dx, dz));
        const ang = Math.atan2(dx, dz);
        let rel = this.cameraController.getYaw() - ang;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        this.woBeaconArrowEl.style.transform = `rotate(${Math.round((rel * 180) / Math.PI)}deg)`;
        this.woBeaconTextEl.textContent = `🔊 Suara Piring Pecah! • ${dist}m`;
        this.woBeaconEl.classList.add('open', 'tone-noise');
      }
    } else if (snap.woNoisePingActive) {
      const dx = target.x - this.playerPos.x;
      const dz = target.z - this.playerPos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const ang = Math.atan2(dx, dz);
      let rel = this.cameraController.getYaw() - ang;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.woBeaconArrowEl.style.transform = `rotate(${Math.round((rel * 180) / Math.PI)}deg)`;
      this.woBeaconTextEl.textContent = `🔊 Suara dari Pos Satpam! (${dist}m)`;
      this.woBeaconEl.classList.add('open', 'tone-noise');
    } else {
      this.woBeaconEl.classList.remove('open', 'tone-noise');
    }
  }

  private readonly handleLockpickKeyDown = (e: KeyboardEvent): void => {
    if (!this.lockpickActive || e.repeat) return;
    if (e.code === 'Space' || e.code === 'KeyE') {
      e.preventDefault();
      this.handleLockpickAttempt();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.closeLockpickMiniGame();
    }
  };

  private toggleFullscreen(): void {
    try {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === 'function') {
          void document.exitFullscreen().catch(() => {});
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          doc.webkitExitFullscreen();
        }
      } else if (typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => {});
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        el.webkitRequestFullscreen();
      }
    } catch {
      // Safe fallback on browsers without fullscreen API (e.g. iOS Safari)
    }
  }

  private readonly handleFullscreenChange = (): void => {
    this.refreshHudStaticLabels();
    this.handleResize();
  };

  private readonly handleBeforeUnload = (): void => {
    void this.mpSync.disconnect();
  };

  private readonly handleOrientationResize = (): void => {
    this.handleResize();
    window.requestAnimationFrame(() => this.handleResize());
    window.setTimeout(() => this.handleResize(), 180);
  };

  private readonly handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };
}
